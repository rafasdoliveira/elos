# Implantação · Homologação e produção no k3s do servidor próprio

- **Nível:** diagrama complementar de implantação (C4 deployment)
- **Escopo:** o sistema inteiro, nos dois ambientes
- **Atualizado em:** 2026-12-05
- **Relacionados:** ADR-010, ADR-011, ADR-014, ADR-016, ADR-017, ADR-022, ADR-023, ADR-024, ADR-025, [C2 · Containers](c2-containers.md), [visão geral](visao-geral.png)

## Propósito

Onde cada container do [C2](c2-containers.md) roda, como chega lá e como uma mudança vai do commit à produção. Tudo aqui ainda é planejado: o servidor roda um cluster k3s de um nó, e o Argo CD aplica no cluster o que está no repositório (ADR-025, proposto).

## Diagrama

```mermaid
C4Deployment
  title Implantação do Prato Cheio (planejado)

  Deployment_Node(github, "GitHub", "SaaS") {
    Container(actions, "GitHub Actions", "runners do GitHub", "CI: formatação, lint, tipos, testes, e2e, build, Trivy; build e push das imagens")
    ContainerDb(repo, "Repositório", "git", "Código, chart Helm, Applications do Argo CD e SealedSecrets")
    ContainerDb(ghcr, "GitHub Container Registry", "ghcr.io", "Imagens web, api, entregas e simulador-entregas")
  }

  Deployment_Node(servidor, "Servidor próprio", "Linux, k3s de um nó") {
    Container(traefik, "Traefik e cert-manager", "Ingress do k3s, Let's Encrypt", "HTTPS em 443 para <dominio>, homolog.<dominio>, simulador.*, grafana.* e argocd.*")

    Deployment_Node(nsArgo, "argocd", "namespace") {
      Container(argocd, "Argo CD e Image Updater", "Argo CD", "Sincroniza o cluster com o repositório; acompanha a imagem develop")
    }

    Deployment_Node(nsPlataforma, "plataforma", "namespaces cnpg-system, cert-manager, sealed-secrets") {
      Container(cnpg, "CloudNativePG", "operador", "Gerencia os clusters PostgreSQL e o backup")
      Container(sealed, "Sealed Secrets", "controlador", "Decifra os SealedSecrets")
    }

    Deployment_Node(nsObs, "observabilidade", "namespace") {
      Container(alloy, "Alloy", "DaemonSet, coletor OpenTelemetry", "Lê os logs dos pods; recebe OTLP; coleta kubelet, kube-state-metrics e PostgreSQL")
      ContainerDb(loki, "Loki", "Grafana Loki", "Logs por 30 dias")
      ContainerDb(prometheus, "Prometheus (ADR-024)", "Prometheus", "Métricas por 30 dias, por remote write")
      Container(grafana, "Grafana", "Grafana", "Painéis, busca por trace id e alertas")
    }

    Deployment_Node(nsHomolog, "homologacao", "namespace") {
      Container(webH, "Web", "Deployment, nginx", "Build do Vite")
      Container(apiH, "API", "Deployment, Node 24", "Migrations em Job PreSync")
      Container(entregasH, "Entregas", "Deployment, Node 24", "Chama o simulador")
      Container(simuladorH, "Simulador de entregas", "Deployment, Node 24", "Plataforma simulada e painel")
      ContainerDb(bancoH, "PostgreSQL", "Cluster do CloudNativePG", "Três databases, sem backup")
    }

    Deployment_Node(nsProducao, "producao", "namespace") {
      Container(webP, "Web", "Deployment, nginx", "Build do Vite")
      Container(apiP, "API", "Deployment, Node 24", "Migrations em Job PreSync")
      Container(entregasP, "Entregas", "Deployment, Node 24", "Chama o simulador")
      Container(simuladorP, "Simulador de entregas", "Deployment, Node 24", "Plataforma simulada e painel")
      ContainerDb(bancoP, "PostgreSQL", "Cluster do CloudNativePG", "Três databases, WAL contínuo para o R2")
      Container(backup, "Dump com restic", "CronJob", "Cópia lógica diária cifrada")
    }
  }

  Deployment_Node(externos, "Serviços externos", "SaaS") {
    Container(sonar, "SonarQube Cloud", "SaaS", "Quality gate dos PRs")
    Container(resend, "Resend", "SaaS", "E-mails da api e alertas do Grafana")
    ContainerDb(objetos, "Armazenamento de objetos", "Cloudflare R2", "WAL e backups base do CloudNativePG; repositório restic")
  }

  Rel(actions, ghcr, "Publica as imagens", "HTTPS")
  Rel(argocd, repo, "Lê o estado desejado", "HTTPS")
  Rel(argocd, ghcr, "Acompanha a tag develop", "HTTPS")
  Rel(argocd, apiP, "Aplica o chart", "API do Kubernetes")
  Rel(traefik, webP, "Encaminha", "HTTP")
  Rel(traefik, apiP, "Encaminha /api", "HTTP")
  Rel(traefik, simuladorP, "Encaminha o painel", "HTTP")
  Rel(traefik, grafana, "Encaminha", "HTTP")
  Rel(apiP, bancoP, "Lê e grava", "SQL")
  Rel(apiP, entregasP, "Pede entregas", "HTTP interno")
  Rel(entregasP, simuladorP, "Cota e pede", "HTTP interno")
  Rel(simuladorP, entregasP, "Webhook assinado", "HTTP interno")
  Rel(apiP, alloy, "Envia métricas", "OTLP/HTTP")
  Rel(alloy, loki, "Envia logs", "HTTP")
  Rel(alloy, prometheus, "Envia métricas", "remote write")
  Rel(grafana, prometheus, "Consulta", "PromQL")
  Rel(grafana, loki, "Consulta", "LogQL")
  Rel(cnpg, bancoP, "Gerencia", "API do Kubernetes")
  Rel(bancoP, objetos, "Envia WAL e backups base", "HTTPS")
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
  dev --> imgH["build, Trivy image e push<br/>imagens sha-* e develop"]
  imgH --> upd["Argo CD Image Updater<br/>vê o digest novo"]
  upd --> homolog["Argo CD sincroniza<br/>homologacao"]

  dev -->|agente: bump da versão<br/>e de values-producao.yaml| rel["PR chore(release): vX.Y.Z<br/>develop → main"]
  rel -->|merge do dono| main["push na main"]
  main --> tag["tag vX.Y.Z<br/>e GitHub Release"]
  tag --> imgP["build, Trivy image e push<br/>imagens X.Y.Z e latest"]
  main --> prod["Argo CD sincroniza producao<br/>rollout quando a imagem existe"]
  imgP --> prod
  semanal["toda segunda-feira"] --> scan["Trivy nas imagens em uso<br/>issue se houver falha nova"]
```

