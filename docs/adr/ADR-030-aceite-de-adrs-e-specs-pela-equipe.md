# ADR-030 · Aceitar ADRs e aprovar specs por um membro da equipe que não seja o autor

- **Situação:** aceita; a regra "que não seja o autor" foi substituída pelo ADR-031
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Proposta por:** @rafasdoliveira
- **Aceita por:** @rafasdoliveira, 2026-12-05 (pela regra anterior, em que só o dono aceitava)
- **Relacionadas:** #68, #66, ADR-001, ADR-004, ADR-007

## Contexto

Até aqui só o dono aceitava ADRs e aprovava specs (`AGENTS.md`, `docs/README.md` e as skills `registrar-decisao`, `revisar-spec` e `escrever-spec`). A equipe passou a propor decisões e specs. O AMorlin, por exemplo, propôs os ADR-026 a 029 (#42) e abriu a #66 para aceitá-los. Com um só aprovador, tudo espera o dono. Se qualquer pessoa pudesse aceitar, alguém poderia propor e aceitar sozinho. O repositório é privado no plano gratuito, sem proteção de branch (ADR-010), então o GitHub não consegue exigir aprovação: a regra é de convenção, conferida pelo agente e na revisão. O dono decidiu que a equipe aceita ADRs e aprova specs, com o aceite de um membro que não seja o autor.

## Decisão

**Quem aceita e aprova**

- Os membros da equipe são listados em `docs/README.md`, seção "Equipe", com o login do GitHub:

  | Pessoa                       | Login            |
  | ---------------------------- | ---------------- |
  | Rafael Oliveira (dono)       | @rafasdoliveira  |
  | Alexander Morlin             | @AMorlin         |
  | Daniel Azevedo               | @daniazevedo7    |
  | Dheyme Sena                  | @Dheyme          |

- Entrar ou sair da lista é decisão do dono, num PR que muda só essa seção.

**Regra**

- Um ADR passa a "aceita", ou uma spec passa a "aprovada", com o aceite de **um** membro da equipe que **não seja o autor**.
- O **autor** é quem propôs o documento, registrado no campo **Proposta por** (ADR) ou **Autor** (spec). Quando o documento é escrito por um agente de IA, o autor é a pessoa que pediu ao agente: o login do `gh` da sessão.
- Recusar segue a mesma regra. O ADR recusado vira "descartada" e a spec volta para "rascunho", sempre com o motivo no PR.

**Como o aceite é dado e registrado**

O aceite pode ser dado de duas formas:

- uma revisão **Approve** no PR do ADR ou da spec, feita por um membro que não é o autor;
- o membro pede ao agente que aceite. O agente confere o login com `gh api user --jq .login`, e só aceita se o login estiver na lista e for diferente do autor.

Feito o aceite, o agente:

- muda a **Situação** no documento e no índice;
- preenche **Aceita por** (ADR) ou **Aprovada por** (spec) com o login e a data;
- faz o commit `docs(#N): aceita o adr-NNN` ou `docs(spec-NNN): aprova a spec`.

Agente de IA continua sem aceitar nem aprovar por conta própria.

**O que não muda**

- O merge de PR continua sendo do dono (ADR-007).
- A prioridade das HUs continua sendo do dono.
- Os ADRs já aceitos ficam como estão, com "Decisores: dono do projeto".

## Alternativas consideradas

- **Só o dono (como antes):** uma pessoa decide tudo, mas vira gargalo, e quem propõe fica esperando.
- **Qualquer membro, inclusive o autor:** mais rápido, mas permite propor e aceitar sem nenhuma segunda opinião.
- **Dois membros:** mais seguro, mas lento numa equipe de quatro, e a maioria das decisões é de escopo de um módulo.
- **Exigir aprovação pelo GitHub (proteção de branch ou CODEOWNERS obrigatório):** o GitHub garantiria a regra, mas não está disponível em repositório privado no plano gratuito.

## Consequências

- **Ganhamos:**
  - decisões e specs andam sem depender só do dono;
  - toda decisão tem pelo menos duas pessoas: quem propõe e quem aceita;
  - o aceite fica registrado no próprio documento, com o login e a data.
- **Pagamos:**
  - a regra depende de convenção: um membro pode editar a situação à mão, e só a revisão do PR pega isso;
  - o dono pode não ver uma decisão aceita antes do merge, que continua com ele, e esse passa a ser o momento de reabrir a discussão;
  - mais dois campos nos modelos de ADR e de spec.
- **Rever quando:**
  - o repositório tiver proteção de branch (passar a exigir a aprovação pelo GitHub);
  - a equipe mudar de tamanho;
  - alguma decisão aceita for revertida por falta de discussão (pode ser preciso exigir dois aceites).
- **Regra no código:**
  - seção "Equipe" e passo "Aprovar" do `docs/README.md`;
  - modelos `docs/modelos/adr.md` e `docs/modelos/spec.md`;
  - "Specs e decisões" e "Não faça" do `AGENTS.md`;
  - skills `registrar-decisao`, `revisar-spec` e `escrever-spec`.
