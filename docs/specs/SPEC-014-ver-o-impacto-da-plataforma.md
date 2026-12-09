# SPEC-014 · Ver o impacto da plataforma

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #63
- **Issue:** #164
- **Tipo:** feat
- **Área:** api e web, módulo novo `impacto`; tela de entrada (`/entrar`) e painéis `/doador`, `/instituicao` e `/admin`
- **Origem:** HU #63; protótipo (#42), telas 1.1, 2.1 e 3.1, ajuste D14
- **ADRs relacionados:** ADR-008, ADR-028

## Problema

Quem ainda não doa pelo Elos não tem como saber se a plataforma funciona. O ADR-028 decide mostrar o impacto só em totais da plataforma inteira, nunca por doador, instituição ou região, e só quando o período tem organizações suficientes, para que um número não denuncie uma doação específica (ADR-008).

## Quem usa

- **Visitante** (sem conta), na tela de entrada, decidindo se cadastra o estabelecimento ou a instituição.
- **Doador, instituição e admin**, no próprio painel, vendo o mesmo cartão.

## Contratos e integrações

O endpoint nasce com esta spec, com `@Publica()`, e o schema fica em `packages/contratos/src/impacto.ts`.

| Método | Caminho              | Uso                                          |
| ------ | -------------------- | -------------------------------------------- |
| GET    | `/api/impacto`       | Totais da plataforma no mês corrente e no total |

**O que conta** (ADR-028): só doações concluídas, isto é, ofertas `concluida` com a retirada confirmada (SPEC-012). O mês é o mês do calendário no horário de Fortaleza, pela data da retirada.

| Número                   | Como sai                                                                       |
| ------------------------ | ------------------------------------------------------------------------------ |
| Quantidade por categoria | Soma de `quantidade × pesoDaUnidade` dos itens, em kg, com uma casa decimal    |
| Doações concluídas       | Número de ofertas concluídas                                                   |
| Instituições atendidas   | Instituições diferentes com pelo menos uma doação concluída                    |
| Doadores ativos          | Doadores diferentes com pelo menos uma doação concluída                        |

**Agregação mínima** (ADR-028): um período (mês ou total) só mostra números quando tem **pelo menos 5 instituições atendidas e 5 doadores ativos**; abaixo disso, a resposta traz o período como `emFormacao` e nenhum número dele. Dentro de um período liberado, cada categoria segue a mesma regra, contada só com as doações daquela categoria.

**Atualização:** a api recalcula os totais no máximo uma vez por hora e devolve `atualizadoEm` com a hora do cálculo (ADR-028).

## Critérios de aceite

**Tela de entrada**

- **CA-1** · Dado 6 instituições e 6 doadores com doações concluídas neste mês, quando um visitante abre `/entrar`, então o cartão "Impacto do Elos" mostra, em "Este mês" e em "Desde o início", as doações concluídas, as instituições atendidas, os doadores ativos e a quantidade em kg por categoria ("Alimentos · 120,5 kg"), e a linha "Atualizado às HH:MM" no horário de Fortaleza.
- **CA-2** · Dado um período com menos de 5 instituições atendidas ou menos de 5 doadores ativos, quando o cartão é mostrado, então no lugar dos números daquele período aparece "Dados em formação", e o outro período, se tiver o mínimo, continua com os números.
- **CA-3** · Dado um período liberado em que uma categoria tem doações de menos de 5 instituições ou de menos de 5 doadores, quando o cartão é mostrado, então aquela categoria aparece como "Alimentos · dados em formação", e as demais com os kg.
- **CA-4** · Dado nenhuma doação concluída, quando o visitante abre `/entrar`, então os dois períodos mostram "Dados em formação".
- **CA-5** · Dado uma falha ao buscar `/api/impacto`, quando o visitante abre `/entrar`, então o cartão não aparece e a tela de entrar continua funcionando.

**Painéis**

- **CA-6** · Dado uma sessão de doador, instituição ou admin, quando ela abre o próprio painel (`/doador`, `/instituicao` ou `/admin`), então o mesmo cartão "Impacto do Elos" aparece, com os mesmos números da tela de entrada.

**O que entra nos números**

