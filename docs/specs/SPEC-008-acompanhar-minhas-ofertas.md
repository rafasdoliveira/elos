# SPEC-008 · Acompanhar e cancelar minhas ofertas

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-08
- **Data:** 2026-12-08
- **HU:** #51
- **Issue:** #142
- **Tipo:** feat
- **Área:** api e web, módulo `ofertas` (SPEC-007)
- **Origem:** HU #51 e protótipo (#42), telas 3.1, 3.4, 5.6 e 5.12
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-019

## Problema

Depois de publicar uma oferta (SPEC-007), o doador não tem onde vê-la de novo: não sabe o que publicou, o que venceu nem como desistir de uma oferta que não vai mais doar. Uma oferta que ele não consegue cancelar pode virar uma proposta para uma instituição, que vai buscar um produto que não existe mais.

## Quem usa

- **Responsável pelo estabelecimento doador** (perfil `empresa`, conta aprovada), no computador ou no celular, no painel, depois de publicar.
- **Instituições** não veem esta tela nem as ofertas de nenhum doador.
- **Admin** não usa esta tela.

## Contratos e integrações

Os endpoints nascem com esta spec, com `@Perfis('empresa')`. Os schemas ficam em `packages/contratos/src/ofertas.ts` (SPEC-007), e o `{id}` é o id opaco da oferta.

| Método | Caminho                               | Uso                                       |
| ------ | ------------------------------------- | ----------------------------------------- |
| GET    | `/api/ofertas`                        | Ofertas do próprio doador, as mais novas primeiro |
| POST   | `/api/ofertas/{id}/cancelamento`      | Cancelar uma oferta aguardando conexão    |

**Situações desta spec:** `disponivel` aparece como "Aguardando conexão", `expirada` como "Expirada" e `cancelada` como "Cancelada". As situações que dependem da conexão ficam em "Fora de escopo".

## Critérios de aceite

**Lista (telas 3.1 e 5.6, "Minhas ofertas")**

