# Interface (UX/UI)

O que é uma boa tela no Elos. Quem segue a ordem de trabalho é a skill `desenhar-interface`; aqui fica o critério.

## Quem usa

| Perfil      | Situação de uso                                                     | O que importa                              |
| ----------- | ------------------------------------------------------------------- | ------------------------------------------ |
| Instituição | Celular (PWA), entre outras tarefas, com prazo para responder        | Ver o que vence primeiro e decidir rápido  |
| Doador      | Celular ou computador do estabelecimento, no meio do expediente      | Publicar a oferta em poucos passos         |
| Admin       | Computador                                                           | Comparar e decidir com segurança           |

Instituição e doador: a tela nasce em 360 px. Admin: nasce no computador, mas não quebra no celular.

## Princípios

1. **Uma ação principal por tela.** Um só botão cheio (`default`); as demais são `outline` ou `ghost`.
2. **O que pede resposta vem primeiro.** Prazo e pendência antes de número e histórico.
3. **As palavras do domínio.** Os termos do vocabulário do `AGENTS.md`, sempre os mesmos. Nada de jargão técnico nem número de ADR.
4. **Botão diz o que faz.** "Aceitar proposta", não "Confirmar" ou "OK".
5. **Erro diz o que fazer.** O que aconteceu, e o próximo passo, perto de onde aconteceu. O que a pessoa digitou não se perde.
6. **Vazio ensina.** Lista vazia explica o que aparecerá ali e oferece a ação que a preenche.
7. **Ação sem volta confirma.** O diálogo diz a consequência e o botão repete o verbo.
8. **A cor reforça, nunca informa sozinha.** Situação tem sempre texto.

## Visual

- **Tema:** tokens de `apps/web/src/index.css`, iguais à página Fundamentos do protótipo. Nunca `#hex`, `oklch()` ou cor da paleta do Tailwind (`green-600`) numa tela do app.
- **Situações:** `sucesso`, `alerta`, `info` e `destructive`, com o fundo `-suave`, pelo componente `Situacao`. O mesmo estado tem a mesma cor em todas as telas.
- **Destaque:** o bloco verde-escuro (`Destaque`, botão `destaque`) é só para o que espera uma ação da pessoa; sem pendência, não aparece.
- **Hierarquia:** um título por tela; no máximo quatro tamanhos de texto; peso e espaço antes de cor e borda.
- **Espaço:** o que é relacionado fica perto. Cartão só agrupa; não ponha cartão dentro de cartão.
- **Números:** com unidade, e alinhados à direita quando comparados em coluna.
- **Páginas de apresentação** (landing): podem ter cor, letra e ilustração próprias, aprovadas pelo dono.

## Checklist

**Uso**

- [ ] Em cinco segundos dá para dizer o que a tela é e o que fazer nela
- [ ] A ação principal aparece sem rolar, no celular
- [ ] Carregando, vazio, erro e cheio existem, e cada um diz o próximo passo
- [ ] Depois de agir, a pessoa vê que deu certo e onde está
- [ ] Formulário: rótulo visível, teclado certo no celular (`type`, `inputMode`), erro junto do campo

**Tamanhos**

- [ ] 360, 768 e 1440 px sem rolagem lateral da página
- [ ] Nome, endereço e texto longos quebram sem empurrar nem cortar o resto
- [ ] No celular, a ação principal tem 44 px de altura; qualquer outro alvo, pelo menos 24 px
- [ ] Nada importante aparece só ao passar o mouse

**Acessibilidade** (WCAG 2.2 AA)

- [ ] Tudo funciona só com o teclado, na ordem visual, com o foco sempre visível
- [ ] Contraste de 4,5:1 no texto e 3:1 em texto grande, ícones e bordas de campo, nos dois temas
- [ ] Botão só com ícone tem nome acessível; imagem tem `alt` ou é marcada como decorativa
- [ ] Títulos em ordem (`h1`, `h2`...), um `h1` por página
- [ ] Mensagem que aparece sozinha é anunciada (`role="alert"` ou `aria-live`)
- [ ] Animação respeita `prefers-reduced-motion`

**Anonimato** (ADR-008)

- [ ] Nada na tela, inclusive foto, mapa, `alt`, título da aba e URL, identifica a outra parte, fora das exceções do ADR-018

## Conferência visual

O jsdom dos testes não mede layout. `pnpm telas` (ADR-035) sobe o web com a api simulada, autentica os três perfis e captura cada tela em 360, 768 e 1440 px. As imagens ficam em `<temporária>/elos-telas/<largura>/<perfil>/<tela>.png`, e o comando imprime a pasta no fim (`ELOS_TELAS_SAIDA` troca o destino). Ele falha com código 1 quando uma tela tem rolagem lateral em 360 px.

- As telas e os dados fictícios ficam em `scripts/telas.mjs`: tela nova entra ali no mesmo PR, com os endpoints que ela usa na api simulada. Rota sem resposta aparece no aviso do comando.
- O comando não compara imagens nem roda no CI: alguém olha as capturas e percorre o checklist acima.

## Gostos do dono

Uma linha por proposta escolhida ou recusada, com o motivo que o dono deu. Serve para a próxima proposta partir mais perto. Sem motivo, escreva "não dito".

| Data       | Tela            | Proposta                                                    | Resultado          | Motivo   |
| ---------- | --------------- | ----------------------------------------------------------- | ------------------ | -------- |
| 2026-12-10 | Página inicial | Primeira versão (SPEC-029): tema verde do app | Não gostou | Estilo com "cara de IA"; quer algo mais autêntico, natural e que converse com a proposta |
| 2026-12-11 | Página inicial | Gôndola: prateleira, etiqueta de preço e cupom | Recusada | Muito de supermercado; a proposta do Elos passa disso |
| 2026-12-11 | Página inicial | Desenho de uma linha só; conversa entre quem tem e quem precisa | Recusadas | Mais cara de apresentação do que de landing page |
| 2026-12-11 | Página inicial | A mesma doação nas telas de quem doa e de quem recebe (SPEC-030) | Escolhida | "Gostei da nova versão" |
| 2026-12-11 | Página inicial | Crédito acadêmico no rodapé | Ajustado | Centralizado e em tamanho menor |
| 2026-12-11 | Telas internas | A: pendências primeiro; B: jornada da doação; C: quadro por situação (#285) | A escolhida | Não dito |