| Evento                          | Workflow ou ferramenta | Onde roda         | Resultado                                                                   |
| ------------------------------- | ---------------------- | ----------------- | --------------------------------------------------------------------------- |
| PR para `develop` ou `main`     | `ci.yml`               | runners do GitHub | Verificação, com o Trivy no chart e nos manifestos; nada é publicado        |
| Push na `develop`               | `publicar.yml`         | runners do GitHub | Imagens `sha-*` e `develop`; espera a versão nova em `homolog.<dominio>/api/saude` |
| Imagem `develop` nova no GHCR   | Argo CD Image Updater  | cluster           | Homologação atualizada, com as migrations no Job `PreSync`                  |
| Push na `main` (release)        | `release.yml`          | runners do GitHub | Tag e Release `vX.Y.Z`; imagens `X.Y.Z`; espera a versão nova em produção   |
| Mudança na `main`               | Argo CD                | cluster           | Produção sincronizada com `values-producao.yaml`                            |
| Rollback                        | PR `hotfix/*` ou rollback do Argo CD | cluster | Versão anterior; o rollback pela interface suspende a sincronização até o PR |
| Toda segunda-feira (`schedule`) | `seguranca.yml`        | runners do GitHub | Trivy nas imagens em uso; issue `fix` se houver falha nova (ADR-023)        |

## Elementos

