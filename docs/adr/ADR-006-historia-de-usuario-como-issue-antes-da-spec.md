# ADR-006 · Registrar a história de usuário como issue no quadro antes da spec

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** ADR-004, ADR-007

## Contexto

A spec traduz um pedido direto em critérios `CA-N`, mas o pedido não fica registrado em lugar nenhum: a necessidade de quem usa (quem, o quê, para quê) se perde entre a conversa e a spec, e o quadro do projeto só vê a entrega quando a issue da implementação aparece, depois do merge da spec. O ADR-004 já previa rever o fluxo "quando a equipe preferir abrir a issue antes da spec ou usar um Project para o estado das specs".

## Decisão

- Toda spec nasce de uma história de usuário (HU). A HU é uma issue com a label `historia`, título `historia: <resumo>`, no modelo `.github/ISSUE_TEMPLATE/historia.yml`: "Como <perfil>, quero <ação>, para <benefício>", contexto, critérios de aceite em linguagem de negócio e fora do escopo. A skill `escrever-historia` a escreve e a põe no quadro.
- A spec cita a HU no campo **HU** (`#<N>`) e cobre todos os critérios dela, ou diz no "Fora de escopo" por que não cobre. O PR da spec leva `Refs #<HU>`.
- O workflow `issues-das-specs.yml` não cria a issue da implementação de spec sem HU, e liga a issue criada como sub-issue da HU. O PR da última spec da HU leva `Closes #<HU>`.
- No quadro, a HU entra em "a fazer", passa a "em andamento" quando a spec começa e vai para "concluído" quando fecha.

## Alternativas consideradas

- **HU como arquivo em `docs/historias/`:** versionada com o código como as specs, mas não aparece no quadro, e a entrega só ficaria visível com a issue da implementação.
- **Arquivo e issue espelho:** rastreável dos dois lados, mas o mesmo texto em dois lugares acaba divergindo.
- **Critérios de negócio dentro da spec, sem HU:** menos um artefato, mas mistura a necessidade com as regras e não dá um card ao pedido antes da spec.

## Consequências

- **Ganhamos:** o pedido vira um card desde o começo, e o quadro mostra HU → spec → implementação; a spec tem uma origem verificável, e a issue da implementação fica pendurada na HU.
- **Pagamos:** uma issue a mais por funcionalidade; o texto da HU fica no GitHub, fora do histórico do repositório; o workflow recusa spec aprovada sem HU.
- **Rever quando:** o projeto trocar o GitHub Projects por outra ferramenta de gestão, ou as HUs precisarem ser versionadas junto com o código.
- **Regra no código:** `.github/ISSUE_TEMPLATE/historia.yml`, label `historia` em `.github/labels.json`, campo **HU** em `docs/modelos/spec.md`, `lerSpec` e `avaliarSpecs` em `scripts/issues-das-specs.mjs`, skills `escrever-historia`, `escrever-spec`, `revisar-spec` e `implementar-spec`, "Specs e decisões" no `AGENTS.md`.
