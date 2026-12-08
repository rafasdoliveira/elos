# ADR-007 · Deixar os agentes fazerem commit, push, PR e mover o quadro

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** ADR-003, ADR-005, ADR-006

## Contexto

O template bloqueava o `git push` e pedia confirmação para o commit e para todo `gh` que cria ou altera algo. No fim de cada tarefa o agente entregava os comandos para a pessoa rodar, e o quadro do GitHub Projects ficava parado, porque ninguém movia os cards. As convenções que importam (mensagem, branch, segredos, título e destino do PR) já são conferidas por hook e por CI (ADR-005), independentemente de quem faz o commit ou o push.

## Decisão

- O agente faz o commit ao fim de cada passo com a verificação verde, sem esperar pedido; faz o push da branch e abre o PR para a `develop` (`gh pr create`, `gh pr ready`), e cria, comenta e edita issues e HUs.
- O agente move as issues no quadro e preenche os campos delas (prioridade, tamanho, iteração, datas) com `node scripts/quadro.mjs`. A prioridade vem do dono; o tamanho é estimado pelo agente. O projeto, as colunas e os campos ficam em `.github/quadro.json`.
- Continuam proibidos: push direto na `main`, force push, remoção de branch remota, `git reset --hard`, `git clean` e remoção recursiva. O hook `pre-push` recusa push na `main` e a remoção da `develop` e da `main`, também fora das ferramentas de IA.
- Continuam pedindo confirmação: merge e fechamento de PR, fechamento de issue, labels, releases, workflows, configuração do repositório e edição de `.github/` e `.githooks/`. O merge é sempre do dono.

## Alternativas consideradas

- **Manter o push com o usuário:** mais controle, mas cada tarefa para no fim esperando uma pessoa, e o quadro continua parado.
- **Liberar push em qualquer branch, inclusive a `main`:** tira a última barreira antes da produção; a `main` só recebe o PR da `develop` ou de `hotfix/*`.
- **Mover o quadro por workflow do GitHub Actions:** o `GITHUB_TOKEN` não alcança um Project de usuário, e exigiria um token pessoal guardado como segredo do repositório.

## Consequências

- **Ganhamos:** a tarefa termina com o PR aberto e o card no lugar certo; a revisão humana se concentra no PR e no merge.
- **Pagamos:** um commit ou PR errado chega ao GitHub sem passar por alguém antes; as regras de push das ferramentas conferem o texto do comando, e só o hook barra um `git push` sem argumentos estando na `main`, por isso o `node scripts/configurar.mjs` é obrigatório em todo clone. O `gh` precisa do escopo `project`.
- **Rever quando:** a `develop` e a `main` tiverem proteção de branch no GitHub que torne o hook redundante, ou um PR errado de agente chegar ao merge.
- **Regra no código:** `.claude/settings.json`, `.codex/rules/default.rules`, `.gemini/policies/project.toml` e `.gemini/settings.json`; `conferirPush` em `scripts/convencoes-git.mjs` e `.githooks/pre-push`; `scripts/quadro.mjs` e `.github/quadro.json`; "Fluxo de trabalho" do `AGENTS.md` e as skills `implementar-mudanca` e `implementar-spec`.
