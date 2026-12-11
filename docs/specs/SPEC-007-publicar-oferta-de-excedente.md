# SPEC-007 · Publicar oferta de excedente

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #50
- **Issue:** #139
- **Tipo:** feat
- **Área:** api, web e contratos, módulo `ofertas` (novo); usa o cadastro do doador (SPEC-001 e SPEC-003)
- **Origem:** HU #50 e protótipo (#42), telas 3.2 e 5.7, e os ajustes D2 e D3
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-018, ADR-019, ADR-020

## Problema

O estabelecimento doador aprovado (SPEC-003) consegue entrar no Elos, mas ainda não tem como dizer o que tem para doar. O excedente perecível se perde enquanto isso, e a conexão por pontuação (ADR-019) não tem ofertas para ligar às necessidades das instituições (SPEC-006). Para a entrega ser possível depois, o ADR-018 pede peso e dimensões de cada item e manda os refrigerados só por retirada.

## Quem usa

- **Responsável pelo estabelecimento doador** (perfil `empresa`, conta aprovada), no computador ou no celular, quando sobra produto. Publica em poucos minutos, muitas vezes perto do fim do expediente.
- **Instituições** nunca veem esta tela nem os dados do doador. A oferta só chega a elas pela proposta, anônima (ADR-008 e ADR-019), em outra spec.
- **Admin** não usa esta tela.

## Contratos e integrações

Os endpoints nascem com esta spec, com `@Perfis('empresa')`, e os schemas ficam em `packages/contratos/src/ofertas.ts`. A regra do veículo também fica em `@elos/contratos`, numa função pura que o web usa na prévia, a api usa ao gravar e o serviço de entregas (ADR-018, planejado) reaproveita.

| Método | Caminho        | Uso               |
| ------ | -------------- | ----------------- |
| POST   | `/api/ofertas` | Publicar a oferta |

A oferta é retirada no endereço do cadastro do doador (SPEC-001), que não é pedido de novo nem mostrado à instituição nesta spec.

**Categorias** (sem campo de frente, ajuste D2): "Alimentos", "Produtos de higiene", "Materiais de limpeza", "Outros" e "Medicamentos" (fechada, ADR-020).

**Veículo da entrega** (decidido em 2026-12-08 com @daniazevedo7). Somando todos os itens, o peso total é a soma de quantidade × peso da unidade, e o volume total é a soma de quantidade × comprimento × largura × altura, em litros:

| Modo            | Quando                                                       |
| --------------- | ------------------------------------------------------------ |
| Só retirada     | Algum item refrigerado, ou peso acima de 150 kg, ou volume acima de 500 litros |
| Moto            | Peso total até 20 kg e volume total até 60 litros            |
| Carro           | Os demais casos                                              |

## Critérios de aceite

**Publicar (telas 3.2 e 5.7, "Nova oferta")**

- **CA-1** · Dado um doador aprovado, quando ele abre `/doador/ofertas/nova`, preenche "Produto" com "Pão francês", escolhe a categoria "Alimentos", a validade de amanhã e um item com quantidade 10, peso da unidade 0,5 kg e embalagem de 30 × 20 × 10 cm, e clica em "Publicar oferta", então a api responde 201, a oferta fica `disponivel` com o modo "moto" gravado, e o web leva a `/doador` com o aviso "Oferta publicada.".
- **CA-2** · Dado o formulário, quando o doador clica em "Adicionar item", então aparece um novo item com os campos "Quantidade", "Peso da unidade (kg)", "Comprimento (cm)", "Largura (cm)", "Altura (cm)" e as caixas "Frágil" e "Refrigerado"; com mais de um item, cada um tem o botão "Remover item".
- **CA-3** · Dado o formulário com um item, quando o doador olha os itens, então o único item não tem "Remover item": a oferta tem de 1 a 20 itens, e um `POST /api/ofertas` sem itens ou com mais de 20 responde 400.

**Prévia do veículo (ADR-018)**

- **CA-4** · Dado os itens preenchidos com peso total até 20 kg e volume total até 60 litros, sem item refrigerado, quando o doador olha o formulário, então vê "Entrega de moto", antes de publicar.
- **CA-5** · Dado os itens com peso total acima de 20 kg ou volume acima de 60 litros, até 150 kg e 500 litros, sem item refrigerado, quando o doador olha o formulário, então vê "Entrega de carro".
- **CA-6** · Dado os itens com peso total acima de 150 kg ou volume acima de 500 litros, quando o doador olha o formulário, então vê "Só retirada: a oferta passa do limite de entrega." e, ao publicar, a oferta grava o modo "retirada".
- **CA-7** · Dado um item com "Refrigerado" marcado, quando o doador olha o formulário, então vê "Só retirada: itens refrigerados não vão por entrega." e, ao publicar, a oferta grava o modo "retirada", qualquer que seja o peso.
- **CA-8** · Dado um `POST /api/ofertas` com um modo diferente do que a regra calcula, quando a api recebe, então grava o modo calculado por ela, e não o enviado.
- **CA-9** · Dado itens nos limites exatos de 20 kg e 60 litros, e de 150 kg e 500 litros, quando se calcula o modo, então o resultado é "moto" e "carro", respectivamente.

**Validade**

- **CA-10** · Dado a validade igual a hoje ou anterior, no horário de Fortaleza (`America/Fortaleza`), quando o doador publica, então o campo mostra "A validade precisa ser a partir de amanhã. Produtos que vencem hoje não podem ser doados pelo Elos." e nada é enviado; um `POST /api/ofertas` com essa validade responde 400 com a mesma mensagem.
- **CA-11** · Dado a validade de amanhã no horário de Fortaleza, quando o doador publica, então a oferta é aceita.

