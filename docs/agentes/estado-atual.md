# Estado atual

O que está em transição, pendente ou diferente do combinado, por assunto. Leia o item do assunto antes de começar uma tarefa nele (AGENTS.md, "Referências").

Regras deste arquivo:

- Curto: uma a três linhas por item, apontando para a spec, o ADR ou a issue em vez de repetir o conteúdo
- Só o que o código não mostra sozinho: mock no lugar de endpoint que ainda não existe, regra que difere da especificação, migração pela metade
- Item resolvido sai daqui no mesmo PR que o resolve

## Projeto

- Ainda sem código: a stack, os comandos e a estrutura não foram escolhidos (trechos `PREENCHER` do `AGENTS.md`). Sem eles, nenhuma tarefa de código passa pela verificação do "Fluxo de trabalho".

## Medicamentos

- As regras de validade, armazenamento, procedência e categorias permitidas não foram definidas. A categoria medicamentos fica bloqueada até uma spec que cite a norma sanitária (ex.: RDC da Anvisa) ser aprovada; HU de medicamentos pode ser escrita, mas a spec dela leva essa pendência em "Riscos e perguntas".

## Conexão entre ofertas e necessidades

- O critério de "distribuição justa e eficiente" não foi definido (prioridade da necessidade, distância, validade, rodízio entre instituições...). Vira spec própria; até lá, nenhuma conexão automática é implementada.

## Anonimato

- Como a doação chega à instituição sem revelar as identidades (entrega intermediada, ponto de coleta, revelação mínima após a conexão) está em aberto no ADR-008.
