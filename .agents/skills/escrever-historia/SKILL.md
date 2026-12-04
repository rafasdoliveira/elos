---
name: escrever-historia
description: Escreve uma história de usuário (HU) como issue do GitHub com a label historia e a coloca no quadro do projeto, antes de qualquer spec. Use quando pedirem uma HU, uma história de usuário, uma nova funcionalidade ou necessidade de quem usa, ou quando alguém pedir uma spec e ainda não houver HU para ela.
---

# Escrever história de usuário

A HU diz **quem** precisa de **o quê** e **para quê**, em linguagem de negócio. Ela vem antes da spec: a spec nasce de uma HU e detalha as regras dela em critérios `CA-N` (ADR-006). A HU é uma issue, para aparecer no quadro e acompanhar a entrega do começo ao fim.

## Entradas

- O pedido (texto, conversa, trecho da especificação do cliente) e o perfil de quem usa.

## 1. Entender

1. Leia o pedido inteiro e o `docs/agentes/estado-atual.md` do assunto.
2. Procure uma HU que já cubra o pedido: `gh issue list --state all --label historia --search "<palavras-chave>"`. Se existir, use-a (ou proponha acrescentar critérios a ela) em vez de criar outra.
3. Se o pedido não diz quem usa nem o benefício, pergunte antes de escrever. Detalhes de regra não bloqueiam a HU: eles vão para a spec.
4. Se o dono não disse a prioridade (P0 urgente, P1 próxima, P2 quando der), pergunte junto. Prioridade não é decisão do agente.

## 2. Escrever

Monte o corpo no modelo `.github/ISSUE_TEMPLATE/historia.yml`:

```markdown
## História

Como <perfil>, quero <ação>, para <benefício>.

## Contexto

<como se sabe que a necessidade existe e o que existe hoje>

## Critérios de aceite

- [ ] <o que quem usa consegue fazer, em linguagem de negócio>

## Fora do escopo

- <o que parece fazer parte e não entra>
```

- Um perfil e um benefício por HU. Dois perfis com necessidades diferentes são duas HUs.
- Critérios de aceite do ponto de vista de quem usa ("vejo o total do pedido antes de pagar"), sem tela, endpoint ou tabela: isso é da spec.
- HU grande demais para uma spec só pode gerar várias specs; diga isso no Contexto.

## 3. Criar e pôr no quadro

1. Grave o corpo num arquivo temporário fora do repositório e crie a issue:
   `gh issue create --title "historia: <resumo>" --label "historia,agent" --body-file <arquivo>`
2. Ponha a HU no quadro, na coluna "a fazer", com a prioridade do dono e o tamanho estimado pela quantidade de critérios (régua em "Quadro" no `AGENTS.md`): `node scripts/quadro.mjs mover <N> a-fazer --prioridade <P> --tamanho <T>`. Se o dono informou prazo ou estimativa, acrescente `--entrega <AAAA-MM-DD>` e `--estimativa <número>`.

## Saída

O número e o link da HU, a frase da história, os critérios, a prioridade e o tamanho no quadro, e o próximo passo: escrever a spec com a skill `escrever-spec`, que move a HU para "em andamento".
