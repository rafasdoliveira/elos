# Estado atual

O que está em transição, pendente ou diferente do combinado, por assunto. Leia o item do assunto antes de começar uma tarefa nele (AGENTS.md, "Referências").

Regras deste arquivo:

- Curto: uma a três linhas por item, apontando para a spec, o ADR ou a issue em vez de repetir o conteúdo
- Só o que o código não mostra sozinho: mock no lugar de endpoint que ainda não existe, regra que difere da especificação, migração pela metade
- Item resolvido sai daqui no mesmo PR que o resolve

## Projeto

- Só o esqueleto do monorepo existe (#7, ADR-009): o módulo `saude` na api e no web, sem nenhum módulo de domínio nem model no `schema.prisma`. Os módulos nascem das HUs e specs.
- Sem autenticação: nenhuma rota pode expor dado de doador ou instituição até a spec de cadastro e acesso definir quem vê o quê.
- Sem deploy nem ambiente compartilhado: só desenvolvimento local (`pnpm dev` + `pnpm banco`) e o CI.

## Medicamentos

- As regras de validade, armazenamento, procedência e categorias permitidas não foram definidas. A categoria medicamentos fica bloqueada até uma spec que cite a norma sanitária (ex.: RDC da Anvisa) ser aprovada; HU de medicamentos pode ser escrita, mas a spec dela leva essa pendência em "Riscos e perguntas".

## Conexão entre ofertas e necessidades

- O critério de "distribuição justa e eficiente" não foi definido (prioridade da necessidade, distância, validade, rodízio entre instituições...). Vira spec própria; até lá, nenhuma conexão automática é implementada.

## Anonimato

- Como a doação chega à instituição sem revelar as identidades (entrega intermediada, ponto de coleta, revelação mínima após a conexão) está em aberto no ADR-008.
