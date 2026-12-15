# Mapa do código

Onde cada coisa mora, para o agente achar sem varrer o repositório. Atualize no mesmo PR que criar, mover ou remover arquivos (AGENTS.md, "Estrutura").

Uma linha por arquivo ou pasta relevante, dizendo o que ele faz em poucas palavras. Arquivos de teste e gerados não entram.

## Infraestrutura do repositório

| Caminho                     | O que é                                                                          |
| --------------------------- | -------------------------------------------------------------------------------- |
| `AGENTS.md`                 | Regras para todos os agentes de IA; `CLAUDE.md` e `GEMINI.md` só o importam      |
| `.agents/skills/`           | Skills (roteiros de tarefa); `.claude/skills` é um link para cá                  |
| `.claude/agents/`           | Subagentes: `revisor-codigo` e `escritor-testes`                                 |
| `.claude/`, `.codex/`, `.gemini/`, `.geminiignore` | Permissões de cada ferramenta de IA, equivalentes entre si |
| `.githooks/`                | Hooks do git (`commit-msg`, `pre-commit`, `pre-push`), ligados pelo `configurar` |
| `.github/workflows/`        | CI, convenções do PR, labels do PR, sincronização de labels, issues das specs, release (tag, Release e produção no push da `main`), publicar (homologação depois do CI da `develop`), imagens (build, Trivy e push), implantar (deploy no runner e rollback) e segurança (Trivy semanal nas imagens em uso). O CI tem o job de qualidade, que manda a cobertura ao SonarQube Cloud e espera o quality gate (ADR-016) |
| `.trivyignore`              | Exceções do Trivy, com motivo e data de revisão na mesma linha                   |
| `sonar-project.properties`  | SonarQube Cloud: organização, projeto, fontes, testes, os `lcov` de cada pacote e as exclusões da cobertura (ADR-016) |
| `.github/actionlint.yaml` | Rótulo do runner self-hosted (`elos`), para o actionlint |
| `.github/ISSUE_TEMPLATE/`   | Modelos de issue: `historia` (HU), `feature`, `bug` e `tarefa`                   |
| `.github/quadro.json`       | Projeto do quadro, colunas e campos usados pelo `scripts/quadro.mjs`             |
| `.github/labels.json`       | Todas as labels do repositório (nome, cor, descrição)                            |
| `scripts/configurar.mjs`    | Configura o clone: hooks e link das skills                                       |
| `scripts/convencoes-git.mjs`| Regras de commit, branch, push, título e destino do PR                           |
| `scripts/bloquear-segredos.mjs` | Bloqueia `.env`, chaves e tokens no commit                                   |
| `scripts/labels.mjs`        | Labels automáticas do PR e sincronização do `labels.json`                        |
| `scripts/issues-das-specs.mjs` | Cria a issue de cada spec aprovada, como sub-issue da HU                      |
| `scripts/quadro.mjs`        | Põe a issue no quadro, troca a coluna e preenche prioridade, tamanho, iteração e datas |
| `scripts/versao.mjs`        | Próxima versão pelos commits desde a última tag e bump de todos os `package.json` (ADR-011) |
| `scripts/trivy.mjs`         | Confere o `.trivyignore` e monta o relatório e a issue da análise semanal do Trivy (ADR-023) |
| `scripts/telas.mjs`         | Sobe o web com a api simulada e captura as telas dos três perfis em 360, 768 e 1440 px, falhando na rolagem lateral em 360 px (ADR-035) |
| `scripts/github.mjs`        | Chamadas à API do GitHub pelo `fetch`                                            |
| `docs/`                     | Specs, arquitetura (C4), ADRs, postmortems, modelos e estes documentos de apoio  |

## Código do projeto

### Raiz

