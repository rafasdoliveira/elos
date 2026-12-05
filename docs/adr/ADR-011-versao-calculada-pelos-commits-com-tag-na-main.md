# ADR-011 · Calcular a versão pelos commits e criar a tag no merge da main

- **Situação:** proposta
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #9, ADR-005, ADR-010

## Contexto

O `AGENTS.md` já prevê o PR de release `chore(release): vX.Y.Z` da `develop` para a `main` e a versão no `package.json` da raiz, mas não diz como a versão é escolhida nem quem cria a tag. Os commits seguem Conventional Commits, conferidos pelo hook `commit-msg`, e já dizem se a mudança é `feat`, `fix` ou quebra compatibilidade (`!`). O deploy de produção (ADR-010) é disparado pela versão.

## Decisão

- A próxima versão é calculada a partir dos commits desde a última tag `v*`: algum `!` ou `BREAKING CHANGE` sobe o major (o minor, enquanto a versão for `0.x`); algum `feat`, o minor; senão, o patch. Só `docs`, `test`, `ci` ou `chore` não geram versão.
- O cálculo fica num script Node sem dependências (`scripts/versao.mjs`, ADR-005), com testes, usado pelo agente e pelo workflow.
- Para lançar: o agente atualiza a versão em todos os `package.json` do monorepo, faz o commit `chore(release): vX.Y.Z` na `develop` e abre o PR `chore(release): vX.Y.Z` para a `main`.
- No merge, o workflow `release.yml` lê a versão do `package.json` da raiz; se a tag não existe, cria a tag `vX.Y.Z` e o GitHub Release com as notas agrupadas pelo `.github/release.yml`, e segue para o deploy de produção na mesma execução.
- Hotfix: `hotfix/<slug>` sai da `main`, leva o próprio bump de patch e, depois do merge na `main`, volta para a `develop` por PR.

## Alternativas consideradas

- **semantic-release a cada merge na `main`:** automatiza tudo, mas tira o PR de release, que é onde o dono decide quando sai uma versão e o portão de produção (ADR-010).
- **Tag manual:** sem automação, a versão depende de alguém lembrar a regra, e o número pode não refletir o que mudou.
- **changesets:** pensado para publicar vários pacotes no npm; aqui os pacotes são privados e sobem juntos.

## Consequências

- **Ganhamos:** a versão diz o que mudou, sem decisão manual; tag, Release e deploy de produção saem do mesmo merge; o histórico de versões fica nas tags e nos Releases.
- **Pagamos:** um commit de versão na `develop` a cada release; commit com tipo errado gera versão errada (o hook confere o formato, não o tipo).
- **Rever quando:** os pacotes do monorepo precisarem de versões independentes.
- **Regra no código:** `scripts/versao.mjs`, `.github/workflows/release.yml`, "7. Versões e releases" no `AGENTS.md` (na issue de implementação).
