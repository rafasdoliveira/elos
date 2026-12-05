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
- Métricas com OpenTelemetry nos serviços Node, coletadas pelo Alloy e guardadas no Prometheus (ADR-024), decididas e ainda não instaladas: issues #39 (instrumentar a api) e #40 (Prometheus e painéis, depois da #19).
- Backup do banco decidido (ADR-017: pg_dump diário com restic no Cloudflare R2) e ainda não implementado: #21, depois do #12.
- Sem deploy nem ambiente compartilhado: só desenvolvimento local (`pnpm dev` + `pnpm banco`) e o CI.

## Implantação

- Definida e ainda não implementada: k3s de um nó no servidor próprio, com deploy por GitOps no Argo CD, PostgreSQL pelo CloudNativePG, Traefik e cert-manager na borda e segredos como `SealedSecret` (ADR-025, que substitui a parte de Terraform, nginx, certbot e runner do ADR-010); versão pelos commits com tag na `main` (ADR-011). Desenho em `docs/arquitetura/implantacao.md`; implementação nas issues #10 (imagens), #11 (versão), #41 (permissões de `kubectl` e `helm`), #12 (k3s, bootstrap e chart) e #13 (publicação e Argo CD), nessa ordem; depois #19 (logs), #40 (métricas) e #21 (backup).
- Depende do dono: o servidor (Linux, pelo menos 4 vCPUs e 8 GB de memória, só as portas 80 e 443 abertas); o domínio com os registros DNS de `<dominio>`, `homolog.<dominio>`, `simulador.<dominio>`, `simulador.homolog.<dominio>`, `grafana.<dominio>` e `argocd.<dominio>`; a instalação do k3s e o bootstrap (`infra/terraform/cluster`) feitos no servidor; e a chave privada do Sealed Secrets guardada fora do servidor e do GitHub.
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

## Revisão do protótipo (#42)

- ADR-026 (avisos de proposta), ADR-027 (nova cotação mais cara), ADR-028 (impacto) e ADR-029 (PWA sem conexão) estão como **proposta**: dependem do aceite do dono antes de virar spec.
- O Figma tem os ajustes da revisão (#43), menos D8, D9, D14 e o da tela 5.9, que esperam o aceite dos ADR-026 a 029. Para esses quatro, vale a lista "Ajustes da revisão do protótipo" de `docs/prototipo.md`, e não a tela.
