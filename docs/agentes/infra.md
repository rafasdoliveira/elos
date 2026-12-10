# Infraestrutura do servidor

Como preparar e operar o servidor do deploy (ADR-032, ADR-034). O desenho está em `docs/arquitetura/implantacao.md`.

## Acessos

Cada senha nasce num lugar e nenhuma fica no repositório. Os comandos "no servidor" rodam assim: entre no servidor (como root), `su - elos-runner` e `cd /opt/actions-runner/_work/elos/elos` (o checkout que o deploy atualiza).

| Acesso | Usuário | Senha |
| --- | --- | --- |
| Admin do Elos (homologação e produção) | o e-mail informado ao criar | escolhida ao criar o primeiro admin (ver "Deploy"); os seguintes entram por convite |
| Contas da demonstração (só homologação) | `admin@`, `padaria@`, `maos-que-alimentam@`... `@demonstracao.elos.test` | escolhida ao rodar o comando dos dados de demonstração (ver "Deploy"); rodar de novo troca |
| Painel do simulador (`elos-simulador-homolog.amorlin.dev`, `elos-simulador.amorlin.dev`) | `operador` | sorteada pelo Terraform; no servidor: `infra/terraform/saida.sh homologacao senha_do_operador_do_simulador` (ou `producao`, depois da primeira release com o painel) |
| Grafana (`elos-grafana.amorlin.dev`) | `admin` | o secret `OBSERVABILIDADE_GRAFANA_SENHA` do repositório |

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

## Limites de requisições

