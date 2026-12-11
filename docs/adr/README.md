# Decisões de arquitetura (ADRs)

Cada arquivo registra uma decisão: o contexto que a forçou, o que foi decidido, as alternativas recusadas e o custo. O motivo de usar ADRs está no [ADR-001](ADR-001-registrar-specs-decisoes-e-postmortems-no-repositorio.md).

Para criar um: use a skill `registrar-decisao`, ou copie `docs/modelos/adr.md` para `docs/adr/ADR-NNN-<slug>.md` com o próximo número livre e acrescente a linha na tabela abaixo. ADR aceito não é reescrito; se a decisão mudar, crie outro e marque o antigo como "substituída por ADR-NNN".

Os ADRs 001 a 005 vêm do template e valem para todo projeto criado a partir dele. Os do projeto começam no 006.

| ADR                                                                      | Decisão                                                                  | Situação |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | -------- |
| [001](ADR-001-registrar-specs-decisoes-e-postmortems-no-repositorio.md)  | Registrar specs, decisões e postmortems no repositório                   | aceita   |
| [002](ADR-002-agents-md-como-fonte-unica-do-contexto-de-ia.md)           | Manter o `AGENTS.md` como fonte única do contexto dos agentes de IA      | aceita   |
| [003](ADR-003-commits-sem-coautoria-de-ia.md)                            | Não marcar coautoria de IA em commits, PRs e issues                      | aceita   |
| [004](ADR-004-issue-criada-a-partir-da-spec-aprovada.md)                 | Criar a issue da implementação a partir da spec aprovada                 | aceita   |
| [005](ADR-005-convencoes-verificadas-por-scripts-node-sem-dependencias.md) | Verificar as convenções com scripts Node sem dependências e hooks do git | aceita   |
| [006](ADR-006-historia-de-usuario-como-issue-antes-da-spec.md)           | Registrar a história de usuário como issue no quadro antes da spec       | aceita   |
| [007](ADR-007-agentes-fazem-commit-push-pr-e-movem-o-quadro.md)          | Deixar os agentes fazerem commit, push, PR e mover o quadro              | aceita   |
| [008](ADR-008-anonimato-entre-doadores-e-instituicoes.md)                | Manter o anonimato entre doadores e instituições                         | aceita   |
| [009](ADR-009-stack-typescript-e-monorepo-por-modulos.md)                | Usar TypeScript num monorepo pnpm dividido por módulos de domínio        | aceita   |
| [010](ADR-010-implantacao-em-servidor-proprio-com-terraform-e-docker.md) | Implantar em servidor próprio com Docker, Terraform e runner self-hosted | aceita; implantação substituída pelo ADR-025 e restaurada pelo ADR-032 |
| [011](ADR-011-versao-calculada-pelos-commits-com-tag-na-main.md)         | Calcular a versão pelos commits e criar a tag no merge da main           | aceita   |
| [012](ADR-012-autenticacao-por-email-e-senha-com-jwt-em-cookie.md)       | Autenticar por e-mail e senha, com JWT em cookie httpOnly e três perfis  | aceita   |
| [013](ADR-013-bibliotecas-do-web.md)                                     | Usar React Router, Axios, TanStack Query e react-hook-form no web        | aceita   |
| [014](ADR-014-observabilidade-com-trace-id-loki-e-grafana.md)            | Observar a aplicação por logs estruturados com trace id, no Loki e no Grafana | aceita   |
| [015](ADR-015-envio-de-emails-pelo-resend.md)                            | Enviar e-mails pelo Resend                                               | aceita   |
| [016](ADR-016-qualidade-com-sonarqube-cloud-e-cobertura-minima.md)       | Medir a qualidade no SonarQube Cloud, com testes AAA e 80% de cobertura  | aceita   |
| [017](ADR-017-backup-do-banco-com-pg-dump-e-restic.md)                   | Fazer backup do banco com pg_dump e restic, com cópia fora do servidor   | aceita; backup principal pelo ADR-025 e de volta pelo ADR-032 |
| [018](ADR-018-entrega-por-plataformas-em-microsservico.md)               | Entregar as doações por plataformas de entrega simuladas num microsserviço, ou por retirada combinada | aceita; provedor simulado substituído pelo ADR-022 |
| [019](ADR-019-conexao-por-pontuacao-com-equidade.md)                     | Conectar ofertas a necessidades por pontuação com equidade               | aceita   |
| [020](ADR-020-medicamentos-isentos-de-prescricao.md)                     | Aceitar só medicamentos isentos de prescrição, lacrados e para instituições de saúde | aceita   |
| [021](ADR-021-validacao-de-cadastro-por-cnpj-e-aprovacao.md)             | Validar o cadastro pelo CNPJ na BrasilAPI e pela aprovação do admin      | aceita   |
| [022](ADR-022-simulador-de-entregas-como-aplicacao-externa.md)           | Simular a plataforma de entrega numa aplicação externa do monorepo, com painel do operador | aceita   |
| [023](ADR-023-analise-de-vulnerabilidades-com-trivy.md)                  | Analisar vulnerabilidades e configurações com o Trivy no pipeline        | aceita   |
| [024](ADR-024-metricas-com-opentelemetry-e-prometheus.md)                | Coletar métricas com OpenTelemetry, pelo Alloy, e guardá-las no Prometheus | aceita   |
| [025](ADR-025-implantacao-com-k3s-argo-cd-e-cloudnativepg.md)            | Implantar no k3s, com GitOps pelo Argo CD e o PostgreSQL pelo CloudNativePG | substituída pelo ADR-032 |
| [026](ADR-026-avisar-proposta-por-email-e-no-painel.md)                  | Avisar a instituição de cada proposta por e-mail e no painel             | aceita |
| [027](ADR-027-confirmar-nova-cotacao-mais-cara.md)                       | Pedir à instituição a confirmação de uma nova cotação de entrega mais cara | aceita |
| [028](ADR-028-numeros-de-impacto-agregados-e-proprios.md)                | Mostrar o impacto só em totais da plataforma e, para cada organização, só os próprios números | aceita |
| [029](ADR-029-dados-guardados-no-aparelho-pelo-pwa.md)                   | Guardar no aparelho só o necessário para consultar sem conexão, e apagar ao sair | aceita |
| [030](ADR-030-aceite-de-adrs-e-specs-pela-equipe.md) | Aceitar ADRs e aprovar specs por um membro da equipe que não seja o autor | aceita; regra do autor substituída pelo ADR-031 |
| [031](ADR-031-aceite-independente-de-adrs-e-specs.md) | Deixar qualquer membro da equipe aceitar ADRs e aprovar specs, inclusive o autor | aceita |
| [032](ADR-032-implantacao-com-docker-compose-local-e-deploy-do-adr-010.md) | Implantar sem Kubernetes: Docker Compose na máquina local e, no servidor, o deploy do ADR-010 | aceita |
| [033](ADR-033-renomear-o-projeto-para-elos.md) | Renomear o projeto de Prato Cheio para Elos | aceita |
| [034](ADR-034-nuvem-privada-com-cloudflare-tunnel.md) | Implantar na nuvem privada de um integrante da equipe, com entrada pelo Cloudflare Tunnel | aceita |
| [035](ADR-035-playwright-para-capturar-as-telas.md) | Adotar o Playwright para capturar as telas do web | proposta |
