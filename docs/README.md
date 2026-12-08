# Documentação

| Pasta          | O que guarda                                                                      | Modelo                  |
| -------------- | --------------------------------------------------------------------------------- | ----------------------- |
| `specs/`       | **O que** uma funcionalidade faz: problema, critérios de aceite (`CA-N`) e escopo | `modelos/spec.md`       |
| —              | **Quem** precisa de quê, e para quê: a história de usuário (HU) é uma issue com a label `historia`, no quadro | `modelos/historia.md` (formulário `.github/ISSUE_TEMPLATE/historia.yml`) |
| `arquitetura/` | **Como** o sistema é montado: diagramas C4 de contexto, containers e componentes  | `modelos/c4.md`         |
| `adr/`         | **Por que** o sistema é construído de um jeito: decisões, alternativas e custos   | `modelos/adr.md`        |
| `prototipo.md` | **Como** as telas se parecem: link e mapa do protótipo navegável no Figma          | —                       |
| `postmortems/` | **O que** falhou, a causa e onde corrigir                                         | `modelos/postmortem.md` |
| `agentes/`     | Apoio aos agentes de IA: estado atual, mapa do código e ferramentas               | —                       |
| `modelos/`     | Modelos dos documentos acima, inclusive o corpo da HU                             | —                       |

As regras do dia a dia (estrutura, convenções, testes, fluxo de issue e PR) ficam no [`AGENTS.md`](../AGENTS.md).

## Fluxo de uma funcionalidade com spec

0. **História.** Com a skill `escrever-historia`, a necessidade vira uma issue com a label `historia` ("Como <perfil>, quero <ação>, para <benefício>" e critérios em linguagem de negócio), posta no quadro em "a fazer" (ADR-006). Uma HU pode gerar mais de uma spec.
1. **Escrever.** A spec nasce da HU e cita o número dela no campo **HU**; ao começar, a HU vai para "em andamento" no quadro. Com a skill `escrever-spec`, ou copiando `modelos/spec.md` para `specs/SPEC-NNN-<slug>.md` com o próximo número livre (índice em `specs/README.md`). Começa com **Situação: rascunho**. A spec traduz o pedido em critérios verificáveis e diz o que os contratos (API, integrações) ainda não permitem.
2. **Revisar.** Rode a skill `revisar-spec`. Corrija os bloqueantes até o veredito ser "pronta para aprovar". O agente abre o PR da spec como rascunho, só de `docs/`: branch `spec/NNN-<slug>`, título `docs(spec-NNN): <descrição>` e `Refs #<HU>` no corpo (ADR-004). A revisão do PR é a revisão da spec.
3. **Aprovar.** Qualquer membro da [equipe](#equipe), inclusive o autor, aprova com o veredito "pronta para aprovar", pela revisão **Approve** no PR ou pedindo ao agente (ADR-030, ADR-031); agente de IA não muda a situação por conta própria. Com a aprovação, a **Situação** passa a "aprovada", o campo **Aprovada por** recebe o login e a data, o PR sai de rascunho e o dono faz o merge.
4. **Issue e branch.** Com o merge, o workflow `issues-das-specs.yml` cria a issue (`feat: <título da spec>` ou `fix: ...`, com o link da spec e da HU, os `CA-N` como checklist e o "Fora de escopo") e a liga como sub-issue da HU. Se ele não puder (ex.: **Tipo** diferente de `feat` ou `fix`, ou campo **HU** vazio), o motivo fica no log da execução. A skill `implementar-spec` acha a issue, move-a para "em andamento" no quadro, cria a branch `<N>-<slug>` e preenche o campo **Issue** no primeiro commit dela (`docs(#N): liga a SPEC-NNN à issue`).
5. **Implementar.** Com a skill `implementar-spec`: cada `CA-N` ganha um teste escrito antes do código, com o código do critério no nome (`CA-2 · recusa período acima de 31 dias`).
6. **Fechar.** A spec passa a "implementada" e ganha a seção `## Implementação` com a tabela critério × teste. O agente `revisor-codigo` confere o diff contra a spec e os ADRs, e o agente faz o commit, o push e abre o PR com `Closes #<N>` (e `Closes #<HU>` na última spec da HU). Com o merge, as issues fecham e vão para "concluído" no quadro (ADR-007).

Tarefa pequena (ajuste de texto, bug de causa óbvia, refatoração) não precisa de spec: segue o fluxo normal do `AGENTS.md`, com a issue e a skill `implementar-mudanca`.

## Quando atualizar a arquitetura

Mudança que cria, remove ou troca um container, um sistema externo ou uma relação entre eles atualiza o diagrama C4 do nível certo em `arquitetura/`, no mesmo PR do código. Container com regra de negócio que não se vê pelas pastas ganha um diagrama de componentes (nível 3). Níveis, regras e índice em [`arquitetura/README.md`](arquitetura/README.md).

## Quando escrever um ADR

Decisão que afeta mais de uma parte do sistema, depende de outro time ou sistema, contraria um requisito ou seria cara de reverter vira ADR, no mesmo PR do código (skill `registrar-decisao`). ADR aceito não é reescrito: se a decisão mudar, crie outro e marque o antigo como "substituída por ADR-NNN". Índice em `adr/README.md`.

## Equipe

Quem aceita ADRs e aprova specs (ADR-030, ADR-031). Basta um membro, que pode ser o próprio autor, sem esperar a leitura de outro colega; para o ADR, o aceite vale como para a spec, e o campo é **Aceita por**. O agente confere quem pediu com `gh api user --jq .login`. Entrar ou sair desta lista é decisão do dono.

| Pessoa | Login |
| --- | --- |
| Rafael Oliveira (dono) | @rafasdoliveira |
| Alexander Morlin | @AMorlin |
| Daniel Azevedo | @daniazevedo7 |
| Dheyme Sena | @Dheyme |

O merge de PR e a prioridade das HUs continuam sendo do dono.

## Quando escrever um postmortem

Falha que chegou a quem usa o sistema (em qualquer ambiente compartilhado) ou que demorou a ser entendida. Sem culpados, dados pessoais nem passo a passo de exploração.
