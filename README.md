# Elos

[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=rafasdoliveira_elos&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=rafasdoliveira_elos)
![TypeScript 6](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Node.js 24](https://img.shields.io/badge/Node.js-24-5FA04E?logo=nodedotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![NestJS 12](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![PostgreSQL 17](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

Plataforma de doações que conecta estabelecimentos comerciais (restaurantes, padarias, supermercados, farmácias e outros) a ONGs e instituições de trabalho social, em três frentes: **alimentação**, **saúde** e **assistência social**.

- As **instituições** cadastram as necessidades, com categoria, quantidade e prioridade.
- Os **doadores** informam o que têm para doar, com quantidade e condições (validade, estado).
- A **plataforma** conecta cada oferta a uma necessidade por pontuação (prioridade, urgência, proximidade e equidade), e a instituição aceita ou recusa a proposta (ADR-019).
- A oferta chega pela **entrega**, simulada e paga pela instituição, ou pela **retirada**, combinada por mensagens anônimas (ADR-018).

**Anonimato:** o doador nunca sabe para qual instituição doou, e a instituição nunca sabe quem doou. Assim, as doações não se concentram nas organizações mais conhecidas nem viram troca de favores (ADR-008).

Trabalho final da disciplina Z262 da pós-graduação em Engenharia de Software com DevOps da Unifor.

## Situação

**Entregue na v0.4.0 (10/12/2026), em produção e homologação.** O sistema cobre o fluxo completo:

- cadastro de doadores e instituições pelo CNPJ ([SPEC-001](docs/specs/SPEC-001-cadastrar-doador-pelo-cnpj.md) e [SPEC-004](docs/specs/SPEC-004-cadastrar-instituicao-pelo-cnpj.md)), com aprovação do admin;
- publicação de ofertas e registro de necessidades, com expiração automática;
- conexão por pontuação (prioridade, urgência, proximidade e equidade), com pesos ajustáveis pelo admin e proposta aceita ou recusada pela instituição;
- entrega simulada (cotação, pagamento simulado, novas tentativas e devolução) ou retirada com mensagens anônimas e código de confirmação;
- denúncias de mensagens, moderação e painéis de impacto;
- PWA, com as listas principais disponíveis sem conexão;
- painel do operador do simulador de entregas.

**Ambientes:** produção em https://elos.amorlin.dev e homologação em https://elos-homolog.amorlin.dev.

O que está pendente ou em transição fica em [`docs/agentes/estado-atual.md`](docs/agentes/estado-atual.md), e o andamento no [quadro do projeto](https://github.com/users/rafasdoliveira/projects/2).

## Stack

| Parte       | Tecnologia                                                         |
| ----------- | ------------------------------------------------------------------ |
| Web         | React 19, Vite, Tailwind CSS 4, shadcn/ui                          |
| API         | NestJS 12, Prisma 7, PostgreSQL 17                                 |
| Contratos   | zod 4, compartilhados entre a api e o web                          |
| Testes      | Vitest, Testing Library, supertest                                 |
| Qualidade   | oxlint, Prettier, SonarQube Cloud e Trivy                          |
| Implantação | Docker Compose na máquina local; no servidor, Terraform, Ansible, nginx e Cloudflare Tunnel (ADR-010, ADR-032, ADR-034) |
| Observabilidade | logs com trace id no Loki e no Grafana (ADR-014); métricas no Prometheus (ADR-024) |

TypeScript em tudo, num monorepo pnpm. Os motivos de cada escolha estão nos [ADRs](docs/adr/README.md).

## Rodando na máquina

**Pré-requisitos:**
- Node.js 24 (`.nvmrc`), com o pnpm pelo corepack (`corepack enable`);
- Docker com o Compose;
- Git.

**Primeira vez no clone:**

```bash
node scripts/configurar.mjs   # liga os hooks do git e o link das skills
pnpm install
cp .env.example .env          # os valores de exemplo já servem para rodar localmente
pnpm banco                    # sobe o PostgreSQL no Docker
```

**Para desenvolver:**

```bash
pnpm dev
```

O web abre em http://localhost:5173 e a api em http://localhost:3000. O web chama a api pelo caminho `/api`.

**O sistema inteiro pelas imagens Docker,** como vai rodar no servidor:

```bash
pnpm completo
```

Abre em http://localhost:8080. A api responde em http://localhost:8080/api/saude e o painel do simulador fica em http://localhost:8081.

**Antes de abrir um PR:**

```bash
pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build
```

O `pnpm test:e2e` precisa do `pnpm banco` no ar. A lista completa de comandos está no [`AGENTS.md`](AGENTS.md), seção "Comandos".

## Estrutura

```
apps/
  api/                  API NestJS: módulos de domínio, Prisma e testes e2e
  web/                  aplicação React + Vite (PWA)
  entregas/             microsserviço de entregas, com banco próprio
  simulador-entregas/   provedor de entrega simulado, com painel do operador
packages/
  contratos/            schemas zod das requisições e respostas da api
docs/                   specs, ADRs, arquitetura (C4), protótipo e postmortems
infra/                  Terraform, Ansible, borda e observabilidade
scripts/                convenções do git, quadro e labels, em Node puro
```

Onde cada arquivo mora está no [mapa do código](docs/agentes/mapa-do-codigo.md).

## Documentação

| Documento                                          | O que tem                                                          |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| [`docs/README.md`](docs/README.md)                 | Como nascem as histórias, as specs e os ADRs, e quem aprova        |
| [`docs/specs/`](docs/specs/README.md)              | O que cada funcionalidade faz, em critérios de aceite `CA-N`       |
| [`docs/adr/`](docs/adr/README.md)                  | Por que o sistema é assim: as decisões de arquitetura              |
| [`docs/arquitetura/`](docs/arquitetura/README.md)  | Como o sistema é montado, em diagramas C4, e a implantação         |
| [`docs/prototipo.md`](docs/prototipo.md)           | O protótipo navegável no Figma                                     |
| [`AGENTS.md`](AGENTS.md)                           | Regras do projeto, para pessoas e agentes de IA                    |

## Como trabalhamos

```
HU (issue "historia") ──► spec ──► aprovação ──► issue de implementação ──► branch <N>-<slug> ──► PR para a develop ──► merge
```

- Toda mudança de código tem **issue** e **branch** própria, saída da `develop`. O PR volta para a `develop`, e a `main` só recebe as releases.
- Funcionalidade com várias regras começa por uma **história de usuário** e uma **spec**. Ajuste pequeno e bug de causa óbvia vão só com a issue.
- Decisão que vale para mais de uma parte do sistema vira **ADR**.
- O **merge** é do dono do repositório.

| O quê        | Padrão                                                                 | Conferido por                         |
| ------------ | ---------------------------------------------------------------------- | ------------------------------------- |
| Branch       | `<N>-<slug>`, saída da `develop` (`spec/NNN-<slug>`, `hotfix/<slug>`)  | hook `pre-push`, `convencoes-pr.yml`  |
| Commit       | `<tipo>(#<N>): <descrição>`, Conventional Commits                      | hook `commit-msg`                     |
| Título do PR | `<tipo>(#<N>): <resumo>`                                               | `convencoes-pr.yml`                   |
| Destino      | PR para a `develop`; para a `main`, só da `develop` ou de `hotfix/*`   | `convencoes-pr.yml`                   |
| Segredos     | nada de `.env`, chaves ou tokens no commit                             | hook `pre-commit`                     |

O passo a passo completo está no [`AGENTS.md`](AGENTS.md), seção "Fluxo de trabalho".

### Com agentes de IA

O projeto é desenvolvido com apoio de agentes de IA (Claude Code, Codex, Gemini CLI e outros), todos com as mesmas regras:
- **regras:** o `AGENTS.md`, que o `CLAUDE.md` e o `GEMINI.md` só importam;
- **permissões equivalentes:** em `.claude/`, `.codex/` e `.gemini/`;
- **skills:** roteiros de tarefa, em `.agents/skills/`.

Os agentes fazem commit, push e PR, mas nunca fazem merge, nunca leem o `.env` e nunca assinam como coautores (ADR-003, ADR-007).

## Equipe

| Pessoa                 | GitHub          |
| ---------------------- | --------------- |
| Rafael Oliveira (dono) | @rafasdoliveira |
| Alexander Morlin       | @AMorlin        |
| Daniel Azevedo         | @daniazevedo7   |
| Dheyme Sena            | @Dheyme         |