> Revisão de 2026-12-10 (#269): a validade de hoje passou a ser recusada. Antes, o CA-10 recusava só a anterior a hoje, e o CA-11 aceitava a de hoje. Uma oferta publicada no fim do dia vencia antes que a conexão, o prazo da proposta e a entrega terminassem. A expiração das ofertas já publicadas não muda: a de hoje continua valendo até o fim do dia.

**Categoria e condições**

- **CA-12** · Dado a lista "Categoria", quando o doador a abre, então vê "Alimentos", "Produtos de higiene", "Materiais de limpeza" e "Outros", e "Medicamentos" desabilitada com "Em breve: medicamentos dependem de regra sanitária própria."; não há campo de frente.
- **CA-13** · Dado um `POST /api/ofertas` com a categoria "medicamentos", quando a api recebe, então responde 422 com "Esta categoria ainda não está aberta." e nada é gravado (ADR-020).
- **CA-14** · Dado o campo opcional "Condições", quando o doador o vê, então ele tem a legenda "Não escreva o nome do estabelecimento, telefone, e-mail ou endereço: a instituição não sabe quem doou.".
- **CA-15** · Dado o formulário sem "Produto", sem categoria, sem validade ou com um item sem quantidade, peso ou alguma dimensão, quando o doador clica em "Publicar oferta", então o campo com problema mostra "Campo obrigatório." e nada é enviado; a api valida com o mesmo schema e responde 400.
- **CA-16** · Dado quantidade, peso ou dimensão zero ou negativa, "Produto" com mais de 120 caracteres ou "Condições" com mais de 500, quando o doador envia, então o campo mostra "Informe um valor maior que zero.", "Use até 120 caracteres." ou "Use até 500 caracteres.", e a api responde 400.

**Permissões e dados**

- **CA-17** · Dado uma sessão de instituição ou de admin, quando ela chama `POST /api/ofertas`, então a api responde 403; sem sessão, responde 401.
- **CA-18** · Dado uma oferta publicada, quando a api grava, então o log registra pelo `RegistroDeAcoes` a ação `oferta.publicada`, com o id opaco e o perfil da conta, sem o produto nem as condições.
- **CA-19** · Dado uma oferta publicada, quando a api responde, então o corpo traz só o id opaco (UUID) da oferta e o modo, sem dados do doador.
- **CA-20** · Dado uma tela de 360 px de largura, quando o doador abre "Nova oferta" com dois itens, então o conteúdo fica em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- Listar e acompanhar as ofertas publicadas: HU #51.
- Editar ou cancelar a oferta; editar depois de conectada (fora do escopo da HU).
- Foto do produto (fora do escopo da HU).
- Conectar a oferta a uma necessidade e cotar a entrega: specs das conexões e do serviço de entregas (ADR-018 e ADR-019).
- Bloquear telefone, e-mail ou nome no texto de "Condições": a HU pede só o aviso (CA-14). O bloqueio do ADR-018 vale para as mensagens da retirada.
- Abrir a categoria "Medicamentos" e os campos de lote: spec de medicamentos (ADR-020).
- Opção "Aceito retirada no local": a retirada é sempre possível (ajuste D3).

## Riscos e perguntas

- **Limites do veículo.** Decididos em 2026-12-08 com @daniazevedo7: moto até 20 kg e 60 litros; carro até 150 kg e 500 litros. O ADR-018 diz que os limites ficam em configuração. Aqui eles ficam na função de `@elos/contratos`, para a prévia do web e a api darem o mesmo resultado. Não bloqueia nenhum `CA-N`.
- **Item frágil.** É gravado, mas não muda o modo nesta spec. Se a equipe quiser frágil só de carro, o CA-4 muda. Não bloqueia o `CA-1`.
- **Validade única.** A oferta tem uma validade, a do item que vence primeiro. Validade por item fica de fora. Não bloqueia nenhum `CA-N`.
- **Textos das telas.** Falta conferir com as telas 3.2 e 5.7 do Figma. Bloqueia só os textos, não o comportamento.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `139-publicar-oferta-de-excedente`, issue #139.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-2 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-3 | `packages/contratos/src/ofertas.test.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-4 | `packages/contratos/src/ofertas.test.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-5 | `packages/contratos/src/ofertas.test.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-6 | `packages/contratos/src/ofertas.test.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-7 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-8 | `packages/contratos/src/ofertas.test.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-9 | `packages/contratos/src/ofertas.test.ts` | ✅ |
| CA-10 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-11 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-12 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-13 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-14 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-15 | `packages/contratos/src/ofertas.test.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-16 | `packages/contratos/src/ofertas.test.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-17 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-18 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` | ✅ |
| CA-19 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-20 | — | 👁 |

- **CA-20 (verificação manual):** o jsdom não mede layout. Os campos do item ficam em uma coluna abaixo de 640 px (`grid-cols-1 sm:grid-cols-2`), e o cartão ocupa a largura da tela (`w-full`). Falta conferir em 360 px, no DevTools, que a página não tem rolagem horizontal com dois itens.
- **Fora da spec, aceito por @daniazevedo7:** quantidade até 100000 por item, para não estourar o inteiro do banco.
- **Validade no formulário:** a regra fica no próprio campo, e a mensagem do CA-10 aparece junto com a dos outros campos.
- **Painel do doador:** o `/doador` saiu do módulo `auth` e foi para o `ofertas`, com o "Nova oferta". O painel provisório que ficou no `auth` é só o da instituição.