- **CA-1** · Dado um doador com duas ofertas publicadas, quando ele abre `/doador`, então a seção "Minhas ofertas" lista as duas, primeiro a que espera a confirmação da retirada, depois as ativas e, por último, as encerradas, e em cada grupo a mais nova primeiro (#286), cada uma com o produto, a categoria, a validade ("Validade dd/mm/aaaa"), o número de itens ("1 item" ou "3 itens"), o modo ("Entrega de moto", "Entrega de carro" ou "Só retirada") e a situação.
- **CA-2** · Dado uma oferta `disponivel` com a validade em dia, quando o doador a vê na lista, então a situação é "Aguardando conexão".
- **CA-3** · Dado um doador sem ofertas, quando ele abre `/doador`, então "Minhas ofertas" mostra "Você ainda não publicou ofertas." e o botão "Nova oferta".
- **CA-4** · Dado ofertas de outro doador, quando o doador chama `GET /api/ofertas`, então elas não vêm na resposta.
- **CA-5** · Dado a resposta de `GET /api/ofertas`, quando se olha cada oferta, então ela traz o id opaco, o produto, a categoria, a validade, o número de itens, o modo e a situação, sem dados do doador nem as condições.

**Cancelar (tela 3.4)**

- **CA-6** · Dado uma oferta "Aguardando conexão", quando o doador clica em "Cancelar oferta" e confirma em "Confirmar cancelamento", então a api responde 204, a oferta fica `cancelada` com a data e a hora do cancelamento, a lista mostra "Cancelada" e a tela mostra "Oferta cancelada.".
- **CA-7** · Dado o diálogo "Cancelar oferta" aberto, quando o doador clica em "Voltar", então o diálogo fecha e nada é enviado.
- **CA-8** · Dado uma oferta "Expirada" ou "Cancelada", quando o doador a vê, então o botão "Cancelar oferta" não aparece; um `POST /api/ofertas/{id}/cancelamento` para ela responde 409 com "Só ofertas aguardando conexão podem ser canceladas.".
- **CA-9** · Dado uma oferta de outro doador ou um id que não existe, quando o doador chama `POST /api/ofertas/{id}/cancelamento` com ele, então a api responde 404 com "Oferta não encontrada.", sem dizer se ela existe.
- **CA-10** · Dado um cancelamento, quando a api grava, então o log registra pelo `RegistroDeAcoes` a ação `oferta.cancelada`, com o id opaco e o perfil da conta, sem o produto.

**Expirar**

- **CA-11** · Dado uma oferta `disponivel` com a validade 10/12/2026, quando a hora de Fortaleza (`America/Fortaleza`) passa de 23:59 de 10/12/2026, então em até 15 minutos ela fica `expirada`, com a data da expiração gravada.
- **CA-12** · Dado uma oferta expirada, quando o doador abre `/doador`, então a lista mostra "Expirada" e não mostra "Cancelar oferta".
- **CA-13** · Dado uma oferta `cancelada` com a validade vencida, quando passa a data, então ela continua `cancelada`.

**Permissões e bordas**

- **CA-14** · Dado uma sessão de instituição ou de admin, quando ela chama `GET /api/ofertas` ou `POST /api/ofertas/{id}/cancelamento`, então a api responde 403; sem sessão, responde 401.
- **CA-15** · Dado uma tela de 360 px de largura, quando o doador abre `/doador` com três ofertas, então a lista fica em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- **Situações que dependem da conexão** ("Conectada", "Em entrega", "Retirada", "Concluída"), o destino "Instituição atendida pelo Elos" e a oferta dividida com uma linha por parte (critérios da HU #51 e ajuste D15): dependem das conexões (ADR-019), que ainda não existem. Entram numa segunda spec da HU #51, escrita com as conexões; a HU só fecha com ela.
- Saber qual instituição recebeu (fora do escopo da HU; ADR-008).
- Editar a oferta, filtros, busca e paginação da lista.
- Cartões de impacto do doador: HU #64.

## Riscos e perguntas

- **Divisão da HU #51.** Segue o que @daniazevedo7 decidiu para a HU #49 em 2026-12-08: o que depende das conexões vai para uma segunda spec. Não bloqueia nenhum `CA-N`.
- **Lista no painel.** "Minhas ofertas" fica no próprio `/doador`, embaixo do "Nova oferta", e não numa rota própria. Se a equipe preferir uma tela separada, o CA-1, o CA-3 e o CA-12 mudam de rota. Não bloqueia o `CA-1`.
- **Cancelar não pede motivo.** O doador só confirma. Se a equipe quiser um motivo, ele vira um critério novo. Não bloqueia nenhum `CA-N`.
- **Textos das telas.** Falta conferir com as telas 3.1, 3.4, 5.6 e 5.12 do Figma. Bloqueia só os textos, não o comportamento.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `142-acompanhar-e-cancelar-minhas-ofertas`, issue #142.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts`, `apps/web/src/modulos/ofertas/ofertas.test.tsx` e `apps/web/src/modulos/ofertas/formato.test.ts` | ✅ |
| CA-2 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-3 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-4 | `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-5 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-6 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-7 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-8 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts`, `apps/api/test/ofertas.e2e-spec.ts` e `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-9 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-10 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` | ✅ |
| CA-11 | `packages/contratos/src/ofertas.test.ts`, `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` e `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-12 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-13 | `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-14 | `apps/api/test/ofertas.e2e-spec.ts` | ✅ |
| CA-15 | — | 👁 |

- **CA-11, o prazo:** os testes provam a regra da expiração (a validade antes de hoje em Fortaleza, inclusive na virada às 23:59). O prazo de "em até 15 minutos" vem do `OfertasVencidas`, que roda a cada minuto com `@Interval`. O agendamento não é testado, como o `ConsultasPendentes` da SPEC-001.
- **CA-11, o log:** a expiração registra `oferta.expirada` sem conta (`registrarSemConta`), porque quem expira é o relógio.
- **CA-15 (verificação manual):** o jsdom não mede layout. A lista usa `flex-col`, `flex-wrap` e `break-words`, e o cartão é `w-full max-w-3xl`. Falta conferir no DevTools, em 360 px e com três ofertas, que não há rolagem horizontal.
- **Diálogo de cancelamento:** fica aberto até a resposta, com os botões desabilitados, para não sair um segundo pedido.
