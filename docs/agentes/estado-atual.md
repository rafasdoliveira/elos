# Estado atual

O que está em transição, pendente ou diferente do combinado, por assunto. Leia o item do assunto antes de começar uma tarefa nele (AGENTS.md, "Referências").

Regras deste arquivo:

- Curto: uma a três linhas por item, apontando para a spec, o ADR ou a issue em vez de repetir o conteúdo
- Só o que o código não mostra sozinho: mock no lugar de endpoint que ainda não existe, regra que difere da especificação, migração pela metade
- Item resolvido sai daqui no mesmo PR que o resolve

## Projeto

- Primeiro módulo de domínio: `doadores` (SPEC-001), na api (#75), com as contas no `schema.prisma`, e no web (#125), com o cadastro em `/cadastro` e o "Cadastro em análise". O `/termos` tem só o texto provisório, até o dono entregar o definitivo. Os outros módulos nascem das HUs e specs.
- E-mail pelo Resend (#20) quando o ambiente tem `RESEND_CHAVE` (secrets `HOMOLOGACAO_RESEND_CHAVE` e `PRODUCAO_RESEND_CHAVE`); homologação só envia para a lista `HOMOLOGACAO_EMAIL_DESTINOS_PERMITIDOS`. Sem a chave, o e-mail vai para o log (`EmailNoLog`): o link de confirmação aparece; o de nova senha (`sensivel`) só no desenvolvimento e no perfil `completo`. Os e-mails ainda são só texto; o HTML do ADR-015 entra com o primeiro modelo que precisar dele. Sem fila: falha no envio fica no log (`email.falhou`) e não é reenviada.
- Autenticação na api (SPEC-002, #109): login, renovação com rotação, sair, confirmação do e-mail, nova senha e o primeiro admin (`pnpm --filter @elos/api admin:criar`), com o `GuardaDeSessao` e o `GuardaDeOrigem` globais em `compartilhado/sessao/`. Toda rota nova precisa de `@Publica()` ou `@Perfis(...)`; sem nenhum dos dois, exige sessão de qualquer perfil. No web, o módulo `auth` tem as telas de entrar e recuperar o acesso e o painel provisório `/instituicao` (o título, o botão "Necessidades" da SPEC-006 e o "Sair"), que a HU de perfil substitui; o `/doador` já tem o "Nova oferta" (SPEC-007); o `/admin` já é a fila de aprovação (SPEC-003). A api não sobe sem o `JWT_SEGREDO` com 32 caracteres ou mais (`.env.example`). O interceptor do Axios faz uma renovação de cada vez, inclusive entre abas (`navigator.locks`): duas com o mesmo cookie contariam como reuso e encerrariam a sessão em todos os aparelhos.
- Logs em JSON com trace id prontos na api (#18). Bibliotecas do web prontas (ADR-013, #16), com a renovação da sessão num 401 no `compartilhado/api.ts` (#109). O `/` leva ao painel do perfil ou ao `/entrar`; a situação da api mora em `/situacao`. E-mail pelo Resend (ADR-015) e cobertura com SonarQube Cloud (ADR-016) decididos e ainda não instalados; issues #17 (cobertura e SonarQube) e #20 (e-mail).
- O nginx da borda (do servidor e o local) gera o `X-Trace-Id`, repassa para a api e grava no log de acesso em JSON com o mesmo campo `traceId` (ADR-014, #19); a api só gera o id quando a requisição chega sem ele.
- Métricas com OpenTelemetry (ADR-024): a api já é instrumentada (#39) e envia por OTLP quando há `OTEL_EXPORTER_OTLP_ENDPOINT`; o Prometheus, o Alloy recebendo OTLP e o painel "Elos · métricas" com os alertas vieram com a #40 (`docs/agentes/infra.md`, "Observabilidade"). Traces e logs do SDK ficam desligados. Falta o coletor do PostgreSQL (`prometheus.exporter.postgres`), que precisa de um usuário só de leitura em cada banco. No Docker Desktop, o disco do servidor não aparece no painel: a raiz da máquina não é montada como `/`; no servidor Linux aparece.
- Backup do banco de produção pronto (ADR-017, #21): pg_dump diário com restic no Cloudflare R2 e teste de restauração semanal (`docs/agentes/infra.md`, "Backup"). Só sobe com os secrets `PRODUCAO_BACKUP_*`.

## Implantação

- Decidida no ADR-032, sem Kubernetes: primeiro na máquina local com Docker Compose, depois no servidor com o deploy do ADR-010 (Terraform com o provider Docker, nginx, runner self-hosted), com o Cloudflare Tunnel no lugar do certbot (ADR-034), e o Ansible preparando a máquina; versão pelos commits com tag na `main` (ADR-011). Desenho em `docs/arquitetura/implantacao.md`.
- Imagens da api e do web e perfil `completo` prontos (#10), por enquanto só com web, api e banco. A imagem da api é distroless desde a #101 (sem shell; as migrations rodam pelo `apps/api/iniciar.mjs`) e tem cerca de 630 MB. O que sobra é quase todo da CLI do Prisma, usada no `migrate deploy`: ela carrega o Studio e o `prisma dev` logo ao iniciar, então não dá para tirar as dependências dela, e trocá-la por um migrador próprio ficou de fora da #82. Com o web e a api no mesmo domínio, o `WEB_URL` e o CORS do `main.ts` ficam sem uso no perfil `completo`, mas foram mantidos por estar fora do escopo da #10. A versão pelos commits (#11), o Ansible e o Terraform (#12) e o deploy pelo runner self-hosted (#13) estão prontos: homologação a cada push na `develop` e produção no merge do PR de release (AGENTS.md, "8. Implantação"). Os logs no Loki e no Grafana (#19) estão prontos, no perfil `observabilidade` e no estado `observabilidade` do servidor, com painéis e alertas como código (`docs/agentes/infra.md`, "Observabilidade"); os alertas só vão por e-mail quando o Resend estiver configurado (#20 e o secret `OBSERVABILIDADE_RESEND_CHAVE`). As métricas no Prometheus (#40) também estão prontas.
- A imagem `docs/arquitetura/visao-geral.png` ainda mostra o cluster k3s e o Argo CD; precisa ser redesenhada no Figma e exportada de novo.
- Servidor e domínio decididos no ADR-034 (#88): nuvem privada do @AMorlin, entrada pelo Cloudflare Tunnel sem porta aberta, em `elos.amorlin.dev`, `elos-homolog.amorlin.dev`, `elos-simulador.amorlin.dev`, `elos-simulador-homolog.amorlin.dev` e `elos-grafana.amorlin.dev`. A máquina escolhida na #12 é um container LXC só do projeto, isolado da rede interna. O playbook do Ansible (`infra/ansible/`, #12) preparou a máquina e registrou o runner; como rodar está em `docs/agentes/infra.md`. Registrar o runner e os secrets do deploy exige papel de admin no repositório.
- Conta no Resend pronta, com o domínio `amorlin.dev` verificado. O ADR-015 previa o subdomínio `mail.<dominio>`, mas o Resend da conta não aceitou cadastrá-lo; os remetentes ficam em `@amorlin.dev`, e o ADR-015 precisa da equipe para registrar a mudança. Rota do túnel para `elos-grafana.amorlin.dev` pronta (ADR-034). Também do dono: organização no SonarQube Cloud ligada ao repositório e o secret `SONAR_TOKEN`; bucket no Cloudflare R2 com chave de acesso para o backup e a senha do restic guardada fora do GitHub (ADR-017).

## Medicamentos

- Só isentos de prescrição, para instituições de saúde com responsável técnico (ADR-020). A categoria segue bloqueada no código até a spec citar a norma sanitária, ser revista por um farmacêutico e ser aprovada; a spec define a validade mínima e as exclusões.

## Conexão entre ofertas e necessidades

- Publicar oferta pronto (SPEC-007, #139): o doador publica em `/doador/ofertas/nova`, e a oferta fica `disponivel`, ainda sem conexão. O modo da entrega (moto, carro ou só retirada) sai de `modoDaEntrega` em `@elos/contratos`, com os limites fixados na spec; a api recalcula ao gravar. O serviço de entregas (ADR-018) deve reaproveitar essa função.
- Minhas ofertas pronto (SPEC-008, #142): a lista no `/doador`, o cancelamento da oferta aguardando conexão e a expiração automática (`OfertasVencidas`, a cada minuto). As situações da conexão, o destino anônimo e a oferta dividida entram numa segunda spec da HU #51, com as conexões; a HU só fecha com ela.
- Necessidades pronto (SPEC-006, #137): a instituição registra, edita e encerra em `/instituicao/necessidades`, e as abertas com a data-limite vencida são encerradas a cada minuto (`NecessidadesVencidas`). As situações "em andamento" e "atendida", e o atendido, só mudam pela conexão, que ainda não existe. A tela busca a frente em `GET /necessidades/frente`, que não estava na spec. Os cartões do que a instituição já recebeu entram numa segunda spec da HU #49, com as conexões.
- Conexão pronta (SPEC-010, #151): a `RodadaDaConexao` cria, a cada minuto, a proposta para a necessidade de maior pontuação (ADR-019), avisa a instituição por e-mail, manda o lembrete e expira a proposta vencida (ADR-026). A oferta fica `em-proposta` para o doador. Pesos e prazos são fixos no código (`conexoes/pontuacao.ts`), a proximidade usa o CEP, e a oferta vai inteira, sem divisão. A instituição vê, aceita e recusa a proposta em `/instituicao/propostas` (SPEC-011, #152); aceita, a oferta fica `conectada` ("Aceita por uma instituição" para o doador) e a retirada se confirma pelo código de 6 caracteres que a instituição mostra e o doador digita em "Confirmar retirada", com a oferta passando a `concluida` (SPEC-012, #160). O dia e o horário se combinam por mensagens anônimas (SPEC-013, #162), atualizadas a cada 10 segundos e com bloqueio de telefone, e-mail, CNPJ e links; a denúncia e a auditoria pelo admin ficam para a HU #59. A doação concluída entra no cartão "Impacto do Elos" (`/entrar` e os três painéis; SPEC-014, #164), com o mínimo de 5 instituições e 5 doadores por período e categoria e recálculo no máximo por hora, e no "Nosso impacto" do doador (SPEC-015, #165). Na homologação, com `RESEND_CHAVE`, esses e-mails saem de verdade. O e2e da conexão usa o mesmo banco do `pnpm dev`: com dados de desenvolvimento no banco, ele pode criar ou expirar propostas desses dados.

## Entrega e anonimato

- Entrega só simulada, num microsserviço `apps/entregas`, paga pela instituição (pagamento também simulado), com retirada combinada por mensagens anônimas e espera limitada pela validade (ADR-018). Integração real com Uber Direct ou 99Entrega e meio de pagamento real ficam fora do projeto até novo ADR.
- Relatórios de impacto com dados agregados por doador ou instituição continuam em aberto no ADR-008.
- O provedor simulado é a aplicação externa `apps/simulador-entregas`, com API, webhook assinado e painel do operador (ADR-022, que substitui essa parte do ADR-018). Ainda não implementado; telas do painel na seção 6 do protótipo (`docs/prototipo.md`).

## Segurança

- Trivy pronto (ADR-023, #13 e #29): no CI (`trivy fs` e `trivy config`), nas imagens antes do push e na análise semanal (`seguranca.yml`), que inclui as imagens de fora (nginx da borda, cloudflared, PostgreSQL). O Trivy não analisa o `docker-compose.yml` (formato sem suporte). As `elos-*:latest` só entram na análise semanal depois da primeira release; até lá, o job delas fica sem análise.

## Cadastro

- CNPJ ativo na BrasilAPI e aprovação do admin (ADR-021); a lista de naturezas jurídicas aceitas para instituições fica na spec do cadastro.
- Fila e decisão do admin para doadores (SPEC-003, #124) e instituições (SPEC-005, #134): só entra na fila quem confirmou o e-mail, e a decisão grava quem decidiu e quando na `Conta`. A regra de um cadastro por CNPJ, de doador ou de instituição, é conferida pela api, porque o índice único vale só dentro de cada tabela: dois envios simultâneos do mesmo CNPJ, um de cada tipo, ainda podem gravar os dois cadastros (SPEC-004). O responsável técnico da saúde é conferido pelo admin, sem base externa.
- Administradores (SPEC-009, #145): o primeiro admin continua saindo do `admin:criar`; os outros entram por convite em `/admin/administradores`, com link de 72 horas, e definem a senha em `/convite`. A desativação marca a conta como `desativada`, que não entra mais, e revoga a renovação; o acesso já emitido vale até vencer (até 15 minutos). O admin convidado não aceita termos de uso (`compartilhado/termos.ts`).

## Revisão do protótipo (#42)

- O Figma tem todos os ajustes da revisão do protótipo (#43 e #67).
