# ADR-024 · Coletar métricas com OpenTelemetry, pelo Alloy, e guardá-las no Prometheus

- **Situação:** proposta
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #35, ADR-008, ADR-010, ADR-014, ADR-018, ADR-022

## Contexto

O ADR-014 decidiu logs estruturados com trace id no Loki e no Grafana, e tira dos logs os painéis de requisições, erros e latência. Ele deixou o Prometheus para "quando os painéis pedirem" e marcou a revisão "quando houver mais de um serviço". Agora são três serviços Node: a api, o `apps/entregas` (ADR-018) e o simulador de entregas (ADR-022). Também falta medir o que o log não mostra bem: percentis de latência, uso de memória e do event loop, saúde do servidor, dos containers e do banco, e números do negócio (conexões, propostas, entregas). O dono decidiu implantar o Prometheus e o OpenTelemetry para coletar as métricas.

## Decisão

**Instrumentação dos serviços (OpenTelemetry)**

- A api, o `apps/entregas` e o simulador usam o SDK do OpenTelemetry para Node (`@opentelemetry/sdk-node`). Ele é iniciado num arquivo `instrumentacao.ts`, carregado antes do Nest (`node --import`), porque a instrumentação automática só funciona se carregar antes das bibliotecas.
- A instrumentação automática fica limitada a HTTP, Express, NestJS e `pg`, mais as métricas do runtime do Node (memória, event loop, coleta de lixo). As outras instrumentações automáticas ficam desligadas, para não pagar o custo delas.
- Cada serviço se identifica pelos atributos `service.name` (`api`, `entregas`, `simulador-entregas`), `service.version` e `deployment.environment.name` (`homologacao`, `producao`).
- As métricas saem por OTLP/HTTP para o Alloy, na rede interna, a cada 30 segundos. Nenhum serviço expõe `/metrics` para fora.
- Em desenvolvimento e nos testes, o SDK não sobe sem a variável `OTEL_EXPORTER_OTLP_ENDPOINT`: nada é enviado e nada quebra.

**Métricas**

- **HTTP**, pelas convenções semânticas do OpenTelemetry: `http.server.request.duration` (histograma) com `http.route` (o modelo da rota, como `/api/ofertas/:id`, nunca a URL), `http.request.method` e `http.response.status_code`. Daí saem taxa, erros e latência (p50, p95, p99) de cada serviço.
- **Negócio**, por um `Meter` em `src/compartilhado/metricas/` de cada serviço, com o prefixo `prato_cheio`:
  - api: ofertas criadas, necessidades criadas, conexões criadas, propostas aceitas, recusadas e expiradas, cadastros aprovados e recusados;
  - entregas: cotações, entregas por situação, webhooks recebidos por resultado (aceito, assinatura inválida, repetido);
  - simulador: webhooks enviados por resposta e novas tentativas.
- **Infraestrutura**, pelos coletores que já vêm no Alloy, sem container a mais:
  - servidor: CPU, memória, disco e rede (`prometheus.exporter.unix`);
  - containers: CPU, memória e reinícios (`prometheus.exporter.cadvisor`);
  - PostgreSQL de cada ambiente: conexões, tamanho dos databases e consultas lentas (`prometheus.exporter.postgres`), com um usuário só de leitura para monitoração.

**Labels (anonimato e cardinalidade)**

- Labels permitidas: `ambiente`, `servico`, `rota` (modelo), `metodo`, `status`, `categoria`, `frente`, `situacao`, `veiculo`, `resultado`.
- Proibido em label: id de conta, de oferta, de necessidade ou de conexão, código de retirada ou de entrega, CNPJ, nome, e-mail, endereço, IP e user-agent. Isso protege o anonimato (ADR-008), porque uma métrica por doador ou instituição revelaria quem doa para quem, e evita a explosão de séries no Prometheus.
- O ponto de partida de uma investigação sobre uma ação específica continua sendo o trace id nos logs (ADR-014).