| Elemento                  | Tipo            | Tecnologia                         | Responsabilidade                                                       | Onde mora                                   |
| ------------------------- | --------------- | ---------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------- |
| GitHub Actions            | Serviço externo | runners do GitHub                  | CI e build das imagens; não tem acesso ao cluster                      | `.github/workflows/` (planejado)            |
| GitHub Container Registry | Serviço externo | ghcr.io                            | Guarda as imagens versionadas                                          | —                                           |
| k3s                       | Cluster         | k3s, um nó                         | Roda tudo no servidor; API do Kubernetes só no próprio servidor        | `docs/agentes/infra.md` (planejado)         |
| Traefik e cert-manager    | Ingress         | Traefik do k3s, cert-manager       | HTTPS, rotas por domínio e caminho e certificados Let's Encrypt        | `infra/argocd/` (planejado)                 |
| Argo CD e Image Updater   | Deployments     | Argo CD                            | Aplica o repositório no cluster; atualiza a imagem de homologação      | `infra/argocd/`, `infra/terraform/cluster` (planejado) |
| Sealed Secrets            | Controlador     | Sealed Secrets                     | Decifra os segredos versionados                                        | `infra/segredos/` (planejado)               |
| Web, API, entregas, simulador | Deployments | ver [C2](c2-containers.md)         | Um conjunto por namespace de ambiente                                  | `infra/helm/prato-cheio` (planejado)        |
| PostgreSQL                | Cluster do CloudNativePG | PostgreSQL 17, operador CloudNativePG | Um por ambiente, com um database e um usuário por serviço       | `infra/helm/prato-cheio` (planejado)        |
| Alloy, Loki, Grafana      | Observabilidade | Grafana Alloy, Loki, Grafana       | Logs com trace id, painéis e alertas (ADR-014)                         | `infra/argocd/` (planejado)                 |
| Prometheus                | Observabilidade | Prometheus                         | Métricas dos serviços, do cluster e do PostgreSQL (ADR-024)            | `infra/argocd/` (planejado)                 |
| Backup                    | Barman Cloud e CronJob | CloudNativePG, pg_dump, restic | WAL contínuo e backup base diário; dump lógico cifrado (ADR-017)      | `infra/helm/prato-cheio` (planejado)        |
| SonarQube Cloud           | Serviço externo | SaaS                               | Cobertura e quality gate (ADR-016)                                     | `sonar-project.properties` (planejado)      |
| Trivy                     | Ferramenta no CI | `aquasecurity/trivy-action`       | Dependências, segredos, Dockerfiles, chart, manifestos e imagens (ADR-023) | jobs do CI, `.trivyignore` (planejado)  |

## Relações que merecem nota

- Nenhuma porta além de 80 e 443 fica aberta. A API do Kubernetes só responde no próprio servidor, e nada de fora tem acesso a ela: o Argo CD busca o estado no GitHub, não recebe conexão.
- Cada namespace bloqueia o tráfego por padrão (NetworkPolicy); só as relações deste diagrama e do [C2](c2-containers.md) são liberadas. Cada serviço só alcança o seu database.
- O serviço de entregas não tem Ingress: só a api o chama. Ele fala com o simulador pela rede do namespace, nas duas direções; do simulador, só o painel tem Ingress, com login (ADR-022).
- Imagem reprovada pelo Trivy (CRITICAL ou HIGH com correção) não é publicada, então o Argo CD não tem o que implantar (ADR-023).
- A api gera o trace id quando a requisição não traz `X-Trace-Id` e o devolve no header; o Traefik registra o acesso em JSON (ADR-014, ADR-025).
- Os serviços enviam métricas por OTLP ao Alloy; o Prometheus recebe só do Alloy, é lido só pelo Grafana e não tem Ingress (ADR-024). Nenhuma label identifica conta, oferta ou conexão.
- Segredos ficam no repositório só como `SealedSecret`, cifrados; a chave que os abre fica no cluster e com o dono (ADR-025).
- O banco de produção perde no máximo 5 minutos de dados (WAL contínuo); o dump do restic sai do servidor já cifrado (ADR-017, ADR-025).
- Uma tag criada pelo `GITHUB_TOKEN` não dispara outro workflow: por isso tag e build de produção rodam no mesmo `release.yml`.
- Sem GitHub Environments no plano gratuito com repositório privado, o portão de produção é o merge do PR de release (ADR-010), que também muda a versão em `values-producao.yaml`.
