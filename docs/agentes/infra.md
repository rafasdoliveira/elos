# Infraestrutura do servidor

Como preparar e operar o servidor do deploy (ADR-032, ADR-034). O desenho está em `docs/arquitetura/implantacao.md`.

## Servidor

- Linux Debian 13 com acesso à internet, numa máquina só do projeto (na nuvem privada de um integrante, ADR-034). Funciona também como container LXC sem privilégios, com `nesting` e `keyctl` ligados.
- Nenhuma porta aberta para a internet: a entrada é pelo Cloudflare Tunnel, que abre a conexão de saída. O SSH só precisa ser acessível de onde o playbook roda.
- O isolamento da rede interna fica no hipervisor ou no roteador, fora do repositório: nada da nuvem privada além do domínio público é versionado (ADR-034).
- Recomendado para os dois ambientes e a observabilidade: 4 vCPUs, 6 GB de RAM e 40 GB de disco.

## Domínios

Com hífen, porque o certificado gratuito da Cloudflare só cobre um nível abaixo de `amorlin.dev` (ADR-034). Os registros DNS e as rotas do túnel ficam na conta Cloudflare do dono do domínio.

| Domínio | Destino |
| --- | --- |
| `elos.amorlin.dev` | produção |
| `elos-homolog.amorlin.dev` | homologação |
| `elos-simulador.amorlin.dev` | painel do simulador de produção |
| `elos-simulador-homolog.amorlin.dev` | painel do simulador de homologação |
| `elos-grafana.amorlin.dev` | Grafana |

## Preparar o servidor com o Ansible

O playbook `infra/ansible/servidor.yml` instala o Docker em versão fixa, o runner self-hosted só deste repositório (rótulo `elos`, usuário `elos-runner` sem senha, no grupo `docker`), as pastas de `/srv/elos/`, o SSH só por chave e as atualizações automáticas de segurança. É idempotente.

1. Copie `infra/ansible/inventario.exemplo.yml` para `infra/ansible/inventario.yml` (fora do Git) e ponha o endereço do servidor.
2. Peça ao dono do repositório o token de registro do runner (Settings → Actions → Runners → New self-hosted runner). Ele vale uma hora.
3. Rode de dentro de `infra/ansible/`, com o `ansible-core` 2.22 (Python 3.13):

   ```sh
   ansible-playbook servidor.yml -e runner_token=<token>
   ```

   Sem Python 3.13 na máquina (no Windows, por exemplo), rode num container: `docker run --rm -it -v "$PWD:/ansible" -v "$HOME/.ssh:/root/.ssh:ro" -w /ansible python:3.13-slim sh -c "pip install ansible-core==2.22.1 && ansible-playbook servidor.yml -e runner_token=<token>"`. No Windows, a pasta montada é vista como gravável por todos e o Ansible ignora o `ansible.cfg`: passe `-i inventario.yml`.

4. Confira em Settings → Actions → Runners: o runner `elos` aparece como Idle.

Nas execuções seguintes o token não é mais pedido. Para trocar a versão do Docker ou do runner, mude as variáveis no topo do playbook (a do runner com o SHA-256 da página de releases do `actions/runner`).

O runner no grupo `docker` equivale a root no servidor (ADR-010): por isso a máquina é só do projeto e o repositório é privado.

## Terraform

Três estados em `infra/terraform/`, aplicados pelo runner no servidor pelo `infra/terraform/aplicar.sh <estado>`, chamado pelo workflow `implantar.yml`. O estado de cada um fica em `/srv/elos/terraform/<estado>.tfstate`, nunca no repositório.

| Estado | O que sobe | Variáveis |
| --- | --- | --- |
| `base` | rede `elos-borda`, nginx de borda (`elos-borda-nginx`) e `cloudflared` | `cloudflare_tunnel_token` (secret `CLOUDFLARE_TUNNEL_TOKEN`), obrigatório: sem ele o apply para com erro |
| `homologacao`, `producao` | módulo `modulos/ambiente`: PostgreSQL 17 com volume, api e web | `imagem_da_api`, `imagem_do_web` e `senha_do_postgres` (secrets `HOMOLOGACAO_POSTGRES_PASSWORD` e `PRODUCAO_POSTGRES_PASSWORD`) |

