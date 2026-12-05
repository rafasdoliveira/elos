# Implantação · Homologação e produção no servidor próprio

- **Nível:** diagrama complementar de implantação (C4 deployment)
- **Escopo:** o sistema inteiro, nos dois ambientes
- **Atualizado em:** 2026-12-05
- **Relacionados:** ADR-010, ADR-011, ADR-014, ADR-016, ADR-017, ADR-022, ADR-023, ADR-024, [C2 · Containers](c2-containers.md), [visão geral](visao-geral.png)

## Propósito

Onde cada container do [C2](c2-containers.md) roda, como chega lá e como uma mudança vai do commit à produção. Tudo aqui ainda é planejado: a implementação está nas issues #10 a #13.

## Diagrama

```mermaid
C4Deployment
  title Implantação do Prato Cheio (planejado)

  Deployment_Node(github, "GitHub", "SaaS") {
    Container(actions, "GitHub Actions", "runners do GitHub", "CI: formatação, lint, tipos, testes, e2e, build e Trivy (planejado)")
    ContainerDb(ghcr, "GitHub Container Registry", "ghcr.io", "Imagens prato-cheio-api e prato-cheio-web")
  }

  Deployment_Node(servidor, "Servidor próprio", "Linux, Docker") {
    Container(runner, "Runner self-hosted", "GitHub Actions runner, Terraform", "Jobs de deploy; aplica o Terraform pelo socket do Docker")
    Container(proxy, "Proxy reverso", "nginx", "HTTPS em 443; homolog.<dominio>, <dominio> e simulador.<dominio>; /api para a api")
    Container(certbot, "certbot", "Let's Encrypt", "Emite e renova os certificados")

    Deployment_Node(obs, "Observabilidade", "compartilhada") {
      Container(alloy, "Alloy", "Grafana Alloy, coletor OpenTelemetry", "Lê os logs; recebe métricas OTLP; coleta servidor, containers e PostgreSQL")
      ContainerDb(loki, "Loki", "Grafana Loki", "Logs por 30 dias")
      ContainerDb(prometheus, "Prometheus (planejado)", "Prometheus", "Métricas por 30 dias, por remote write")
      Container(grafana, "Grafana", "Grafana", "grafana.<dominio>: painéis de logs e métricas, busca por trace id, alertas")
    }

    Deployment_Node(homolog, "Homologação", "rede Docker própria") {
      Container(webH, "Web", "nginx", "Build do Vite")
      Container(apiH, "API", "Node 24, NestJS", "Migrations ao subir")
      Container(entregasH, "Entregas (planejado)", "Node 24, NestJS", "Chama o simulador")
      Container(simuladorH, "Simulador de entregas (planejado)", "Node 24, NestJS, React", "Plataforma simulada e painel")
      ContainerDb(bancoH, "PostgreSQL", "postgres:17", "Volume próprio")
    }

    Deployment_Node(producao, "Produção", "rede Docker própria") {
      Container(webP, "Web", "nginx", "Build do Vite")
      Container(apiP, "API", "Node 24, NestJS", "Migrations ao subir")
      Container(entregasP, "Entregas (planejado)", "Node 24, NestJS", "Chama o simulador")
      Container(simuladorP, "Simulador de entregas (planejado)", "Node 24, NestJS, React", "Plataforma simulada e painel")
      ContainerDb(bancoP, "PostgreSQL", "postgres:17", "Volume próprio")
      Container(backup, "Backup", "pg_dump, restic", "Dump diário cifrado")
    }
  }

  Rel(actions, ghcr, "Publica as imagens", "HTTPS")
  Rel(runner, ghcr, "Puxa as imagens", "HTTPS")
  Rel(certbot, proxy, "Entrega os certificados", "volume")
  Rel(proxy, webH, "Encaminha", "HTTP")
  Rel(proxy, apiH, "Encaminha /api", "HTTP")
  Rel(proxy, webP, "Encaminha", "HTTP")
  Rel(proxy, apiP, "Encaminha /api", "HTTP")
  Rel(apiH, bancoH, "Lê e grava", "SQL")
  Rel(apiP, bancoP, "Lê e grava", "SQL")
  Rel(apiP, alloy, "Envia métricas", "OTLP/HTTP, rede interna")
  Rel(alloy, loki, "Envia logs", "HTTP")
  Rel(alloy, prometheus, "Envia métricas", "remote write")
  Rel(grafana, prometheus, "Consulta", "PromQL")
  Rel(apiP, entregasP, "Pede entregas", "HTTP interno")
  Rel(entregasP, simuladorP, "Cota e pede", "HTTP interno")
  Rel(simuladorP, entregasP, "Webhook assinado", "HTTP interno")
  Rel(proxy, simuladorP, "Encaminha o painel", "HTTP")
  Rel(alloy, loki, "Envia logs", "HTTP")
  Rel(grafana, loki, "Consulta", "LogQL")
  Rel(backup, bancoP, "pg_dump", "SQL")

  Deployment_Node(externos, "Serviços externos", "SaaS") {
    Container(sonar, "SonarQube Cloud", "SaaS", "Quality gate dos PRs")
    Container(resend, "Resend", "SaaS", "E-mails da api e alertas do Grafana")
    ContainerDb(objetos, "Armazenamento de objetos", "Cloudflare R2", "Repositório restic do backup")
  }
  Rel(actions, sonar, "Envia análise e cobertura", "HTTPS")
  Rel(apiP, resend, "Envia e-mails", "HTTPS")
  Rel(backup, objetos, "Envia cópia cifrada", "HTTPS")
```

## Pipeline