- **CA-7** · Dado ofertas `disponivel`, `conectada`, `expirada` e `cancelada`, quando a api calcula, então nenhuma delas entra em nenhum número; só as `concluida`.
- **CA-8** · Dado uma doação concluída em 30/11 às 23:30 no horário de Fortaleza (02:30 de 01/12 em UTC), quando a api calcula em dezembro, então ela entra em "Desde o início" e não entra em "Este mês".
- **CA-9** · Dado uma oferta concluída com 10 itens de 0,5 kg e 4 itens de 2,25 kg na categoria "alimentos", quando a api calcula, então ela soma 14,0 kg em alimentos.
- **CA-10** · Dado a resposta de `GET /api/impacto`, quando se olha o conteúdo, então ela traz só os totais, `emFormacao` e `atualizadoEm`, sem nenhum id, nome, CNPJ, endereço, CEP, região ou número por doador ou por instituição (ADR-008, ADR-028).

**Atualização e bordas**

- **CA-11** · Dado um cálculo feito há menos de uma hora, quando uma doação é concluída e alguém chama `GET /api/impacto`, então a resposta continua com os números e o `atualizadoEm` do cálculo anterior; depois de uma hora, a próxima chamada recalcula.
- **CA-12** · Dado uma chamada sem sessão, quando ela chama `GET /api/impacto`, então a api responde 200.
- **CA-13** · Dado uma tela de 360 px de largura, quando o visitante abre `/entrar`, então o cartão fica em uma coluna, abaixo do formulário de entrar, e a página não tem rolagem horizontal.

## Fora de escopo

- **Números próprios de cada organização:** o do doador na SPEC-015 (HU #64); o da instituição na segunda spec da HU #49.
- **Conversão em refeições ou CO₂ evitado** (fora do escopo da HU, até a spec citar a fonte do fator; ADR-028).
- **Ranking de doadores ou instituições** e qualquer divisão por bairro ou região (ADR-028).
- **Histórico mês a mês e gráficos:** só o mês corrente e o total.
- **Doações concluídas por entrega** (HU #54 a #56): entram nos números quando a entrega existir, pela mesma regra de "concluída".

## Riscos e perguntas

- **Mínimo de 5 e 5 na demonstração.** Com poucos dados, o cartão mostra só "Dados em formação". Para a apresentação, os dados de exemplo precisam de pelo menos 5 instituições e 5 doadores com retiradas concluídas no mês. Não bloqueia nenhum `CA-N`.
- **Só kg.** A HU fala em "quantidade doada"; todo item tem peso da unidade (SPEC-007), então kg é a unidade comum. Unidades e litros ficam fora. Não bloqueia o `CA-1`.
- **Cálculo por hora em memória.** Com uma instância da api por ambiente (ADR-010), guardar o cálculo na memória basta; com mais instâncias, cada uma teria o seu horário. Não bloqueia nenhum `CA-N`.
- **Ordem com a SPEC-012.** Sem retirada, nenhuma oferta fica `concluida`; a implementação começa depois da SPEC-012. Não bloqueia nenhum `CA-N`.
- **Texto das telas.** Os textos dos CAs são uma proposta; falta conferir com as telas 1.1, 2.1 e 3.1 do Figma.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `164-ver-o-impacto`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/api/src/modulos/impacto/calculo.spec.ts`; `apps/web/src/modulos/impacto/impacto.test.tsx` | ✅ |
| CA-2 | cálculo (poucas instituições, poucos doadores); web | ✅ |
| CA-3 | cálculo; web | ✅ |
| CA-4 | cálculo; web | ✅ |
| CA-5 | web (falha da api, o formulário continua) | ✅ |
| CA-6 | web (painéis do doador, da instituição e do admin) | ✅ |
| CA-7 | `apps/api/src/modulos/impacto/impacto.service.spec.ts` (só `concluida`, com a retirada confirmada) | ✅ |
| CA-8 | service (30/11 às 23:30 em Fortaleza) | ✅ |
| CA-9 | `packages/contratos/src/impacto.test.ts`; service (14,0 kg) | ✅ |
| CA-10 | contratos; `apps/api/test/propostas.e2e-spec.ts` (só os períodos e `atualizadoEm`) | ✅ |
| CA-11 | service (antes e depois de uma hora) | ✅ |
| CA-12 | e2e (sem sessão, 200) | ✅ |
| CA-13 | 👁 cartão abaixo do formulário, uma coluna abaixo de `sm`; conferir em 360 px na homologação | 👁 |

O cálculo fica em memória, por instância da api: com mais de uma instância, cada uma recalcula na sua hora.
