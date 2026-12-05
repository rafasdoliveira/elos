# Estado atual

O que está em transição, pendente ou diferente do combinado, por assunto. Leia o item do assunto antes de começar uma tarefa nele (AGENTS.md, "Referências").

Regras deste arquivo:

- Curto: uma a três linhas por item, apontando para a spec, o ADR ou a issue em vez de repetir o conteúdo
- Só o que o código não mostra sozinho: mock no lugar de endpoint que ainda não existe, regra que difere da especificação, migração pela metade
- Item resolvido sai daqui no mesmo PR que o resolve

## Projeto

- Só o esqueleto do monorepo existe (#7, ADR-009): o módulo `saude` na api e no web, sem nenhum módulo de domínio nem model no `schema.prisma`. Os módulos nascem das HUs e specs.
- Sem autenticação: decidida no ADR-012 (perfis `admin`, `instituicao`, `empresa`; JWT em cookie httpOnly), implementada com a primeira HU de cadastro e login. Até lá, nenhuma rota expõe dado de doador ou instituição.
- Bibliotecas do web (ADR-013), logs com trace id (ADR-014), e-mail pelo Resend (ADR-015) e cobertura com SonarQube Cloud (ADR-016) decididos e ainda não instalados; issues #16 (web), #17 (cobertura e SonarQube), #18 (logs), #19 (Loki e Grafana) e #20 (e-mail).
- Proposto (ADR-024, falta o aceite do dono): métricas com OpenTelemetry nos serviços Node, coletadas pelo Alloy e guardadas no Prometheus. Nada instalado; as issues de instrumentação e do Prometheus entram depois do aceite. Os testes atuais ainda não seguem o padrão AAA.
- Backup do banco decidido (ADR-017: pg_dump diário com restic no Cloudflare R2) e ainda não implementado: #21, depois do #12.
- Sem deploy nem ambiente compartilhado: só desenvolvimento local (`pnpm dev` + `pnpm banco`) e o CI.

## Implantação

- Definida e ainda não implementada: servidor próprio com Docker, Terraform, nginx (proxy reverso, com certbot) e runner self-hosted (ADR-010), versão pelos commits com tag na `main` (ADR-011). Desenho em `docs/arquitetura/implantacao.md`; implementação nas issues #10 (Docker), #11 (versão), #12 (Terraform) e #13 (pipeline), nessa ordem.
- Proposto (ADR-025, falta o aceite do dono): k3s de um nó com Argo CD (GitOps), CloudNativePG, Traefik e cert-manager, e Sealed Secrets, no lugar do Terraform pelo socket do Docker, do nginx, do certbot e do runner self-hosted do ADR-010. O desenho em `docs/arquitetura/implantacao.md` já é o do k3s. Com o aceite, as issues #12, #13, #19 e #21 são reescritas, e as permissões de `kubectl` e `helm` entram nas três ferramentas de IA.
- Depende do dono: o servidor (Linux com Docker, portas 80 e 443 abertas), o domínio com os registros DNS de `<dominio>` e `homolog.<dominio>` apontando para ele, o runner instalado com o rótulo `prato-cheio` e os secrets `HOMOLOGACAO_*` e `PRODUCAO_*`.
- Também do dono: conta no Resend com o subdomínio `mail.<dominio>` verificado (SPF, DKIM, DMARC); organização no SonarQube Cloud ligada ao repositório e o secret `SONAR_TOKEN`; registro DNS de `grafana.<dominio>`; bucket no Cloudflare R2 com chave de acesso para o backup e a senha do restic guardada fora do GitHub (ADR-017).

## Medicamentos

- Só isentos de prescrição, para instituições de saúde com responsável técnico (ADR-020). A categoria segue bloqueada no código até a spec citar a norma sanitária, ser revista por um farmacêutico e ser aprovada; a spec define a validade mínima e as exclusões.

## Conexão entre ofertas e necessidades

- Critério decidido: pontuação com equidade e aceite da instituição no prazo (ADR-019). A fórmula, os pesos iniciais e os prazos ficam na spec da conexão; a geocodificação dos endereços, na spec do cadastro.

## Entrega e anonimato

- Entrega só simulada, num microsserviço `apps/entregas`, paga pela instituição (pagamento também simulado), com retirada combinada por mensagens anônimas e espera limitada pela validade (ADR-018). Integração real com Uber Direct ou 99Entrega e meio de pagamento real ficam fora do projeto até novo ADR.
- Relatórios de impacto com dados agregados por doador ou instituição continuam em aberto no ADR-008.
- O provedor simulado é a aplicação externa `apps/simulador-entregas`, com API, webhook assinado e painel do operador (ADR-022, que substitui essa parte do ADR-018). Ainda não implementado; telas do painel na seção 6 do protótipo (`docs/prototipo.md`).

## Segurança

- Trivy no CI (dependências, segredos, Dockerfiles e Terraform), antes do push de cada imagem e numa análise semanal (ADR-023). Nenhum job existe ainda; entra com as issues de CI e de publicação (#13).

## Cadastro

- CNPJ ativo na BrasilAPI e aprovação do admin (ADR-021); a lista de naturezas jurídicas aceitas para instituições fica na spec do cadastro.
