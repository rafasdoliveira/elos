# SPEC-015 · Ver o impacto do meu estabelecimento

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #64
- **Issue:** #165
- **Tipo:** feat
- **Área:** api e web, módulo `impacto` (o mesmo da SPEC-014); painel do doador `/doador`
- **Origem:** HU #64; protótipo (#42), telas 3.1 e 5.6, ajuste D14
- **ADRs relacionados:** ADR-008, ADR-028

## Problema

O doador não vê quanto já doou pelo Elos, e é isso que mostra a ele que vale continuar publicando ofertas. O ADR-028 permite que cada organização veja os próprios números, sem nada da outra parte (ADR-008).

## Quem usa

- **Responsável pelo doador** (perfil `doador`, conta aprovada), no painel.

## Contratos e integrações

O endpoint nasce com esta spec, com `@Perfis('doador')`, e o schema fica em `packages/contratos/src/impacto.ts`.

| Método | Caminho                     | Uso                                                        |
| ------ | --------------------------- | ---------------------------------------------------------- |
| GET    | `/api/impacto/doador`       | Números do próprio doador no mês corrente e no total       |

Os números seguem as regras da SPEC-014 (só ofertas `concluida`, kg por categoria com uma casa decimal, mês do calendário no horário de Fortaleza pela data da retirada), contados só com as ofertas do próprio doador. Sem agregação mínima: são os números dele, e não dizem para quem ele doou. Calculados a cada chamada.

## Critérios de aceite

- **CA-1** · Dado um doador com 3 doações concluídas neste mês, 2 de "alimentos" e 1 de "higiene", e 1 em outubro, quando ele abre `/doador`, então o cartão "Nosso impacto" mostra em "Este mês" "3 doações concluídas" e os kg de "Alimentos" e de "Produtos de higiene", e em "Desde o início" "4 doações concluídas" com os kg de cada categoria.
- **CA-2** · Dado um doador com uma só doação concluída, quando ele vê o cartão, então o texto fica no singular: "1 doação concluída".
- **CA-3** · Dado um doador sem nenhuma doação concluída, mesmo com ofertas publicadas ou aceitas, quando ele abre `/doador`, então o cartão mostra "Seus números aparecem depois da primeira doação concluída.".
- **CA-4** · Dado um doador com doações concluídas só em meses anteriores, quando ele vê o cartão, então "Este mês" mostra "Nenhuma doação concluída este mês." e "Desde o início" mostra os números.
- **CA-5** · Dado doações concluídas de outro doador, quando o doador chama `GET /api/impacto/doador`, então elas não entram em nenhum número dele.
- **CA-6** · Dado a resposta de `GET /api/impacto/doador`, quando se olha o conteúdo, então ela traz só os totais por período e categoria, sem id, nome, CNPJ, endereço ou quantidade de instituições, nem nada que diga para qual instituição foi cada doação (ADR-008).
- **CA-7** · Dado uma sessão de instituição ou de admin, quando ela chama `GET /api/impacto/doador`, então a api responde 403; sem sessão, responde 401.
- **CA-8** · Dado uma tela de 360 px de largura, quando o doador abre `/doador`, então o cartão fica em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- **Impacto geral da plataforma** (HU #63): SPEC-014. No painel do doador, os dois cartões aparecem juntos.
- **Números da instituição** (o que recebeu): segunda spec da HU #49.
- **Certificado ou comprovante de doação** (por exemplo, para o Selo Doador de Alimentos da Lei 15.224/2025) e **exportar em planilha** (fora do escopo da HU #64).
- **Instituições atendidas pelo doador:** mesmo como número, ficou de fora, para não dar ao doador pista de quantas e quais receberam (ADR-008).

## Riscos e perguntas

- **Ordem com a SPEC-012 e a SPEC-014.** Sem retirada, nenhuma oferta fica `concluida`; o cálculo reaproveita as regras da SPEC-014. Não bloqueia nenhum `CA-N`.
- **Texto das telas.** Os textos dos CAs são uma proposta; falta conferir com as telas 3.1 e 5.6 do Figma.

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
| CA-1 | `apps/api/src/modulos/impacto/calculo.spec.ts`; `apps/api/test/propostas.e2e-spec.ts`; `apps/web/src/modulos/impacto/impacto.test.tsx` | ✅ |
| CA-2 | e2e; web | ✅ |
| CA-3 | cálculo; e2e (oferta aceita e não retirada); web | ✅ |
| CA-4 | web | ✅ |
| CA-5 | e2e | ✅ |
| CA-6 | `packages/contratos/src/impacto.test.ts` | ✅ |
| CA-7 | e2e (instituição, admin e sem sessão) | ✅ |
| CA-8 | 👁 uma coluna abaixo de `sm`; conferir em 360 px na homologação | 👁 |