**Coleta e armazenamento**

- O **Alloy**, que já lê os logs (ADR-014), passa a ser também o coletor do OpenTelemetry: recebe OTLP (`otelcol.receiver.otlp`), agrupa (`otelcol.processor.batch`) e entrega ao Prometheus por remote write. Ele também coleta as métricas de infraestrutura e as manda pelo mesmo caminho.
- O **Prometheus** fica no estado `observabilidade` do Terraform, compartilhado pelos dois ambientes como o Loki. Ele recebe por remote write e não faz scrape dos serviços. As métricas ficam 30 dias, com limite de 10 GB em disco.
- O Prometheus não passa pelo nginx nem tem porta aberta: só o Alloy escreve e só o Grafana lê, pela rede interna.

**Painéis e alertas (no Grafana, ADR-014)**

- Fonte de dados Prometheus provisionada como código, ao lado da do Loki.
- Painéis, também como código: taxa, erros e duração por serviço (RED); runtime do Node; servidor e containers; PostgreSQL; e o negócio (doações, conexões, propostas e entregas por dia).
- Os alertas de taxa de 5xx e de latência passam a usar as métricas, mais precisas que os logs. Entram também:
  - p95 acima de 1 s por 10 minutos;
  - container reiniciando;
  - disco acima de 85%;
  - webhooks de entrega com falha seguida.
- Os alertas continuam indo por e-mail, pelo SMTP do Resend (ADR-015). O Alertmanager fica de fora.

**O que não muda**

O ADR-014 continua valendo para logs, trace id, Loki e alertas por e-mail. Este ADR acrescenta as métricas. Traces distribuídos (Tempo) ficam para outro ADR. O SDK do OpenTelemetry deixa esse caminho pronto, e o id do nginx já tem o formato do trace id do W3C.

## Alternativas consideradas

- **`prom-client` com `/metrics` e scrape do Prometheus:** mais simples, mas preso ao formato do Prometheus, exige expor uma rota de métricas em cada serviço e não abre caminho para os traces.
- **OpenTelemetry Collector (contrib) como container próprio:** é o coletor de referência, mas seria um container a mais fazendo o que o Alloy, já instalado, faz.
- **Métricas tiradas só dos logs (como no ADR-014):** nenhum componente novo, mas os percentis são aproximados e não há métricas de runtime, de containers nem de banco.
- **Grafana Mimir ou VictoriaMetrics:** guardam mais tempo e em escala, mas não há volume que justifique outro sistema para operar.
- **Grafana Cloud:** nada para operar, mas as métricas saem do servidor e o plano gratuito limita o número de séries.

## Consequências

- **Ganhamos:**
  - latência em percentis, erros e uso de recursos de cada serviço, do servidor, dos containers e do banco num lugar só;
  - números do negócio sem consultar o banco;
  - alertas mais precisos;
  - o caminho aberto para traces distribuídos, com o mesmo SDK e o mesmo coletor.
- **Pagamos:**
  - um container a mais (Prometheus) e até 10 GB de disco;
  - dependências novas em cada serviço Node (o SDK e as instrumentações), com alguns milissegundos a mais na partida;
  - um arquivo de instrumentação carregado antes do Nest;
  - disciplina com as labels, conferida na revisão de código;
  - um usuário de monitoração no PostgreSQL de cada ambiente.
- **Rever quando:** precisarmos de traces distribuídos (ADR novo com Tempo), de mais de 30 dias de métricas, ou houver mais de um servidor.
- **Regra no código:** `src/instrumentacao.ts` e `src/compartilhado/metricas/` em cada serviço Node, configuração do Alloy e do Prometheus em `infra/terraform/observabilidade`, painéis e alertas provisionados no Grafana, `docs/arquitetura/implantacao.md`, seções "Stack" e "Dados sensíveis e segurança" do `AGENTS.md`.