Três camadas, de fora para dentro (#243):

| Camada | Onde | Limite por IP |
| --- | --- | --- |
| Cloudflare | regra de rate limit na conta do dono do domínio, fora do repositório | `/api/` dos dois ambientes: acima de 150 requisições em 10 segundos, bloqueio por 10 segundos |
| nginx de borda | `infra/terraform/base/borda.conf.tftpl` | `/api/`: 10 por segundo, rajada de 40; o resto (site, painel do simulador, Grafana): 20 por segundo, rajada de 100. Passou, 429 |
| api | `ThrottlerModule` e `@Throttle` | 120 por minuto em toda rota; 10 a cada 15 minutos no login; 5 cadastros por hora |

O IP é o de quem usa: o nginx só aceita o `CF-Connecting-IP` vindo do cloudflared. O Bot Fight Mode da Cloudflare fica desligado: ele desafiaria o `curl` do deploy, que espera a versão nova em `/api/saude` pelo domínio público.

## Terraform

Quatro estados em `infra/terraform/`, aplicados pelo runner no servidor pelo `infra/terraform/aplicar.sh <estado>`, chamado pelo workflow `implantar.yml`. O estado de cada um fica em `/srv/elos/terraform/<estado>.tfstate`, nunca no repositório.

| Estado | O que sobe | Variáveis |
| --- | --- | --- |
| `base` | rede `elos-borda`, nginx de borda (`elos-borda-nginx`) e `cloudflared` | `cloudflare_tunnel_token` (secret `CLOUDFLARE_TUNNEL_TOKEN`), obrigatório: sem ele o apply para com erro |
| `observabilidade` | rede interna `elos-observabilidade`, Loki (`elos-loki`), Alloy (`elos-alloy`) e Grafana (`elos-grafana`, também na rede de borda), dos dois ambientes (ADR-014, #19); as redes `elos-monitoracao-<ambiente>` e a senha do usuário de monitoração do PostgreSQL de cada ambiente (#175) | `senha_do_grafana` (secret `OBSERVABILIDADE_GRAFANA_SENHA`, obrigatório, 12 caracteres ou mais); `chave_do_resend` (`OBSERVABILIDADE_RESEND_CHAVE`) e `email_dos_alertas` (`OBSERVABILIDADE_EMAIL_DOS_ALERTAS`), opcionais: sem eles os alertas ficam só na tela |
| `homologacao`, `producao` | módulo `modulos/ambiente`: PostgreSQL 17 com volume, api e web | `imagem_da_api`, `imagem_do_web` e `senha_do_postgres` (secrets `HOMOLOGACAO_POSTGRES_PASSWORD` e `PRODUCAO_POSTGRES_PASSWORD`); `chave_do_resend` (secrets `HOMOLOGACAO_RESEND_CHAVE` e `PRODUCAO_RESEND_CHAVE`; vazia, a api só registra o e-mail no log) e, só em homologação, `destinos_permitidos` (secret `HOMOLOGACAO_EMAIL_DESTINOS_PERMITIDOS`, separado por vírgula; vazio, nenhum e-mail sai) |

- Aplique o `base` antes dos ambientes: eles entram na rede de borda. O deploy só aplica o `base` quando `infra/terraform/base/` muda: a impressão digital (SHA-256) da pasta aplicada fica em `/srv/elos/terraform/base.aplicado`. Para forçar o apply do `base`, apague esse arquivo. Os ambientes não usam o token do túnel. O `observabilidade` segue a mesma regra, com a impressão digital de `infra/terraform/observabilidade/` e `infra/observabilidade/` em `/srv/elos/terraform/observabilidade.aplicado`: depois de trocar um dos secrets dele, apague esse arquivo e rode o deploy.
- **Rotas do túnel** (Cloudflare Zero Trust → Tunnels → `elos` → Public Hostnames): cada domínio da tabela acima aponta para `http://elos-borda-nginx:8080`. O nginx escolhe o ambiente pelo domínio; `/api` vai para a api sem o prefixo.
- **JWT:** o `JWT_SEGREDO` da api é gerado pelo Terraform (`random_password.jwt`) e fica só no estado, como as senhas do banco. Trocá-lo (`terraform apply -replace=random_password.jwt`) encerra a sessão de todo mundo no ambiente.
- **Banco:** um database e um usuário por serviço (`elos`, `entregas`, `simulador_entregas`), com senhas geradas pelo Terraform e guardadas só no estado. O script que os cria só roda com o volume vazio. O volume tem `prevent_destroy`.
- **IPs da rede de borda:** `.2` é do `cloudflared` e `.3` do nginx; os containers dos ambientes pegam IP só de `.128` para cima. O nginx só aceita o `CF-Connecting-IP` vindo do `.2`.
- Verificação local, sem tocar no servidor: `terraform -chdir=infra/terraform/<estado> init -backend=false` e `validate`; `terraform fmt -check -recursive infra/terraform`.
- O painel do simulador (`elos-simulador*`) entra no nginx quando o simulador existir.

## Observabilidade

Loki, Alloy, Prometheus e Grafana (ADR-014, #19; ADR-024, #40). A configuração fica em `infra/observabilidade/` e vale para o perfil `observabilidade` do `docker-compose.yml` (`pnpm observabilidade`, Grafana em `http://localhost:3001`, usuário `admin`, senha `GRAFANA_SENHA` do `.env` ou `elos-local`) e para o estado `observabilidade` do servidor (`https://elos-grafana.amorlin.dev`).

- **Coleta:** o Alloy lê pelo socket do Docker os logs dos containers com a label `elos.servico` e os envia ao Loki com as labels `ambiente`, `servico` e `container`. O nginx de borda atende os dois ambientes: o `ambiente` de cada linha vem do campo `ambiente` do log dele, escolhido pelo domínio. Container novo só entra no Loki com as labels `elos.ambiente` e `elos.servico`.
- **Métricas (ADR-024, #40):** a api de cada ambiente manda por OTLP/HTTP ao Alloy (`http://alloy:4318`), pela rede interna `elos-telemetria`, em que estão só as apis e o Alloy. O Alloy põe `ambiente` e `servico` em cada ponto, a partir dos atributos do recurso, e também coleta o servidor (`prometheus.exporter.unix`, com `/proc`, `/sys` e `/` montados só leitura) e os containers com a label `elos.servico` (`prometheus.exporter.cadvisor`, pelo socket do containerd). Tudo vai ao Prometheus por remote write. O PostgreSQL de cada ambiente é coletado pelo `prometheus.exporter.postgres` (`infra/observabilidade/postgres.alloy`, #175), com o usuário `monitoracao` (papel `pg_monitor`, sem `CONNECT` nos databases dos serviços), por uma rede só do banco e do Alloy, `elos-monitoracao-<ambiente>`. A senha é gerada pelo estado `observabilidade`, que cria as duas redes; o estado do ambiente lê a senha e a rede do `observabilidade.tfstate` (`terraform_remote_state`) e cria ou atualiza o usuário com o container de uma vez só `elos-<ambiente>-usuario-de-monitoracao` (`modulos/ambiente/monitoracao.sql`), também num banco que já existia. Por isso o `observabilidade` é aplicado antes dos ambientes, como o `implantar.yml` já faz; sem as saídas dele, o ambiente sobe sem a monitoração. Nenhuma senha passa pelo GitHub.
  - **Primeiro deploy da #175:** entrar na rede de monitoração recria o container do banco, uma vez em cada ambiente (o volume fica). Em homologação, no merge; em produção, no deploy da release, junto da troca da api. Como o `destroy_grace_seconds` entra no mesmo apply, essa primeira troca ainda remove o banco à força e o PostgreSQL se recupera pelo WAL; a partir dela, o banco tem 60 segundos para desligar.
  - **Entre o merge na `develop` e a release:** o estado `observabilidade` é um só para as duas branches. Um deploy de produção pela `main` (hotfix ou "Implantar" à mão) nesse intervalo aplicaria o `observabilidade` antigo, que tenta apagar as redes `elos-monitoracao-*` com o banco de homologação ligado, e o deploy para nesse passo. Faça a release logo depois do merge e não implante produção pela `main` antes dela.
- **Prometheus:** recebe só do Alloy, sem scrape e sem porta publicada; guarda 30 dias, até 10 GB (volume `elos-prometheus`). Só o Grafana lê, pela rede `elos-observabilidade`.
- **Loki:** logs por 30 dias, sem porta publicada; só o Alloy escreve e só o Grafana lê, pela rede `elos-observabilidade`, que não sai para a internet.
- **Grafana:** login só com usuário e senha, sem acesso anônimo nem cadastro. Painéis e alertas são código (`infra/observabilidade/grafana/`): mudança feita pela tela não fica. Para mudar um painel, edite pela tela, exporte o JSON (Share → Export) para `infra/observabilidade/grafana/paineis/` e faça o commit.
- **Painéis:** "Elos · ambiente" (requisições, 5xx e latência pelo log do nginx de borda; rotas mais lentas e erros da api), "Elos · busca por trace id" (todas as linhas de uma requisição, do nginx à api) e "Elos · métricas" (taxa, erros e latência p50/p95/p99 da api por rota, event loop e heap do Node, CPU, memória e disco do servidor, CPU, memória e inícios dos containers, e os contadores de negócio `prato_cheio_*`).
- **Alertas:** taxa de 5xx da api acima de 5% em 5 minutos (pelas métricas), p95 da api acima de 1 s por 10 minutos, container do Elos com mais de 2 inícios em 15 minutos, disco do servidor acima de 85% por 10 minutos, api de cada ambiente sem responder ao healthcheck e banco indisponível para a api; os do backup estão em "Backup". Os e-mails saem pelo SMTP do Resend (ADR-015), do remetente `nao-responda@amorlin.dev`: o Resend do dono tem verificado o `amorlin.dev`, e não o subdomínio `mail.` do ADR-015. A chave fica restrita a esse domínio, só com permissão de envio; sem a chave, os alertas aparecem só em Alerting, no Grafana.
- **Rota do túnel:** `elos-grafana.amorlin.dev` aponta para `http://elos-borda-nginx:8080`, como os outros domínios.

## Backup

Backup diário do banco de produção (ADR-017, #21), pelo container `elos-producao-backup` do estado `producao`. A imagem (`infra/backup/`) é a `postgres:17-alpine` com o restic, construída no servidor pelo Terraform; o container entra na rede interna de produção, onde o banco atende por `banco`, e numa rede própria com saída para o R2. Homologação não tem backup, e dado de produção nunca é restaurado lá.

- **Quando:** todo dia às 3h de Fortaleza; container novo ou parado por mais de um dia faz um backup na hora. Aos domingos, depois do backup, o teste de restauração.
- **O quê:** `pg_dump --format=custom` de cada database (`elos`, `entregas`, `simulador_entregas`) e os estados do Terraform (`/srv/elos/terraform/*.tfstate`), que guardam as senhas geradas. O container lê os estados por estar no grupo dono da pasta, que o `aplicar.sh` passa como `TF_VAR_grupo_do_estado`.
- **Onde:** repositório restic no Cloudflare R2, cifrado antes de sair, com retenção de 7 diários, 4 semanais e 6 mensais; os 3 últimos backups ficam também no volume `elos-producao-backups`.
- **Teste de restauração:** restaura o último backup num PostgreSQL descartável dentro do próprio container e confere se há tabelas e migrations aplicadas; o PostgreSQL e os arquivos são apagados no fim.
- **Alertas:** "Backup do banco de producao atrasado" (nenhum `backup.concluido` em 26 horas) e "Backup ou teste de restauracao com falha" (linha com `"nivel":"erro"`).
- **Secrets (produção):** `PRODUCAO_BACKUP_REPOSITORIO` (`s3:https://<conta>.r2.cloudflarestorage.com/<bucket>`), `PRODUCAO_BACKUP_CHAVE_ID` e `PRODUCAO_BACKUP_CHAVE_SECRETA` (chave do R2 só com leitura e escrita no bucket) e `PRODUCAO_BACKUP_SENHA_RESTIC`. A senha do restic fica também com o dono, fora do GitHub: sem ela, nenhum backup abre. Sem o repositório, o container não sobe, e o alerta de atraso continua disparando.
- **Metas:** perda máxima de 24 horas de dados (RPO) e volta em até 2 horas (RTO).

Comandos no servidor, como o usuário do runner:

```sh
docker logs --tail 20 elos-producao-backup                 # últimos resultados
docker exec elos-producao-backup backup.sh agora           # backup na hora
docker exec elos-producao-backup backup.sh testar          # teste de restauração na hora
docker exec elos-producao-backup restic snapshots          # backups no R2
```

### Restaurar o banco de produção

1. Pare a api, para nada escrever durante a restauração: `docker stop elos-producao-api`.
2. Traga o backup. O mais recente está no servidor: `docker exec elos-producao-backup ls /backups`. Um mais antigo vem do R2: `docker exec elos-producao-backup restic restore <id> --target /tmp/restaurado` (ids em `restic snapshots`).
3. Restaure o `elos.dump` por cima do banco, como `postgres`:

   ```sh
   docker exec elos-producao-backup pg_restore --clean --if-exists --no-owner \
     --role=elos --dbname=elos /backups/<pasta>/elos.dump
   ```

4. Suba a api (`docker start elos-producao-api`) e confira `https://elos.amorlin.dev/api/saude`.
5. Servidor perdido: rode o Ansible e o primeiro deploy (seções acima), copie os `*.tfstate` do backup para `/srv/elos/terraform/` antes do `apply`, para as senhas geradas continuarem as mesmas, e siga os passos 1 a 4.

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
- **Operador do painel do simulador** (SPEC-024, #227): o Terraform sorteia a senha do usuário `operador` de cada ambiente e passa ao simulador só o hash argon2id, calculado por um container de uma vez só com a imagem da api (`<ambiente>-hash-do-operador`, que fica parado). Para ler a senha, no servidor, como o usuário do runner:

  ```sh
  infra/terraform/saida.sh homologacao senha_do_operador_do_simulador
  ```

  O painel fica em `elos-simulador-homolog.amorlin.dev` e `elos-simulador.amorlin.dev`, com as rotas do túnel na conta Cloudflare apontando para `http://elos-borda-nginx:8080`, como os outros domínios; a borda só encaminha `/painel` e `/operador`. Para trocar a senha: `terraform apply -replace=module.ambiente.random_password.senha_do_operador` no estado do ambiente.
- **Dados de demonstração** (#213), só na homologação ou no `pnpm completo` (o script recusa `AMBIENTE=producao`), no servidor:

  ```sh
  read -rs SENHA_DA_DEMONSTRACAO && export SENHA_DA_DEMONSTRACAO
  docker exec -e SENHA_DA_DEMONSTRACAO elos-homologacao-api /nodejs/bin/node dist/demonstracao/demonstracao.js
  ```

  No `pnpm completo`: `docker compose exec -e SENHA_DA_DEMONSTRACAO=<senha> api node dist/demonstracao/demonstracao.js`. Apaga e recria as contas `@demonstracao.elos.test`, todas com essa senha: o admin (`admin@`), os doadores (`padaria@`, `supermercado@`, `restaurante@`, `drogaria@`; `mercadinho@` aguarda aprovação) e as instituições (`maos-que-alimentam@`, `casa-vida-nova@`, `sorriso-solidario@`, `projeto-semear@`; `lar-acolher@` aguarda aprovação). Grava, pelos serviços da api e com a pontuação de verdade: 11 doações concluídas nos últimos 80 dias, por retirada e por entrega (impacto); 2 propostas pendentes (`maos-que-alimentam` e `casa-vida-nova`); uma aceita aguardando a escolha da entrega (`projeto-semear`); uma retirada com código e conversa (`maos-que-alimentam` e `restaurante`); e 2 ofertas disponíveis, que a rodada propõe no minuto seguinte. Rodar de novo recomeça do zero; as propostas pendentes vencem no prazo normal.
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
  - na espera do `/api/saude`: no Grafana, painel "Elos · ambiente", ou `docker logs elos-<ambiente>-api` no servidor. A api roda o `prisma migrate deploy` antes de subir; se a migration falha, ela não sobe.