```mermaid
flowchart LR
  pr["PR para a develop"] --> ci["CI<br/>formatação, lint, tipos,<br/>testes, e2e, build<br/>Trivy fs e config"]
  ci -->|merge do dono| dev["push na develop"]
  dev --> imgH["build, Trivy image e push<br/>imagens sha-* e develop"]
  imgH --> homolog["deploy em homologação<br/>terraform apply (runner)"]

  dev -->|agente: bump e PR| rel["PR chore(release): vX.Y.Z<br/>develop → main"]
  rel -->|merge do dono| main["push na main"]
  main --> tag["tag vX.Y.Z<br/>e GitHub Release"]
  tag --> imgP["build, Trivy image e push<br/>imagens X.Y.Z e latest"]
  semanal["toda segunda-feira"] --> scan["Trivy nas imagens em uso<br/>issue se houver falha nova"]
  imgP --> prod["deploy em produção<br/>terraform apply (runner)"]
```

| Evento                      | Workflow       | Onde roda           | Resultado                                                    |
| --------------------------- | -------------- | ------------------- | ------------------------------------------------------------ |
| PR para `develop` ou `main` | `ci.yml`       | runners do GitHub   | Verificação; nada é publicado                                |
| Push na `develop`           | `publicar.yml` | GitHub + runner     | Imagens `sha-*` e `develop`; homologação atualizada          |
| Push na `main` (release)    | `release.yml`  | GitHub + runner     | Tag e Release `vX.Y.Z`; imagens `X.Y.Z`; produção atualizada |
| Manual (`workflow_dispatch`) | `publicar.yml` | runner              | Publica uma tag existente num ambiente (rollback)            |
| Toda segunda-feira (`schedule`) | `seguranca.yml` | runners do GitHub | Trivy nas imagens em uso; issue `fix` se houver falha nova (ADR-023) |

## Elementos

| Elemento                  | Tipo            | Tecnologia                    | Responsabilidade                                       | Onde mora                         |
| ------------------------- | --------------- | ----------------------------- | ------------------------------------------------------ | --------------------------------- |
| GitHub Actions            | Serviço externo | runners do GitHub             | CI e build das imagens                                 | `.github/workflows/` (planejado)  |
| GitHub Container Registry | Serviço externo | ghcr.io                       | Guarda as imagens versionadas                          | —                                 |
| Runner self-hosted        | Processo        | GitHub Actions runner, Terraform | Deploy nos dois ambientes                           | servidor, rótulo `prato-cheio`    |
| Proxy reverso             | Container       | nginx                         | HTTPS e rotas por domínio e caminho                    | `infra/terraform/base` (planejado) |
| certbot                   | Container       | certbot, Let's Encrypt        | Certificados de `<dominio>` e `homolog.<dominio>`      | `infra/terraform/base` (planejado) |
| Web, API, PostgreSQL      | Containers      | ver [C2](c2-containers.md)    | Um conjunto por ambiente                               | `infra/terraform/modulos/ambiente` (planejado) |
| Alloy, Loki, Grafana      | Containers      | Grafana Alloy, Loki, Grafana  | Logs com trace id, painéis e alertas (ADR-014)         | `infra/terraform/observabilidade` (planejado) |
| Prometheus                | Container       | Prometheus                    | Métricas dos serviços (OpenTelemetry), do servidor, dos containers e do PostgreSQL (ADR-024) | `infra/terraform/observabilidade` (planejado) |
| Backup                    | Container       | pg_dump, restic               | Backup diário de produção (ADR-017)          | `infra/terraform/modulos/backup` (planejado) |
| SonarQube Cloud           | Serviço externo | SaaS                          | Cobertura e quality gate (ADR-016)                     | `sonar-project.properties` (planejado) |
| Trivy                     | Ferramenta no CI | `aquasecurity/trivy-action`  | Dependências, segredos, Dockerfiles, Terraform e imagens (ADR-023) | jobs do CI, `.trivyignore` (planejado) |
| Simulador de entregas     | Container       | Node 24, NestJS, React        | Plataforma de entrega simulada; só o painel passa pelo nginx (ADR-022) | `apps/simulador-entregas` (planejado) |

## Relações que merecem nota

- Nenhuma porta além de 80 e 443 fica aberta: o runner busca os jobs no GitHub, não recebe conexão.
- O PostgreSQL de cada ambiente só é alcançado pela api e pelo serviço de entregas do mesmo ambiente, cada um no seu database (e, em produção, pelo backup, que copia os dois).
- O serviço de entregas não é exposto pelo nginx: só a api o chama, pela rede interna. Ele fala com o simulador de entregas também pela rede interna, nas duas direções; do simulador, só o painel do operador passa pelo nginx, com login (ADR-022). Webhooks públicos só com um provedor real.
- Imagem reprovada pelo Trivy (CRITICAL ou HIGH com correção) não é publicada nem implantada (ADR-023).
- O nginx de borda gera o trace id de cada requisição e o passa à api no `X-Trace-Id` (ADR-014).
- A api, o serviço de entregas e o simulador enviam métricas por OTLP ao Alloy, pela rede interna; o Prometheus recebe só do Alloy, é lido só pelo Grafana e não passa pelo nginx (ADR-024). Nenhuma label identifica conta, oferta ou conexão.
- O backup sai do servidor já cifrado pelo restic (ADR-017).
- Uma tag criada pelo `GITHUB_TOKEN` não dispara outro workflow: por isso tag, build e deploy de produção rodam no mesmo `release.yml`.
- Sem GitHub Environments no plano gratuito com repositório privado, o portão de produção é o merge do PR de release (ADR-010).
