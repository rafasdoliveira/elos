# ADR-033 · Renomear o projeto de Prato Cheio para Elos

- **Situação:** aceita
- **Data:** 2026-12-07
- **Decisores:** dono do projeto
- **Proposta por:** @rafasdoliveira
- **Aceita por:** @AMorlin, 2026-12-11
- **Relacionadas:** #90, ADR-008, ADR-009, ADR-010, ADR-013, ADR-022, ADR-024, ADR-025, ADR-032

## Contexto

O projeto nasceu como Prato Cheio, nome ligado a alimentação. A plataforma atende três frentes (alimentação, saúde e assistência social) e o que ela faz é ligar ofertas de doadores a necessidades de instituições. O dono decidiu trocar o nome para Elos. O nome antigo está no código (pacotes `@prato-cheio/*`, banco `prato_cheio`, imagens `prato-cheio-api` e `prato-cheio-web`), na documentação, no repositório do GitHub e no quadro do Projects. Os ADRs aceitos não são reescritos (`docs/adr/README.md`), e vários deles citam o nome antigo.

## Decisão

- O produto se chama **Elos** em todos os textos: interface, README, `AGENTS.md`, specs, diagramas C4 e protótipo.
- No código, o nome é `elos`: pacote raiz `elos`, pacotes `@elos/api`, `@elos/web` e `@elos/contratos`; usuário, senha e database `elos` no `.env.example`, no `docker-compose.yml` e no CI; imagens `elos-api` e `elos-web`.
- O repositório no GitHub passa a `rafasdoliveira/elos` e o quadro do Projects passa a se chamar "Elos".
- Nos ADRs aceitos até o ADR-032, "Prato Cheio" se lê "Elos", e os nomes derivados se leem com `elos` no lugar de `prato-cheio` ou `prato_cheio`: `/srv/elos/`, `ghcr.io/rafasdoliveira/elos-api` e `elos-web`, rótulo `elos` do runner self-hosted, prefixo `elos` das métricas de negócio (ADR-024) e database `elos`. O texto deles não muda.

## Alternativas consideradas

- **Trocar só o nome exibido:** mantém `@prato-cheio/*` e `prato_cheio` no código, com dois nomes para a mesma coisa e o antigo aparecendo nos comandos do dia a dia.
- **Reescrever os ADRs aceitos:** contraria a regra de que ADR aceito não é reescrito e apaga o registro de como as decisões foram tomadas.

## Consequências

- **Ganhamos:** um nome só, que cobre as três frentes, no produto, no código e nos comandos.
- **Pagamos:** quem tem o `.env` copiado do `.env.example` antigo precisa recopiá-lo, e o volume local do PostgreSQL criado com `prato_cheio` precisa ser recriado (`docker compose down -v` e `pnpm banco`). Os clones locais precisam apontar o `origin` para o novo endereço (o GitHub redireciona o antigo). Os ADRs antigos continuam com o nome antigo, e quem os lê depende desta tradução.
- **Rever quando:** o produto trocar de nome de novo.
- **Regra no código:** `package.json` da raiz e dos pacotes, `.env.example`, `docker-compose.yml`, `.github/workflows/ci.yml` e `AGENTS.md`; `git grep -i "prato.cheio"` só encontra o nome antigo nos ADRs até o ADR-032 e neste.
