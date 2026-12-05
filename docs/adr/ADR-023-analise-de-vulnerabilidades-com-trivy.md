# ADR-023 · Analisar vulnerabilidades e configurações com o Trivy no pipeline

- **Situação:** proposta
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #27, ADR-010, ADR-016, ADR-022

## Contexto

O SonarQube Cloud (ADR-016) analisa o código-fonte, mas não cobre as dependências de terceiros, as imagens Docker publicadas no GHCR nem a infraestrutura como código (Dockerfiles, `docker-compose.yml` e Terraform do ADR-010). Uma vulnerabilidade conhecida numa biblioteca do `pnpm-lock.yaml`, na imagem base do Node ou uma configuração insegura no Terraform passaria pelo CI sem aviso. O projeto também guarda segredos só em variáveis de ambiente, e um segredo commitado por engano só é pego pelo hook `pre-commit`, que pode não estar instalado num clone. O dono decidiu usar o Trivy na segurança.

## Decisão

**O que o Trivy analisa e quando**

| Quando                                           | Comando                            | Alvo                                                                      |
| ------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------- |
| Todo PR e push na `develop` e na `main` (`ci.yml`) | `trivy fs`                         | Dependências (`pnpm-lock.yaml`) e segredos no repositório                 |
| Todo PR e push na `develop` e na `main` (`ci.yml`) | `trivy config`                     | Dockerfiles, `docker-compose.yml` e `infra/terraform`                     |
| Build das imagens (`publicar.yml` e `release.yml`) | `trivy image`                      | Cada imagem (`web`, `api`, `entregas`, `simulador-entregas`), antes do push |
| Toda segunda-feira (`seguranca.yml`, agendado)     | `trivy image`                      | As imagens em uso em homologação e produção, para pegar falhas novas      |

**Quando falha**

- Falha o job a vulnerabilidade de severidade **CRITICAL** ou **HIGH** que já tenha correção (`--ignore-unfixed`), o segredo encontrado e a configuração de severidade HIGH ou CRITICAL.
- No build, imagem reprovada não é publicada nem implantada.
- Severidades MEDIUM e LOW aparecem no resumo do job, sem falhar.
- Na análise agendada, a falha abre uma issue `fix` com a label `seguranca`, com o pacote, a versão corrigida e as imagens afetadas.

**Exceções**

- Ficam em `.trivyignore` na raiz, uma por linha, com o identificador, o motivo e a data de revisão no comentário da mesma linha (ex.: `CVE-2026-0001 # sem caminho de exploração na api; rever em 2027-03-01`). Exceção sem motivo ou com a data vencida é retirada.
- Nunca se desliga o job nem se abaixa a severidade para fazer um PR passar (AGENTS.md, "Verificação").

**Como roda**

- Pela action oficial `aquasecurity/trivy-action`, fixada pelo SHA do commit, não pela tag, porque uma tag pode ser movida para código malicioso. A versão do Trivy e da action sobe pelo Dependabot.
- O banco de vulnerabilidades fica em cache no Actions, para não baixar a cada execução.
- O relatório sai em tabela no resumo do job e em JSON como artefato (30 dias). O code scanning do GitHub fica de fora: em repositório privado ele exige o GitHub Advanced Security, que é pago.

**Divisão com o SonarQube Cloud (ADR-016)**

O Sonar analisa o código que escrevemos (bugs, code smells, problemas de segurança no código, cobertura). O Trivy analisa o que vem de fora (dependências, imagens base), a infraestrutura como código e os segredos. Um não substitui o outro.

## Alternativas consideradas

- **Só `pnpm audit` e Dependabot:** pegam dependências do Node, mas não as imagens Docker, o Terraform nem segredos, e o `pnpm audit` não tem lista de exceções com motivo.
- **Snyk:** cobre dependências, imagens e IaC, mas o plano gratuito limita o número de testes por mês e exige conta externa com acesso ao repositório.
- **Grype e Syft:** bons para imagens e SBOM, mas não analisam configuração de Terraform nem segredos; seriam duas ferramentas no lugar de uma.
- **Docker Scout:** analisa imagens, mas não IaC, e o plano gratuito limita os repositórios analisados.
- **Code scanning do GitHub (CodeQL e SARIF):** integra os alertas no PR, mas é pago em repositório privado.

## Consequências

- **Ganhamos:** dependências, imagens, Terraform e segredos conferidos em todo PR e antes de cada deploy; vulnerabilidade nova numa imagem em uso aparece em até uma semana, como issue.
- **Pagamos:**
  - mais um job no caminho do PR (cerca de 1 a 2 minutos, com o banco em cache);
  - PRs bloqueados por falha em dependência que não mudou, até atualizar ou registrar a exceção;
  - a lista `.trivyignore` para manter e revisar.
- **Rever quando:** o repositório ficar público (code scanning gratuito com SARIF), ou o tempo do job passar de 5 minutos.
- **Regra no código:** jobs do Trivy em `ci.yml`, `publicar.yml` e `release.yml`, `seguranca.yml`, `.trivyignore`, label `seguranca` em `.github/labels.json`, pipeline em `docs/arquitetura/implantacao.md`, seção "Stack" do `AGENTS.md`.
