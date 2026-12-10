# Implantação · Máquina local com Docker Compose e servidor com Docker e Terraform

- **Nível:** diagrama complementar de implantação (C4 deployment)
- **Escopo:** o sistema inteiro, na máquina local e nos dois ambientes do servidor
- **Atualizado em:** 2026-12-07
- **Relacionados:** ADR-010, ADR-011, ADR-014, ADR-016, ADR-017, ADR-022, ADR-023, ADR-024, ADR-032, ADR-034, [C2 · Containers](c2-containers.md), [visão geral](visao-geral.png)

## Propósito

Onde cada container do [C2](c2-containers.md) roda, como chega lá e como uma mudança vai do commit à produção. As imagens da api e do web, o perfil `completo` (#10), o playbook do Ansible e o Terraform da borda e dos ambientes (#12) e o deploy pelo runner (#13) já existem; o Trivy no CI, nas imagens e na análise semanal (#29) e os logs no Loki e no Grafana (#19) e as métricas no Prometheus (#40) também; o backup ainda é planejado. Sem Kubernetes (ADR-032): primeiro o sistema roda inteiro na máquina de cada pessoa, com Docker Compose; depois vai para um servidor Linux com Docker na nuvem privada de um integrante da equipe, preparado pelo Ansible, implantado pelo Terraform como no ADR-010 e publicado pelo Cloudflare Tunnel, sem porta aberta (ADR-034).

## Fase 1 · Máquina local

| Comando                                     | O que sobe                                                                     |
| ------------------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm banco`                                | Só o PostgreSQL, para o `pnpm dev` e os testes e2e                             |
| `pnpm completo` (perfil `completo`)         | Web, api, entregas, simulador e PostgreSQL pelas imagens, com uma borda nginx em `http://localhost:8080` (e o painel do simulador em `http://localhost:8081`) no papel do nginx do servidor |
| `pnpm observabilidade` (perfil `observabilidade`) | Alloy, Loki, Prometheus e Grafana (em `http://localhost:3001`), com a configuração do servidor |

As imagens são as mesmas do servidor, construídas na máquina ou baixadas do GHCR.

## Fase 2 · Servidor

```mermaid
C4Deployment
  title Implantação do Elos no servidor

  Deployment_Node(github, "GitHub", "SaaS") {
    Container(actions, "GitHub Actions", "runners do GitHub", "CI: formatação, lint, tipos, testes, e2e, build, Trivy; build e push das imagens")
    ContainerDb(ghcr, "GitHub Container Registry", "ghcr.io", "Imagens web, api, entregas e simulador-entregas")
  }

  Deployment_Node(cloudflare, "Cloudflare", "SaaS") {
    Container(borda, "Borda da Cloudflare", "DNS, HTTPS e túnel", "elos.amorlin.dev e os outros endereços; termina o HTTPS")
  }

  Deployment_Node(servidor, "Servidor na nuvem privada", "Linux com Docker, preparado pelo Ansible") {
    Container(cloudflared, "cloudflared", "Cloudflare Tunnel", "Conexão de saída com a Cloudflare; nenhuma porta aberta")
    Container(runner, "Runner self-hosted", "GitHub Actions runner", "Roda só os jobs de deploy: terraform apply")
    Container(nginx, "nginx de borda", "nginx", "Rotas por domínio e caminho; gera o trace id; IP real pelo CF-Connecting-IP")

    Deployment_Node(obs, "observabilidade", "rede Docker, estado observabilidade") {
      Container(alloy, "Alloy", "coletor OpenTelemetry", "Lê os logs pelo socket do Docker; recebe OTLP; coleta servidor, containers e PostgreSQL")
      ContainerDb(loki, "Loki", "Grafana Loki", "Logs por 30 dias")
      ContainerDb(prometheus, "Prometheus (ADR-024)", "Prometheus", "Métricas por 30 dias, por remote write")
      Container(grafana, "Grafana", "Grafana", "Painéis, busca por trace id e alertas")
    }

    Deployment_Node(homolog, "homologacao", "rede Docker, estado homologacao") {
      Container(webH, "Web", "container, nginx", "Build do Vite")
      Container(apiH, "API", "container, Node 24", "Migrations antes de subir")
      Container(entregasH, "Entregas", "container, Node 24", "Chama o simulador")
      Container(simuladorH, "Simulador de entregas", "container, Node 24", "Plataforma simulada e painel")
      ContainerDb(bancoH, "PostgreSQL", "container, PostgreSQL 17", "Três databases, sem backup")
    }

    Deployment_Node(producao, "producao", "rede Docker, estado producao") {
      Container(webP, "Web", "container, nginx", "Build do Vite")
      Container(apiP, "API", "container, Node 24", "Migrations antes de subir")
      Container(entregasP, "Entregas", "container, Node 24", "Chama o simulador")
      Container(simuladorP, "Simulador de entregas", "container, Node 24", "Plataforma simulada e painel")
      ContainerDb(bancoP, "PostgreSQL", "container, PostgreSQL 17", "Três databases")
      Container(backup, "Backup", "pg_dump e restic", "Dump diário cifrado")
    }
  }

  Deployment_Node(externos, "Serviços externos", "SaaS") {
    Container(sonar, "SonarQube Cloud", "SaaS", "Quality gate dos PRs")
    Container(resend, "Resend", "SaaS", "E-mails da api e alertas do Grafana")
    ContainerDb(objetos, "Armazenamento de objetos", "Cloudflare R2", "Repositório restic")
  }

  Rel(actions, ghcr, "Publica as imagens", "HTTPS")
  Rel(runner, ghcr, "Baixa as imagens", "HTTPS")
  Rel(runner, apiP, "terraform apply", "socket do Docker")
  Rel(borda, cloudflared, "Entrega as requisições", "túnel")
  Rel(cloudflared, nginx, "Encaminha", "HTTP")
  Rel(nginx, webP, "Encaminha", "HTTP")
  Rel(nginx, apiP, "Encaminha /api", "HTTP")
  Rel(nginx, simuladorP, "Encaminha o painel (planejado)", "HTTP")
  Rel(nginx, grafana, "Encaminha", "HTTP")
  Rel(apiP, bancoP, "Lê e grava", "SQL")
  Rel(apiP, entregasP, "Pede entregas", "HTTP interno")
  Rel(entregasP, simuladorP, "Cota e pede", "HTTP interno")
  Rel(entregasP, simuladorP, "Sem evento há 5 min, consulta a situação", "HTTP interno")
  Rel(simuladorP, entregasP, "Avisa a mudança de situação", "webhook HMAC, HTTP interno")
  Rel(apiP, alloy, "Envia métricas", "OTLP/HTTP")
  Rel(alloy, loki, "Envia logs", "HTTP")
  Rel(alloy, prometheus, "Envia métricas", "remote write")
  Rel(alloy, bancoH, "Coleta estatísticas", "SQL, usuário monitoracao")
  Rel(alloy, bancoP, "Coleta estatísticas", "SQL, usuário monitoracao")
  Rel(grafana, prometheus, "Consulta", "PromQL")
  Rel(grafana, loki, "Consulta", "LogQL")
  Rel(backup, objetos, "Envia cópia cifrada", "HTTPS")
  Rel(actions, sonar, "Envia análise e cobertura", "HTTPS")
  Rel(apiP, resend, "Envia e-mails", "HTTPS")
```

Homologação tem as mesmas relações de produção; só produção tem backup.

## Pipeline

```mermaid
flowchart LR
  pr["PR para a develop"] --> ci["CI<br/>formatação, lint, tipos,<br/>testes, e2e, build<br/>Trivy fs e config"]
  ci -->|merge do dono| dev["push na develop"]
  dev --> ciDev["CI do push"]
  ciDev -->|verde| imgH["build, Trivy image e push<br/>imagens sha-* e develop"]
  imgH --> homolog["runner self-hosted<br/>terraform apply em homologacao<br/>espera /api/saude"]

  dev -->|agente: bump da versão| rel["PR chore(release): vX.Y.Z<br/>develop → main"]
  rel -->|merge do dono| main["push na main"]
  main --> tag["tag vX.Y.Z<br/>e GitHub Release"]
  tag --> imgP["build, Trivy image e push<br/>imagens X.Y.Z e latest"]
  imgP --> prod["runner self-hosted<br/>terraform apply em producao<br/>espera /api/saude"]
  semanal["toda segunda-feira"] --> scan["Trivy nas imagens em uso<br/>issue se houver falha nova"]
```

| Evento                          | Workflow ou ferramenta | Onde roda          | Resultado                                                                    |
| ------------------------------- | ---------------------- | ------------------ | ---------------------------------------------------------------------------- |
| PR para `develop` ou `main`     | `ci.yml`               | runners do GitHub  | Verificação, com o Trivy nas dependências, nos segredos, nos Dockerfiles e no Terraform; nada é publicado |
| CI verde de um push na `develop` | `publicar.yml`        | GitHub e runner self-hosted | Imagens `sha-*` e `develop`; `terraform apply` em homologação; espera a versão nova em `elos-homolog.amorlin.dev/api/saude` |
| Push na `main` (release)        | `release.yml`          | GitHub e runner self-hosted | Tag e Release `vX.Y.Z`; imagens `X.Y.Z`; `terraform apply` em produção; espera a versão nova |
| Rollback                        | `workflow_dispatch`    | runner self-hosted | `terraform apply` com a tag anterior (ADR-010)                               |
| Preparar ou mudar o servidor    | playbook do Ansible    | máquina de quem cuida do servidor, por SSH | Docker, runner, usuários, SSH só por chave e atualizações automáticas |
| Toda segunda-feira (`schedule`) | `seguranca.yml`        | runners do GitHub  | Trivy nas imagens em uso; issue `fix` se houver falha nova (ADR-023)         |

## Elementos

| Elemento                  | Tipo            | Tecnologia                         | Responsabilidade                                                       | Onde mora                                   |
| ------------------------- | --------------- | ---------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------- |
| Docker Compose            | Ambiente local  | Docker Compose                     | O sistema inteiro na máquina de cada pessoa                            | `docker-compose.yml`                        |
| GitHub Actions            | Serviço externo | runners do GitHub                  | CI, build das imagens e chamada do deploy                              | `.github/workflows/`                        |
| GitHub Container Registry | Serviço externo | ghcr.io                            | Guarda as imagens versionadas                                          | —                                           |
| Ansible                   | Configuração    | playbook                           | Prepara o servidor: Docker, runner, usuários, SSH e atualizações                 | `infra/ansible/`                |
| Runner self-hosted        | Agente de deploy | GitHub Actions runner             | Roda o `terraform apply`; atende só este repositório                   | `infra/ansible/`                |
| Terraform                 | Infraestrutura como código | provider Docker         | Containers, redes e volumes de cada ambiente e da observabilidade      | `infra/terraform/`              |
| Cloudflare Tunnel         | Borda           | Cloudflare, `cloudflared`          | DNS, HTTPS e entrada sem porta aberta (ADR-034)                        | `infra/terraform/`              |
| nginx de borda            | Borda           | nginx                              | Rotas por domínio e caminho, trace id e IP real pelo `CF-Connecting-IP` | `infra/terraform/`             |
| Web, API, entregas, simulador | Containers  | ver [C2](c2-containers.md)         | Um conjunto por ambiente                                               | `infra/terraform/`              |
| PostgreSQL                | Container       | PostgreSQL 17                      | Um por ambiente, com um database e um usuário por serviço              | `infra/terraform/`              |
| Alloy, Loki, Grafana      | Observabilidade | Grafana Alloy, Loki, Grafana       | Logs com trace id, painéis e alertas (ADR-014)                         | `infra/observabilidade/`, `infra/terraform/observabilidade/` |
| Prometheus                | Observabilidade | Prometheus                         | Métricas dos serviços, do servidor, dos containers e do PostgreSQL (ADR-024) | `infra/terraform/observabilidade/`   |
| Backup                    | Container       | pg_dump, restic                    | Dump diário cifrado fora do servidor (ADR-017)                         | `infra/terraform/` (planejado)              |
| SonarQube Cloud           | Serviço externo | SaaS                               | Cobertura e quality gate (ADR-016)                                     | `sonar-project.properties` (planejado)      |
| Trivy                     | Ferramenta no CI | `aquasecurity/trivy-action`       | Dependências, segredos, Dockerfiles, Terraform e imagens (ADR-023); o compose fica de fora, porque o Trivy não tem suporte ao formato | `ci.yml`, `imagens.yml` e `seguranca.yml` |

## Relações que merecem nota

- Nenhuma porta fica aberta para a internet: o `cloudflared` abre a conexão de saída com a Cloudflare (ADR-034); o SSH aceita só chave, para quem administra o servidor, e só pela rede interna da nuvem privada. O GitHub não acessa o servidor: o runner self-hosted é quem busca os jobs (ADR-010).
- Cada ambiente tem a sua rede Docker; o banco não é exposto fora dela, e cada serviço só tem usuário no seu database. O Alloy alcança o banco de cada ambiente por uma rede só dos dois (`elos-monitoracao-<ambiente>`), com o usuário `monitoracao` (papel `pg_monitor`), que lê estatísticas e não entra nos databases dos serviços (ADR-024).
- O serviço de entregas não passa pelo nginx: só a api o chama. Ele fala com o simulador pela rede do ambiente, nas duas direções; do simulador, só o painel passa pelo nginx, com login (ADR-022).
- Imagem reprovada pelo Trivy (CRITICAL ou HIGH com correção) não é publicada, então não há o que implantar (ADR-023).
- O nginx gera o trace id e o envia à api no `X-Trace-Id`; os logs saem em JSON e o Alloy os lê pelo socket do Docker (ADR-014).
- Os serviços enviam métricas por OTLP ao Alloy; o Prometheus recebe só do Alloy e é lido só pelo Grafana (ADR-024). Nenhuma label identifica conta, oferta ou conexão.
- O deploy recria os containers: o ambiente fica alguns segundos fora do ar (ADR-032).
- O banco de produção perde no máximo 24 horas de dados; o dump sai do servidor já cifrado (ADR-017).
- Uma tag criada pelo `GITHUB_TOKEN` não dispara outro workflow: por isso tag, build e deploy de produção rodam no mesmo `release.yml`.
- Sem GitHub Environments no plano gratuito com repositório privado, o portão de produção é o merge do PR de release (ADR-010).
