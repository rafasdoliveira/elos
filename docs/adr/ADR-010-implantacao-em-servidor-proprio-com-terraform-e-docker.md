# ADR-010 · Implantar em servidor próprio com Docker, Terraform e runner self-hosted

- **Situação:** aceita; Terraform pelo socket do Docker, nginx, certbot, runner self-hosted e deploy por `terraform apply` substituídos pelo ADR-025; volta proposta no ADR-032
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #9, ADR-009, ADR-011

## Contexto

O Prato Cheio tem três containers (web, api e PostgreSQL, ADR-009) e precisa de homologação e produção acessíveis por domínio público com HTTPS. O dono escolheu um servidor próprio Linux com Docker em vez de nuvem, e quer a infraestrutura descrita em código (Terraform). O repositório é privado no plano gratuito do GitHub: não há GitHub Environments (aprovação manual e secrets por ambiente) nem proteção de branch. Um workflow que cria uma tag com o `GITHUB_TOKEN` não dispara outro workflow.

## Decisão

**Imagens**

- Duas imagens Docker multi-stage, publicadas no GitHub Container Registry: `ghcr.io/rafasdoliveira/prato-cheio-api` (Node 24 slim, usuário sem root, roda `prisma migrate deploy` antes de subir) e `ghcr.io/rafasdoliveira/prato-cheio-web` (build do Vite servido por nginx).
- O web chama a api pelo mesmo domínio, em `/api`: a mesma imagem do web serve os dois ambientes, sem endereço gravado no build.
- Tags: `sha-<7 caracteres>` em todo build; `develop` no build da `develop`; `X.Y.Z` e `latest` no build da versão. Ambiente é publicado sempre por `sha-*` ou `X.Y.Z`, nunca por `latest`.

**Servidor e Terraform**

- O Terraform usa o provider Docker (`kreuzwerker/docker`) pelo socket local do servidor: o runner roda lá, não há SSH vindo de fora.
- Três estados separados em `infra/terraform/`: `base` (rede de borda, proxy reverso nginx e certbot para os certificados Let's Encrypt, compartilhados) e `homologacao` e `producao`, que usam o mesmo módulo `ambiente` (rede interna, volume e container do PostgreSQL, containers da api e do web, e o arquivo de configuração do nginx com as rotas do ambiente).
- Cada ambiente tem o seu PostgreSQL, volume e rede; o banco não é exposto fora da rede interna do ambiente.
- Endereços: `homolog.<dominio>` e `<dominio>` (o domínio é variável). O nginx de borda termina o HTTPS, redireciona HTTP para HTTPS, manda `/api` para a api (sem o prefixo) e o resto para o web, pelo nome do container na rede de borda. O Terraform gera um `server` por ambiente a partir de um template e recarrega o nginx (`nginx -s reload`) quando ele muda.
- Certificados: o certbot obtém e renova os certificados pelo desafio HTTP (`/.well-known/acme-challenge/` servido pelo nginx); a renovação roda periodicamente e recarrega o nginx.
- O estado do Terraform fica no servidor, fora do repositório (`/srv/prato-cheio/terraform/<estado>.tfstate`), com backup junto com o dos volumes.

**Pipeline**

- Os jobs de CI continuam nos runners do GitHub. Só os jobs de deploy rodam no runner self-hosted (rótulo `prato-cheio`), que é instalado no servidor e atende só este repositório.
- Merge na `develop`: CI, build e push das imagens e `terraform apply` em homologação com a tag `sha-*`.
- Merge do PR de release na `main`: o mesmo workflow cria a tag `vX.Y.Z` e o GitHub Release (ADR-011), faz o build das imagens da versão e o `terraform apply` em produção. Como não há aprovação por GitHub Environments, o portão de produção é o merge do PR de release, que só o dono faz.
- Senhas do banco e demais segredos de cada ambiente são secrets do repositório com prefixo (`HOMOLOGACAO_*`, `PRODUCAO_*`), passados ao Terraform como `TF_VAR_*`; nunca ficam em arquivo `.tfvars` versionado.
- Voltar uma versão é rodar o workflow de deploy à mão (`workflow_dispatch`) com a tag anterior.

## Alternativas consideradas

- **Docker Compose no servidor, sem Terraform:** mais simples, mas o dono quer infraestrutura como código com plano e estado; o Compose fica só para o desenvolvimento local.
- **SSH a partir dos runners do GitHub:** dispensa instalar o runner, mas exige a porta SSH aberta para a internet e a chave privada guardada no GitHub.
- **Traefik no lugar do nginx:** descobre os containers por label e emite os certificados sozinho, mas é mais uma ferramenta para a equipe aprender; o nginx já serve o web e é conhecido por todos.
- **Kubernetes (k3s):** dá rollout e rollback prontos, mas é muita peça para três containers num servidor só.
- **Endereço da api gravado no build do web:** uma imagem do web por ambiente; com `/api` no mesmo domínio, a imagem é uma só e não há CORS em produção.

## Consequências

- **Ganhamos:** custo fixo só do servidor; a mesma imagem passa por homologação e produção; infraestrutura revisada em PR com `terraform plan`; nenhuma porta além de 80 e 443 aberta.
- **Pagamos:** um servidor só é ponto único de falha, e backup do banco e do estado é responsabilidade nossa; o runner self-hosted tem acesso ao Docker do servidor (equivale a root), por isso só atende este repositório privado; sem GitHub Environments, não há aprovação no próprio pipeline.
- **Rever quando:** o repositório ficar público (runner self-hosted em repositório público executa código de forks) ou passar para um plano com Environments; o tráfego pedir mais de um servidor.
- **Regra no código:** `apps/*/Dockerfile`, `infra/terraform/`, `.github/workflows/publicar.yml` e `release.yml`, `docs/arquitetura/implantacao.md` e "Implantação" no `AGENTS.md` (nas issues de implementação).