- Aplique o `base` antes dos ambientes: eles entram na rede de borda. O deploy só aplica o `base` quando `infra/terraform/base/` muda: a impressão digital (SHA-256) da pasta aplicada fica em `/srv/elos/terraform/base.aplicado`. Para forçar o apply do `base`, apague esse arquivo. Os ambientes não usam o token do túnel.
- **Rotas do túnel** (Cloudflare Zero Trust → Tunnels → `elos` → Public Hostnames): cada domínio da tabela acima aponta para `http://elos-borda-nginx:8080`. O nginx escolhe o ambiente pelo domínio; `/api` vai para a api sem o prefixo.
- **JWT:** o `JWT_SEGREDO` da api é gerado pelo Terraform (`random_password.jwt`) e fica só no estado, como as senhas do banco. Trocá-lo (`terraform apply -replace=random_password.jwt`) encerra a sessão de todo mundo no ambiente.
- **Banco:** um database e um usuário por serviço (`elos`, `entregas`, `simulador_entregas`), com senhas geradas pelo Terraform e guardadas só no estado. O script que os cria só roda com o volume vazio. O volume tem `prevent_destroy`.
- **IPs da rede de borda:** `.2` é do `cloudflared` e `.3` do nginx; os containers dos ambientes pegam IP só de `.128` para cima. O nginx só aceita o `CF-Connecting-IP` vindo do `.2`.
- Verificação local, sem tocar no servidor: `terraform -chdir=infra/terraform/<estado> init -backend=false` e `validate`; `terraform fmt -check -recursive infra/terraform`.
- O painel do simulador (`elos-simulador*`) e o Grafana (`elos-grafana`) entram no nginx quando esses containers existirem (#19 e o simulador).

## Deploy

| Workflow | Quando | O que faz |
| --- | --- | --- |
| `publicar.yml` | CI verde de um push na `develop` (`workflow_run`) | `imagens.yml` com as tags `sha-<7 caracteres>` e `develop`; `implantar.yml` em homologação |
| `release.yml` | push na `main` com versão nova no `package.json` | tag e Release `vX.Y.Z`; `imagens.yml` com `X.Y.Z` e `latest`; `implantar.yml` em produção |
| `imagens.yml` | chamado pelos dois acima | build da api (com `VERSAO` = tag) e do web, Trivy (relatório no resumo do job e artefato de 30 dias; falha com HIGH ou CRITICAL corrigível ou segredo) e push em `ghcr.io/<dono>/elos-api` e `elos-web` |
| `seguranca.yml` | toda segunda-feira, 6h em Fortaleza, ou à mão | Trivy nas imagens `elos-*` de `develop` e `latest` e nas de fora (nginx, cloudflared, PostgreSQL); falha nova abre a issue `fix: vulnerabilidades na imagem <imagem>` com a label `seguranca`, ou comenta na que já estiver aberta |
| `implantar.yml` | chamado pelos dois acima, ou à mão para o rollback | no runner (`[self-hosted, elos]`): baixa as imagens do GHCR com o `GITHUB_TOKEN`, aplica o `base` se mudou, aplica o ambiente e espera a tag em `https://<domínio>/api/saude` |

- Um deploy por ambiente de cada vez (`concurrency`); o segundo espera. O `-lock-timeout` do Terraform cobre o `base`, que é dos dois.
- O deploy recria só os containers cuja imagem mudou (api e web); o banco e o volume ficam.
- A imagem da api é distroless (#101): não tem shell, então `docker exec ... sh` não funciona. Investigue pelo `docker logs`; as migrations rodam pelo `apps/api/iniciar.mjs` antes de a api subir, e a saída delas aparece no começo do log.
- **Primeiro admin** (SPEC-002, CA-25), uma vez por ambiente, no servidor:

  ```sh
  read -r ADMIN_EMAIL && read -rs ADMIN_SENHA && export ADMIN_EMAIL ADMIN_SENHA
  docker exec -e ADMIN_EMAIL -e ADMIN_SENHA elos-<homologacao|producao>-api /nodejs/bin/node dist/criar-admin.js
  ```

  Com um admin já existente, o comando termina com erro e não cria nada; os próximos entram por convite (HU #62).
- **Rollback:** Actions → Implantar → Run workflow, com o ambiente e a tag anterior (`sha-*` ou `X.Y.Z`, nunca `latest`). As tags publicadas ficam na página do pacote, no GHCR.
- **À mão no servidor**, como o usuário do runner, a partir de um checkout do repositório:

  ```sh
  export TF_VAR_imagem_da_api=ghcr.io/<dono>/elos-api:<tag> TF_VAR_imagem_do_web=ghcr.io/<dono>/elos-web:<tag>
  read -rs TF_VAR_senha_do_postgres && export TF_VAR_senha_do_postgres
  infra/terraform/aplicar.sh homologacao
  ```

- **Quando o deploy falha:**
  - no Trivy: veja o relatório no resumo do job e corrija a imagem (AGENTS.md, "8. Implantação");
  - no `terraform apply`: o log do passo mostra o recurso; o estado fica em `/srv/elos/terraform/`;
  - na espera do `/api/saude`: `docker logs elos-<ambiente>-api` no servidor. A api roda o `prisma migrate deploy` antes de subir; se a migration falha, ela não sobe.