| Caminho               | O que é                                                                     |
| --------------------- | --------------------------------------------------------------------------- |
| `package.json`        | Scripts do monorepo (`dev`, `lint`, `typecheck`, `test`, `build`...) e versão do produto |
| `pnpm-workspace.yaml` | Pacotes do workspace, os que podem rodar script de instalação (`allowBuilds`) e versões forçadas por vulnerabilidade (`overrides`) |
| `docker-compose.yml`  | PostgreSQL de desenvolvimento (`pnpm banco`) e o perfil `completo` pelas imagens (`pnpm completo`), com o serviço de entregas e o simulador |
| `.dockerignore`       | O que fica fora do contexto do build das imagens (`node_modules`, `dist`, `.env`, `.git`) |
| `infra/compose/borda.conf` | nginx da borda do perfil `completo`: `/api` para a api, sem o prefixo, e o resto para o web; `/api/interno` responde 404; na 8081, só `/painel` e `/operador` do simulador (SPEC-024) |
| `infra/ansible/servidor.yml` | Playbook que prepara o servidor: Docker em versão fixa, runner self-hosted, `/srv/elos/`, SSH só por chave, atualizações de segurança (como rodar em `docs/agentes/infra.md`) |
| `infra/ansible/ansible.cfg`, `inventario.exemplo.yml` | Configuração do Ansible e modelo do inventário; o `inventario.yml` real fica fora do Git (ADR-034) |
| `infra/terraform/base/` | Estado `base`: rede de borda, nginx de borda (`borda.conf.tftpl`) e `cloudflared` (ADR-034) |
| `infra/terraform/homologacao/`, `producao/` | Estados dos ambientes; chamam o módulo `ambiente` com o domínio e as imagens; o `producao` tem também o container do backup |
| `infra/terraform/aplicar.sh` | `terraform init` e `apply` de um estado no servidor, num container, pelo socket do Docker; usado pelo `implantar.yml` |
| `infra/terraform/saida.sh` | Lê uma saída de um estado no servidor, como a senha do operador do simulador |
| `infra/backup/` | Imagem e `backup.sh` do backup do banco de produção: pg_dump, restic no R2 e teste de restauração (`docs/agentes/infra.md`, "Backup") |
| `infra/terraform/modulos/ambiente/` | PostgreSQL 17 (databases e usuários por serviço em `databases.sh.tftpl`; usuário de monitoração do Alloy em `monitoracao.sql`), api, web, serviço de entregas e simulador de um ambiente, com o token de serviço e a chave do simulador gerados |
| `infra/terraform/observabilidade/` | Estado `observabilidade`: Loki, Alloy, Prometheus e Grafana, com as redes `elos-observabilidade`, `elos-telemetria` e `elos-monitoracao-<ambiente>` (esta só com o banco do ambiente e o Alloy), e as senhas do usuário de monitoração do PostgreSQL de cada ambiente, nas saídas lidas pelos estados dos ambientes (ADR-014, ADR-024) |
| `infra/observabilidade/` | Configuração do Loki, do Alloy (`config.alloy`: logs, OTLP, servidor e containers; `postgres.alloy` no servidor e `postgres.local.alloy` no compose: o PostgreSQL) e do Prometheus, e o provisionamento do Grafana (fontes, painéis em `grafana/paineis/`, alertas), iguais no compose e no servidor |
| `.env.example`        | Variáveis de ambiente da api e do banco                             |
| `.prettierrc.json`    | Formatação: sem ponto e vírgula, aspas simples, 100 colunas                 |

### `apps/api` (NestJS)

