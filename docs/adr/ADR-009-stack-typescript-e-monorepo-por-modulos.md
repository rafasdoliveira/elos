# ADR-009 · Usar TypeScript num monorepo pnpm dividido por módulos de domínio

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #7, ADR-008

## Contexto

O Prato Cheio precisa de uma aplicação web para doadores e instituições e de uma API que guarde os cadastros, as ofertas e as necessidades e faça as conexões com anonimato entre as partes (ADR-008). O dono escolheu TypeScript, React com Vite, shadcn/ui e Tailwind no front e NestJS no back, e pediu o projeto dividido por módulos. Faltava decidir o banco, o ORM, a organização do repositório e como o front e o back compartilham os formatos dos dados.

## Decisão

- Um monorepo pnpm com `apps/web` (React 19, Vite 8, Tailwind 4, shadcn/ui), `apps/api` (NestJS 12) e `packages/contratos` (schemas zod 4 compartilhados).
- PostgreSQL com Prisma 7 na api; só a api acessa o banco.
- Os dois apps são divididos em módulos de domínio com o mesmo nome (`src/modulos/<modulo>/`): `doadores`, `instituicoes`, `necessidades`, `ofertas` e `conexoes`, criados conforme as specs. Um módulo só usa o que outro expõe; o que é de vários vai para `compartilhado/`.
- Todo formato que cruza a rede é um schema em `packages/contratos`: a api valida as entradas e o web valida as respostas com o mesmo schema.
- TypeScript 6 em todos os pacotes; o 7 entra quando o Nest CLI o suportar. Vitest, oxlint e Prettier em todos.

## Alternativas consideradas

- **Dois apps sem pacote compartilhado, com cliente gerado do OpenAPI:** dispensa o pacote, mas o tipo do web depende de gerar o cliente a cada mudança da api, e a validação das respostas fica de fora.
- **TypeORM ou Drizzle no lugar do Prisma:** o TypeORM tem integração oficial com o Nest, mas migrations menos práticas; o Drizzle é mais leve, com menos convenção pronta. O Prisma dá schema declarativo, migrations versionadas e tipos gerados.
- **Organização por camada (`controllers/`, `services/`, `pages/`):** mais comum em exemplos, mas espalha um assunto por várias pastas; por módulo, uma HU mexe em poucas pastas, e os agentes acham tudo do assunto num lugar.

## Consequências

- **Ganhamos:** front e back com a mesma linguagem e os mesmos tipos; uma mudança de contrato quebra a checagem de tipos dos dois lados no mesmo PR; módulos que acompanham o vocabulário do domínio e das specs.
- **Pagamos:** o pacote de contratos precisa ser compilado antes dos apps (os scripts da raiz fazem isso); o cliente do Prisma é gerado antes de tipos, testes e build; ESM na api exige `.js` nos imports relativos.
- **Rever quando:** a api precisar ser dividida em serviços independentes, ou o TypeScript 7 for suportado pelo Nest CLI.
- **Regra no código:** "Stack", "Estrutura", "Comandos", "Convenções de código" e "Testes" no `AGENTS.md`; `pnpm-workspace.yaml`; job "projeto" do `.github/workflows/ci.yml`; `docs/arquitetura/c2-containers.md`.
