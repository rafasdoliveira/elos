# ADR-014 · Observar a aplicação por logs estruturados com trace id, no Loki e no Grafana

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #15, ADR-008, ADR-010

## Contexto

Com homologação e produção no servidor próprio (ADR-010), é preciso achar o que aconteceu numa ação de quem usa, do clique ao banco, e ser avisado quando algo cai. O dono escolheu trace id em todas as ações, Loki e Grafana. Os logs não podem quebrar o anonimato (ADR-008).

## Decisão

**Trace id**

- O nginx de borda gera um id de 32 caracteres hexadecimais por requisição (`$request_id`, compatível com o trace id do W3C) e o envia à api no header `X-Trace-Id`; se a requisição já trouxer um, ele é mantido.
- A api guarda o trace id no contexto da requisição (`AsyncLocalStorage`), escreve-o em toda linha de log e o devolve no header `X-Trace-Id`. Respostas de erro levam `traceId` no corpo.
- O web mostra o trace id na mensagem de erro ("Código para o suporte: ..."), para quem usa poder informá-lo.
- Toda ação de negócio (criar oferta, conectar, aprovar cadastro) registra um evento com `acao` (`oferta.criada`), `traceId`, id opaco da conta e perfil.

**Logs**

- Api com pino (`nestjs-pino`), em JSON na saída padrão: `nivel`, `mensagem`, `traceId`, `rota`, `status`, `duracaoMs`, `ambiente`, `versao`.
- Proibido em log: senha, token, cookie, e-mail, nome, CNPJ, endereço e corpo de requisição. O pino tira `authorization`, `cookie` e `set-cookie` (`redact`), e campos de identificação só aparecem como id opaco.
- nginx em JSON com o mesmo `traceId`.

**Coleta e visualização**

- Grafana Alloy lê os logs dos containers pelo socket do Docker e os envia ao Loki, com as labels `ambiente`, `servico` e `container`.
- Loki e Grafana são compartilhados pelos dois ambientes, no estado `observabilidade` do Terraform. Logs ficam 30 dias.
- Grafana em `grafana.<dominio>`, atrás do nginx, com login próprio (senha do admin em secret); sem acesso anônimo.
- No Grafana: painel por ambiente (requisições, erros 5xx, latência a partir dos logs), busca por trace id e alertas por e-mail (pelo SMTP do Resend, ADR-015) para: taxa de 5xx alta, `/api/saude` sem `ok` e backup sem sucesso há mais de 26 horas (ADR-017).

## Alternativas consideradas

- **OpenTelemetry com Tempo (traces distribuídos):** mostra o tempo de cada etapa, mas com um serviço só (a api) o log com trace id resolve; o formato W3C do id deixa a porta aberta.
- **Prometheus para métricas:** mais preciso que métricas tiradas dos logs; entra quando os painéis pedirem.
- **Promtail:** descontinuado em favor do Alloy.
- **Serviço SaaS (Grafana Cloud, Datadog):** sem operar nada, mas os logs saem do servidor e o plano gratuito tem limites.

## Consequências

- **Ganhamos:** uma ação de quem usa é encontrada pelo trace id nos logs do nginx e da api; alertas antes de alguém reclamar.
- **Pagamos:** três containers a mais no servidor (Alloy, Loki, Grafana) e espaço em disco para 30 dias de logs; disciplina para não registrar dados pessoais.
- **Rever quando:** houver mais de um serviço (traces distribuídos) ou mais de um servidor.
- **Regra no código:** `src/compartilhado/logs/` na api, `src/compartilhado/api.ts` no web, `infra/terraform/observabilidade`, "Dados sensíveis e segurança" no `AGENTS.md`.
