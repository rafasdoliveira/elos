# SPEC-016 · Ver o que a instituição recebeu

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #49
- **Issue:** #179
- **Tipo:** feat
- **Área:** api e web, módulo `impacto` (o mesmo das SPEC-014 e SPEC-015); painel da instituição `/instituicao`
- **Origem:** HU #49 (os dois últimos critérios); protótipo (#42), telas 2.1 e 5.2, ajuste D14; fora de escopo da SPEC-006
- **ADRs relacionados:** ADR-008, ADR-028

## Problema

A instituição registra necessidades e aceita propostas (SPEC-006 e SPEC-011), mas não vê no painel quanto já recebeu pelo Elos. A SPEC-006 deixou esses cartões para uma segunda spec, porque dependiam de doações concluídas, que agora existem (SPEC-012). O ADR-028 permite que cada organização veja os próprios números, sem nada da outra parte (ADR-008).

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`, conta aprovada), no painel.

## Contratos e integrações

O endpoint nasce com esta spec, com `@Perfis('instituicao')`, e o schema fica em `packages/contratos/src/impacto.ts`, no mesmo formato do `impactoDoDoador` (SPEC-015).

| Método | Caminho                          | Uso                                                            |
| ------ | -------------------------------- | -------------------------------------------------------------- |
| GET    | `/api/impacto/instituicao`       | Números da própria instituição no mês corrente e no total      |

**O que conta:** cada proposta aceita de uma necessidade da instituição com a retirada confirmada (`retiradaEm`, SPEC-012) é uma doação recebida. A quantidade segue as regras da SPEC-014: soma de `quantidade × pesoDaUnidade` dos itens da oferta, em kg por categoria, com uma casa decimal; o mês é o do calendário no horário de Fortaleza, pela data da retirada. Sem agregação mínima: são os números dela, e não dizem de quem ela recebeu. Calculados a cada chamada, como na SPEC-015.

## Critérios de aceite

- **CA-1** · Dado uma instituição com 3 doações recebidas neste mês, 2 de "alimentos" e 1 de "higiene", e 1 em outubro, quando ela abre `/instituicao`, então o cartão "O que recebemos" mostra em "Este mês" "3 doações recebidas" e os kg de "Alimentos" e de "Produtos de higiene", e em "Desde o início" "4 doações recebidas" com os kg de cada categoria.
- **CA-2** · Dado uma instituição com uma só doação recebida, quando ela vê o cartão, então o texto fica no singular: "1 doação recebida".
- **CA-3** · Dado uma instituição sem nenhuma retirada confirmada, mesmo com propostas pendentes ou aceitas, quando ela abre `/instituicao`, então o cartão mostra "Seus números aparecem depois da primeira doação recebida.".
- **CA-4** · Dado uma instituição com doações recebidas só em meses anteriores, quando ela vê o cartão, então "Este mês" mostra "Nenhuma doação recebida este mês." e "Desde o início" mostra os números.
- **CA-5** · Dado doações recebidas por outra instituição, e propostas recusadas ou expiradas da própria instituição, quando ela chama `GET /api/impacto/instituicao`, então nenhuma delas entra nos números dela.
- **CA-6** · Dado a resposta de `GET /api/impacto/instituicao`, quando se olha o conteúdo, então ela traz só os totais por período e categoria, sem id, nome, CNPJ, endereço ou quantidade de doadores, nem nada que diga de qual estabelecimento veio cada doação (ADR-008).
- **CA-7** · Dado uma sessão de doador ou de admin, quando ela chama `GET /api/impacto/instituicao`, então a api responde 403; sem sessão, responde 401.
- **CA-8** · Dado uma tela de 360 px de largura, quando a instituição abre `/instituicao`, então o cartão fica em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- **Impacto geral da plataforma** (HU #63): SPEC-014. No painel da instituição, os dois cartões aparecem juntos.
- **Quanto de cada necessidade foi atendido** ("40 de 60 pacotes"): já está na SPEC-006.
- **Doadores que atenderam a instituição:** nem como número, para não dar pista de quantos e quais estabelecimentos doaram (ADR-008), como a SPEC-015 fez do lado do doador.
- **Comprovante de recebimento e exportar em planilha:** a HU #49 não pede.

## Riscos e perguntas

- **Entrega.** Hoje só a retirada conclui uma doação. Quando a entrega (ADR-018) existir, a doação entregue também precisa contar; a spec da entrega diz o campo. Não bloqueia nenhum `CA-N`.
- **Texto das telas.** O título "O que recebemos" e as frases dos CAs são uma proposta; falta conferir com as telas 2.1 e 5.2 do Figma. Não bloqueia o `CA-1`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `179-ver-o-que-a-instituicao-recebeu`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/api/src/modulos/impacto/impacto.service.spec.ts` (3 no mês, de duas categorias, e 1 em outubro); `apps/web/src/modulos/impacto/impacto.test.tsx` | ✅ |
| CA-2 | `apps/api/test/propostas.e2e-spec.ts` (uma retirada, com os kg); web | ✅ |
| CA-3 | e2e (proposta aceita e não retirada); web | ✅ |
| CA-4 | web (o caso de outubro também está no CA-1 do service) | ✅ |
| CA-5 | service (filtro pela retirada e pela instituição da necessidade); e2e (outra instituição, proposta recusada e proposta expirada) | ✅ |
| CA-6 | `packages/contratos/src/impacto.test.ts`; e2e (só os dois períodos, sem nada do doador) | ✅ |
| CA-7 | e2e (doador, admin e sem sessão) | ✅ |
| CA-8 | 👁 uma coluna abaixo de `sm`; conferir em 360 px na homologação | 👁 |

Notas:

- O cartão do doador (SPEC-015) e o da instituição usam o mesmo componente, `ImpactoProprio`, só com textos diferentes; o cálculo `periodoDoDoador` passou a se chamar `periodoProprio`, porque serve aos dois.
- No contrato, `periodoProprio` e `impactoProprio` são os schemas comuns; `impactoDoDoador` e `impactoDaInstituicao` são nomes deles.