| Caminho                              | O que é                                                           |
| ------------------------------------ | ----------------------------------------------------------------- |
| `Dockerfile`                         | Imagem da api: roda as migrations e sobe a api, sem root          |
| `src/instrumentacao.ts`              | Carregado antes do Nest (`iniciar.mjs` e `pnpm start`): registra o gancho ESM e sobe o OpenTelemetry, só com `OTEL_EXPORTER_OTLP_ENDPOINT` (ADR-024) |
| `src/main.ts`                        | Sobe a api na `PORT`, com o logger pino e CORS para o `WEB_URL`   |
| `src/app.module.ts`                  | Módulo raiz: `ConfigModule`, `LogsModule`, `PrismaModule` e os módulos de domínio |
| `src/compartilhado/logs/`            | Logger pino com trace id, filtro global de exceções (`respostaDeErro`, `paraQuemUsa`) e `RegistroDeAcoes` |
| `src/compartilhado/metricas/`        | `contar()` e os contadores `elos_*` com as labels permitidas (`metricas.ts`); `telemetria.ts` sobe o SDK do OpenTelemetry (ADR-024) |
| `src/compartilhado/prisma/`          | `PrismaService` (cliente com o adaptador pg) e o módulo global; `travas.ts`, a trava de transação do PostgreSQL usada pelos admins e pela pontuação |
| `src/compartilhado/entregas/`        | `ServicoDeEntregas`: cliente HTTP do `apps/entregas` (`ENTREGAS_URL`, `ENTREGAS_TOKEN`) e a conferência do token nos avisos (ADR-018, SPEC-019) |
| `src/compartilhado/cnpj/`            | `ConsultaDeCnpj`: consulta pública do CNPJ na BrasilAPI, só com os campos usados (ADR-021); `situacao-do-cnpj.ts`, com as mensagens e a regra de um cadastro por CNPJ, de doador ou de instituição (SPEC-004) |
| `src/compartilhado/formatos.ts`      | `FORMATO_DE_UUID` e `inicioDoDia`, usados por ofertas e necessidades |
| `src/compartilhado/frentes.ts`       | Frente de atuação no contrato e no banco, que não aceita hífen (SPEC-004 e SPEC-005) |
| `src/compartilhado/limites/`         | `LimiteDeCadastros`: 5 cadastros por hora e por IP, somando os de doador e os de instituição (SPEC-004, CA-26) |
| `src/compartilhado/email/`           | `EnvioDeEmail`; `EmailPeloResend` (com `RESEND_CHAVE`, e a lista `EMAIL_DESTINOS_PERMITIDOS` em homologação), `EmailNoLog` (sem a chave) e `EmailFalso` (testes), escolhidos no `email.module.ts` (ADR-015) |
| `src/compartilhado/sessao/`          | Guards globais `GuardaDeSessao` (cookie `acesso`, `@Publica()`, `@Perfis(...)`, `@SessaoAtual()`) e `GuardaDeOrigem` (CSRF), cookies da sessão e o `JwtModule` (ADR-012); `tokens.ts` gera o token dos links e da renovação e o hash que vai ao banco |
| `src/compartilhado/termos.ts`        | Versão dos termos do admin (`TERMOS_DO_ADMIN`), usada pelo `admin:criar` e pelo convite (SPEC-009) |
| `src/modulos/auth/`                  | Rotas de `/auth`: entrar, renovar, sair, sessão, confirmar e-mail, reenviar o link, recuperar e definir a senha; `primeiro-admin.ts` (SPEC-002) |
| `src/modulos/admins/`                | Só do admin: `GET /admins`, `POST /admins/convites` e `POST /admins/:id/desativacao`; e o público `POST /auth/aceitar-convite`, com limite por IP (SPEC-009) |
| `src/criar-admin.ts`                 | Comando `admin:criar`: cria o primeiro admin com `ADMIN_EMAIL` e `ADMIN_SENHA` do ambiente |
| `src/demonstracao/`                  | Dados de demonstração (#213): `demonstracao.ts` (comando, recusa produção), `dados.ts` (contas e doações fictícias), `semear.ts` (grava pelos serviços da api) e `protecao.ts`; como rodar em `infra.md` |
| `src/modulos/doadores/`              | `GET /cnpj/:cnpj` (com `?para=instituicao`, confere a natureza jurídica; SPEC-004), `POST /doadores` e a nova tentativa das consultas pendentes (SPEC-001) |
| `src/modulos/instituicoes/`          | `POST /instituicoes`, com a frente e o responsável técnico da saúde, e a nova tentativa das consultas pendentes (SPEC-004) |
| `src/modulos/cadastros/`             | Fila e decisão do admin (`/cadastros/pendentes`, `/cadastros/:id`, `aprovacao` e `recusa`), com quem decidiu e quando na `Conta` (SPEC-003); doadores e instituições, com a frente e o responsável técnico (SPEC-005) |
| `src/modulos/ofertas/`               | Só do doador: `POST /ofertas` grava a oferta com os itens e o modo da entrega calculado pela api (SPEC-007); `GET /ofertas`, `POST /ofertas/:id/cancelamento` e `POST /ofertas/:id/retirada` (SPEC-012), e o `OfertasVencidas`, que expira as vencidas a cada minuto (SPEC-008); `GET /ofertas/chegadas` e `GET /ofertas/:id/entrega`, as entregas e retiradas do doador (SPEC-028) |
| `src/modulos/necessidades/`          | Só da instituição: `GET`, `POST` e `PUT` de `/necessidades`, o encerramento, a frente da instituição e o `NecessidadesVencidas`, que encerra pela data-limite a cada minuto (SPEC-006) |
| `src/modulos/mensagens/`             | Conversa da retirada: `GET` e `POST` de `/propostas/:id/mensagens` (instituição) e de `/ofertas/:id/mensagens` (doador), com o bloqueio de contato (SPEC-013); a denúncia da mensagem da outra parte, em `POST .../mensagens/:mensagemId/denuncia` (SPEC-022) |
| `src/modulos/impacto/`               | `GET /impacto` (público, recalculado no máximo por hora, com a agregação mínima de `calculo.ts`; SPEC-014), `GET /impacto/doador` (SPEC-015) e `GET /impacto/instituicao` (SPEC-016) |
| `src/modulos/conexoes/`             | A `RodadaDaConexao`, a cada minuto, expira as propostas vencidas, manda os lembretes e propõe as ofertas disponíveis; a pontuação fica em `pontuacao.ts` (SPEC-010). `/propostas` da instituição (ver, aceitar, recusar) e as frases da pontuação em `frases.ts` (SPEC-011); o código de retirada sorteado na escolha da retirada (SPEC-012), ou já no aceite da oferta só de retirada; a cotação, o pedido da entrega e a escolha da retirada (SPEC-019); o histórico da entrega, a troca pela retirada e as novas tentativas em `tentativas-de-entrega.service.ts`, pela `RodadaDaEntrega` a cada minuto, com o que é comum ao primeiro pedido em `entrega.ts` (SPEC-025); o prazo de espera da entrega que falha em `espera-da-entrega.service.ts`, a devolução da doação em `devolucao.service.ts` e os e-mails em `avisos-da-entrega.service.ts` (SPEC-026); o e-mail ao doador de que o entregador não vem mais em `avisos-ao-doador.service.ts` (SPEC-028); `eventos-da-entrega.controller.ts`, a rota `/interno/entregas/eventos` do serviço de entregas, com o guard do token de serviço |
| `src/modulos/pontuacao/`             | Só do admin: `GET` e `PUT /pontuacao` e `GET /pontuacao/historico`; o `PontuacaoService` guarda as versões da configuração e é usado pela rodada da conexão (SPEC-021) |
| `src/modulos/denuncias/`             | Só do admin: `GET /denuncias?situacao=`, `GET /denuncias/:id` (com a conversa só com "Doador" e "Instituição") e `POST /denuncias/:id/encerramento` (SPEC-022) |
| `src/modulos/administracao/`         | Só do admin: `GET /admin/ofertas`, `/admin/necessidades` e `/admin/conexoes`, com filtros e busca, e `GET /admin/conexoes/:id`, a auditoria da conexão (SPEC-032 e SPEC-033) |
| `src/modulos/saude/`                 | `GET /saude`: api no ar, banco acessível e versão (`VERSAO`)      |
| `prisma/schema.prisma`               | Schema do banco: `Conta`, `Doador` e `TokenDeConfirmacao` (SPEC-001); `TokenDeRenovacao` e `TokenDeNovaSenha` (SPEC-002); `Oferta` e `ItemDaOferta` (SPEC-007); `Instituicao` (SPEC-004); `Necessidade` (SPEC-006); `Proposta` (SPEC-010); `Mensagem` (SPEC-013); `ConviteDeAdmin` e a situação `desativada` da `Conta` (SPEC-009); `ConfiguracaoDaPontuacao` (SPEC-021); `Denuncia` (SPEC-022) |
| `prisma/migrations/`                 | Migrations, aplicadas pelo `prisma:aplicar` na subida da imagem   |
| `prisma.config.ts`                   | Configuração do Prisma: lê o `.env` da raiz                       |
| `test/`                              | Testes e2e com o banco real, um arquivo de cada vez (`fileParallelism: false` em `vitest.config.e2e.ts`), porque a rodada da conexão olha o banco inteiro |

### `apps/web` (React + Vite)

| Caminho                         | O que é                                                        |
| ------------------------------- | -------------------------------------------------------------- |
| `Dockerfile`, `nginx.conf`      | Imagem do web: build do Vite no nginx sem root, porta 8080     |
| `vite.config.ts`                | Vite; no desenvolvimento, encaminha `/api` para a api; no build, separa o React e as bibliotecas em arquivos próprios |
| `index.html`, `public/`         | Página do app, com o manifesto e a cor do tema; `public/manifest.webmanifest`, `public/sw.js` (service worker próprio: só os arquivos do app, nada de `/api`; página da rede antes do cache) e `public/icones/` (SPEC-018); `public/previa.png`, a imagem da prévia do link (SPEC-029 e SPEC-030) |
| `src/main.tsx`                  | Entrada: `QueryClientProvider` e `RouterProvider`; registra o service worker e lê a conexão do navegador |
| `src/pwa.test.ts`               | Manifesto e service worker (SPEC-018, CA-1, CA-10 e CA-11)     |
| `src/previa.test.ts`            | Tags da prévia do link no `index.html` (SPEC-029, CA-18)       |
| `src/rotas.tsx`                 | Junta as rotas dos módulos sob a `Raiz` do módulo `navegacao`, com o "não encontrado" (`*`) e a página de erro |
| `src/compartilhado/api.ts`      | Instância do Axios (`/api`, com cookies); `buscar`, `enviar`, `substituir` (PUT) e `enviarSemResposta`, validados pelo schema do contrato; `ErroDaApi` com o trace id e `mensagemDoErro` para a tela; renovação da sessão num 401 (uma de cada vez) e `definirAoTerminarSessao` |
| `src/compartilhado/consultas.ts` | `criarClienteDeConsultas`: `QueryClient` que tenta de novo uma vez só na falha de rede ou 5xx; envios sem fila quando falta conexão (ADR-029) |
| `src/compartilhado/guardados.ts` | O que fica no aparelho para usar sem conexão (ADR-029, SPEC-018): `guardar`, `lerGuardado` (24 h), `apagarTudoGuardado` (ao sair e quando a sessão termina), `useConectado` e `useGuardadoSemConexao` |
| `src/compartilhado/instalacao.ts` | Guarda o convite de instalação do navegador (`useConviteDeInstalacao`), diz se o app foi aberto pela tela inicial (`estaInstalado`) e registra o service worker no build (SPEC-018) |
| `src/compartilhado/paginas/`    | `Layout`, `NaoEncontrado`, `ErroNaPagina` (com o "Código para o suporte"), `Termos` (texto provisório), `Moldura` (coluna estreita das telas de entrada, com `Aviso`, `Recusa` com "Tentar de novo", `Alerta`, `Carregando` e `Vazio`) e `Pagina` (página de largura cheia das áreas com sessão: cabeçalho, título, descrição, `Secao` em cartão e `Destaque` para o que espera a pessoa; #178, #286); `TituloDaAba` (título da aba por rota) e `LinkDeTexto` (link de texto com alvo de 24 px; #288); `Situacao` (etiqueta com ícone e cor) e `Icones` (o da categoria; #285); `SemConexao` (avisos sem conexão) e `ConviteDeInstalacao` ("Instalar o Elos" no `/entrar`; SPEC-018) |
| `src/modulos/navegacao/`        | `Raiz` das rotas: nas áreas `/instituicao`, `/doador` e `/admin`, a barra lateral do perfil (`BarraLateral`, com o contador de propostas e o "Sair") e, no celular da instituição e do doador, a `BarraInferior`, com os itens de `itens.ts` (#285); no `/` e no `/por-tras-do-elos`, a largura inteira da apresentação; nas demais, a entrada em duas colunas do protótipo, com o impacto no `/entrar` (#178) |
| `src/hooks/use-mobile.ts`       | Se a tela é estreita, para a barra lateral do shadcn/ui virar menu (reescrito com `useSyncExternalStore`) |
| `src/compartilhado/horario.ts`  | Hora, data e data com hora no fuso de Fortaleza, seja qual for o fuso do aparelho, e o tempo que falta para um prazo |
| `src/compartilhado/documentos.ts` | `cnpjComMascara`: a máscara do CNPJ, inclusive o alfanumérico (fila de cadastros e listas da auditoria) |
| `src/compartilhado/categorias.ts` | Rótulos das categorias, os mesmos na oferta e na necessidade |
| `src/compartilhado/Ajuda.tsx` | Botão de ajuda (ícone de informação) com a explicação de um campo num tooltip, que abre pelo mouse, pelo foco e pelo toque |
| `src/compartilhado/CampoDeTexto.tsx` | Campo do formulário com o rótulo, a ajuda ao lado dele (`ajuda`), a legenda, o `maxLength` (`maximo`) e a mensagem do schema embaixo |
| `src/modulos/apresentacao/`     | O `/`: `Inicio` (painel do perfil, `/entrar` no app instalado ou a apresentação) e a `PaginaDeApresentacao`, com as `Ilustracoes` das telas, o `Laco` e o `Rodape`; a `PaginaPorTrasDoElos` em `/por-tras-do-elos`. As duas páginas são carregadas em arquivo próprio e usam a `Folha`, com a letra delas (SPEC-029 e SPEC-030) |
| `src/modulos/auth/`             | Telas de entrar, confirmar o e-mail, recuperar e definir a senha; `ComPerfil` e `BotaoSair`, usados pelos módulos `cadastros`, `ofertas`, `necessidades`, `conexoes` e `admins`; `sessao.ts` com o painel de cada perfil e o aviso de sessão terminada (SPEC-002) |
| `src/modulos/cadastros/`        | Painel do admin: fila "Aprovações de cadastro" em `/admin`, conferência em `/admin/cadastros/:id` e o diálogo "Recusar cadastro" (SPEC-003); o tipo, a frente e o responsável técnico das instituições (SPEC-005) |
| `src/modulos/admins/`           | "Administradores" em `/admin/administradores`, com o convite, a lista e a desativação, e "Definir senha" do convite em `/convite` (SPEC-009) |
| `src/modulos/ofertas/`          | Painel do doador em `/doador`, com o "Nova oferta" e "Minhas ofertas" com o cancelamento (SPEC-008) e o "Confirmar retirada" (SPEC-012), as situações "Conectada" e "Concluída" com o destino anônimo (SPEC-020), e a tela "Nova oferta" em `/doador/ofertas/nova`, com a prévia do veículo (SPEC-007); "Entregas e retiradas" em `/doador/entregas` e a entrega da oferta em `/doador/ofertas/:id/entrega`, que busca de novo a cada 30 segundos (SPEC-028); `formato.ts` com os rótulos de modo e situação |
| `src/modulos/necessidades/`     | Tela "Necessidades" em `/instituicao/necessidades`, com as abas e o encerramento, e "Nova necessidade" e a edição, com as categorias da frente (SPEC-006) |
| `src/modulos/mensagens/`        | `Conversa` (usada na proposta da instituição) e a página do doador em `/doador/ofertas/:id/retirada`, atualizada a cada 10 segundos (SPEC-013); o `DialogoDaDenuncia` da mensagem da outra parte (SPEC-022) |
| `src/modulos/impacto/`          | Cartões "Impacto do Elos" (na entrada e nos três painéis; SPEC-014), "Nosso impacto" (painel do doador; SPEC-015) e "O que recebemos" (painel da instituição; SPEC-016), os dois pelo `ImpactoProprio` |
| `src/modulos/conexoes/`         | Painel da instituição (`/instituicao`, com o contador de propostas pendentes) e as telas "Propostas" e "Proposta de doação", com o aceite e a recusa (SPEC-011) e a seção "Retirada" com o endereço e o código (SPEC-012); `ComoChega.tsx`, a seção "Como a doação chega?" com a cotação, o diálogo do pedido e a entrega pedida (SPEC-019), com o histórico, o aviso da falha e a troca pela retirada (SPEC-025), a confirmação do novo valor e a desistência (SPEC-026) |
| `src/modulos/pontuacao/`        | Tela "Pontuação e prazos" do admin em `/admin/pontuacao`, com os pesos, os prazos, os dígitos do CEP e o histórico (SPEC-021) |
| `src/modulos/denuncias/`        | Telas do admin "Denúncias" (`/admin/denuncias`, abas na URL) e o detalhe com a conversa e o encerramento (`/admin/denuncias/:id`) (SPEC-022) |
| `src/modulos/administracao/`    | Telas "Auditoria" (`/admin/auditoria`, abas, filtros e busca na URL) e a auditoria da conexão (`/admin/auditoria/conexoes/:id`) (SPEC-032 e SPEC-033) |
| `src/modulos/doadores/`         | Cadastro (`/cadastro`, telas 1.2 a 1.4), de doador e, com "Sou instituição (ONG)", de instituição (SPEC-004): consulta do CNPJ antes do envio, "Cadastro em análise" com a hora da nova tentativa em Fortaleza (SPEC-001) |
| `src/modulos/instituicoes/`     | `api.ts` e `consultas.ts` do `POST /instituicoes`, usados pela tela de cadastro do módulo doadores (SPEC-004); `formato.ts` com os rótulos das frentes |
| `src/modulos/saude/`            | `PaginaInicial` (em `/situacao`) e `SituacaoDaApi` (pelo `useSaude` de `consultas.ts`): mostra se a api e o banco estão no ar; `VersaoDoSistema`, exposta no `index.ts`, mostra a versão no `/entrar` (#307), com o número do último lançamento junto do commit na homologação (`formato.ts`, #311) |
| `src/components/ui/`            | Componentes do shadcn/ui (`alert`, `button`, `card`, `checkbox`, `dialog`, `form`, `input`, `label`, `native-select`, `radio-group`, `tabs`, `textarea`), gerados pelo CLI |
| `src/lib/utils.ts`              | `cn` do shadcn/ui, para juntar classes do Tailwind             |
| `src/index.css`                 | Tailwind e o tema do shadcn/ui                                 |
| `src/testes/configurar.ts`      | Configuração dos testes (jest-dom, limpeza, api falsa restaurada e `ResizeObserver` vazio para o Radix) |
| `src/testes/renderizar.tsx`     | `renderizar` e `renderizarRotas`: renderizam com router de memória e `QueryClient` sem nova tentativa |
| `src/testes/api-falsa.ts`       | `responder` e `falharSemResposta`: trocam o adaptador do Axios nos testes |
| `src/testes/formulario.test.tsx` | Molde de formulário: react-hook-form, `zodResolver` com o schema dos contratos e o `Form` do shadcn/ui |
| `components.json`               | Configuração do CLI do shadcn/ui                               |

### `apps/entregas` (NestJS)

| Caminho                         | O que é                                                        |
| ------------------------------- | -------------------------------------------------------------- |
| `Dockerfile`, `iniciar.mjs`     | Imagem `elos-entregas`, no molde da api: aplica as migrations e sobe |
| `prisma/`                       | Schema e migrations do banco `entregas`: uma linha por entrega, pela referência (id da proposta) |
| `src/modulos/entregas/`         | `POST /cotacoes` e `POST /entregas` (idempotente pela referência); `simulador.ts` é o cliente do provedor; `provedor.controller.ts` e `eventos.service.ts` recebem o webhook assinado do simulador (SPEC-023); `acompanhamento.service.ts` avisa a api e, a cada 5 min, consulta a entrega sem evento há mais de 5 min |
| `src/compartilhado/acesso/`     | Guard global do `ENTREGAS_TOKEN`; `/saude` e `/provedor/eventos` (que confere a assinatura) ficam fora dele |
| `src/compartilhado/erros/`, `logs/`, `prisma/` | Copiados do simulador, porque os apps não se importam (ADR-018) |
| `test/`                         | E2e das rotas com o provedor trocado e o banco `entregas_teste` |

### `apps/simulador-entregas` (NestJS)

| Caminho                         | O que é                                                        |
| ------------------------------- | -------------------------------------------------------------- |
| `prisma/`                       | Schema e migrations do banco do simulador, com a configuração inicial da SPEC-017 |
| `src/modulos/cotacoes/`         | `POST /cotacoes`; `calculo.ts` tem a distância fictícia pelos CEPs e o valor |
| `src/modulos/pedidos/`          | Pedidos: criar, consultar e cancelar; `avanco.service.ts` muda a situação, `limpeza.service.ts` apaga endereços após 30 dias e `rodadas.ts` agenda os dois |
| `src/modulos/configuracao/`     | Lê e troca as tarifas, os tempos, as falhas e o modo manual (SPEC-027) |
| `src/modulos/operador/`         | API do painel em `/operador/*` (SPEC-024): login do operador com sessão no banco (`sessao.*`), guards da sessão e do `Origin` (`guardas.ts`), lista, detalhe, controles e reenvio de aviso (`painel.*`); `GET` e `PUT /operador/configuracao` (SPEC-027, `configuracao.controller.ts`) |
| `src/compartilhado/painel/`     | `servirPainel`: entrega o build do painel em `/painel` e leva a raiz até ele |
| `painel/`                       | Painel do operador (`@elos/painel-simulador`, React, Vite e shadcn/ui): `modulos/sessao` (entrar, sair, área com sessão), `modulos/pedidos` (lista, detalhe, controles e avisos) e `modulos/configuracao` (tela 6.4, SPEC-027), no molde do web |
| `src/modulos/webhooks/`         | `webhooks.service.ts` assina e envia os eventos de mudança de situação, com novas tentativas por 24 h; `rodada-dos-webhooks.ts` roda o envio a cada 5 s (SPEC-023) |
| `Dockerfile`, `iniciar.mjs`     | Imagem `elos-simulador`, no molde da api (#199)                |
| `src/compartilhado/acesso/`     | Guard global da chave de API; as rotas com `@SemChaveDeApi()` (as do painel) ficam fora dele |
| `src/compartilhado/erros/`      | `ErroDaApi` (a única mensagem que sai na resposta), o filtro e `validar` |
| `src/compartilhado/logs/`       | Logger com trace id e id do pedido; copiado da api, porque os apps não se importam (ADR-022) |
| `test/`                         | E2e por critério da SPEC-017, da SPEC-023 e da SPEC-024; `apoio.ts` sobe o app sem as rodadas do relógio, captura o log e entra como operador |

### `packages/contratos`

| Caminho          | O que é                                              |
| ---------------- | ---------------------------------------------------- |
| `src/index.ts`   | O que o pacote exporta                               |
| `src/erro.ts`    | `respostaDeErro` e `traceId`: corpo de todo erro da api |
| `src/saude.ts`   | `respostaDaSaude`: resposta do `GET /saude`          |
| `src/auth.ts`    | `perfil`, `entrada`, `pedidoDeLink`, `confirmacaoDeEmail`, `novaSenha`, `respostaDaSessao` e a mensagem do e-mail não confirmado (SPEC-002) |
| `src/cadastros.ts` | `filaDeCadastros`, `detalheDoCadastro`, `recusaDeCadastro` e a mensagem do cadastro já analisado (SPEC-003); `tipoDeCadastro` e os dados da instituição (SPEC-005) |
| `src/ofertas.ts` | `novaOferta`, `respostaDaOferta`, `modoDaEntrega` (moto, carro ou só retirada) e `validadeAntesDeAmanha` (a validade precisa ser a partir de amanhã, #269), com o dia em Fortaleza (SPEC-007); `ofertasDoDoador` e as mensagens do cancelamento (SPEC-008) |
| `src/mensagens.ts` | `temContato` (a regra de bloqueio), `novaMensagem`, `mensagemDaConversa` e as mensagens da conversa (SPEC-013) |
| `src/impacto.ts` | `impactoDaPlataforma`, `impactoDoDoador`, `impactoDaInstituicao` (os dois são o `impactoProprio`), `MINIMO_DA_AGREGACAO` e `arredondarKg` (SPEC-014 a SPEC-016) |
| `src/pontuacao.ts` | `valoresDaPontuacao`, `edicaoDaPontuacao`, `historicoDaPontuacao`, os limites e os `VALORES_INICIAIS_DA_PONTUACAO` (SPEC-021) |
| `src/denuncias.ts` | `novaDenuncia`, `encerramentoDaDenuncia`, `denunciaNaLista`, `detalheDaDenuncia`, os rótulos dos motivos e as mensagens da denúncia (SPEC-022) |
| `src/administracao.ts` | Filtros, listas e detalhe da auditoria do admin (SPEC-032 e SPEC-033) |
| `src/necessidades.ts` | `novaNecessidade`, `necessidadeDaInstituicao`, as categorias por frente e a data-limite em Fortaleza (SPEC-006) |
| `src/doadores.ts` | `cnpj` (com o alfanumérico), `cadastroDeDoador`, `LIMITES_DO_CADASTRO` (os máximos dos campos, também no `maxLength` da tela) e as respostas da consulta e do cadastro |
| `src/simulador-entregas.ts` | API do provedor simulado: cotação, pedido, situações e mensagens (SPEC-017); evento do webhook, cabeçalhos da assinatura e mensagens da recusa (SPEC-023); entrada, lista e detalhe do painel do operador e os rótulos das situações (SPEC-024); configuração da simulação (SPEC-027); previsão da coleta no pedido e no evento (SPEC-028) |
| `src/entregas.ts` | API do serviço de entregas para a api: cotação, pedido com a referência e o evento de situação (ADR-018, SPEC-019), com a previsão da coleta (SPEC-028) |
| `src/coletas.ts` | Entregas e retiradas do doador: a linha da lista, a entrega da oferta, os rótulos das situações e as frases da coleta que não vem (SPEC-028) |
| `src/instituicoes.ts` | `cadastroDeInstituicao`, `frenteDeAtuacao` e a tabela das naturezas jurídicas aceitas (SPEC-004) |
