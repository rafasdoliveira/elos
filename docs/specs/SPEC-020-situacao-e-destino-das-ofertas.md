# SPEC-020 · Ver a situação e o destino anônimo das minhas ofertas

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #51
- **Issue:** #197
- **Tipo:** feat
- **Área:** web, módulo `ofertas` (lista "Minhas ofertas" do painel `/doador`); api, `GET /api/ofertas` (só o teste do anonimato)
- **Origem:** HU #51 (critérios que a SPEC-008 deixou para depois das conexões); protótipo (#42), telas 3.1 e 5.6
- **ADRs relacionados:** ADR-008, ADR-019

## Problema

Depois das conexões (SPEC-010 a SPEC-012), a oferta do doador passa por "em proposta", "conectada" e "concluída", mas a lista "Minhas ofertas" não diz para onde a doação foi: o doador não sabe se ela chegou a uma instituição. A HU #51 pede que ele veja o destino, sempre anônimo (ADR-008), e as situações com os nomes da HU. A SPEC-008 deixou esses critérios para uma segunda spec.

## Quem usa

- **Responsável pelo doador** (perfil `empresa`, conta aprovada), no painel.

## Contratos e integrações

Nenhum endpoint novo. `GET /api/ofertas` (SPEC-008) já traz a situação de cada oferta; o destino é um texto fixo da tela, sem dado da instituição.

## Critérios de aceite

- **CA-1** · Dado uma oferta `conectada`, quando o doador abre `/doador`, então a linha dela mostra a situação "Conectada" e a linha "Destino: Instituição atendida pelo Elos".
- **CA-2** · Dado uma oferta `concluida`, quando o doador abre `/doador`, então a linha dela mostra a situação "Concluída" e a linha "Destino: Instituição atendida pelo Elos", sem os botões "Cancelar oferta", "Confirmar retirada" e "Combinar a retirada".
- **CA-3** · Dado ofertas "Aguardando conexão", "Aguardando resposta da instituição", "Expirada" e "Cancelada", quando o doador as vê, então nenhuma delas mostra a linha "Destino: ...".
- **CA-4** · Dado uma oferta conectada e uma concluída, quando o doador chama `GET /api/ofertas`, então cada uma traz só os campos da SPEC-008 (id opaco, produto, categoria, validade, itens, modo e situação), sem id, nome, CNPJ, endereço ou frente da instituição, nem o id da necessidade ou da proposta (ADR-008).
- **CA-5** · Dado uma tela de 360 px de largura, quando o doador abre `/doador` com uma oferta conectada, então a linha do destino quebra dentro da linha da oferta e a página não tem rolagem horizontal.

**Rótulos substituídos:** "Conectada" e "Concluída" tomam o lugar de "Aceita por uma instituição" e "Doação concluída", citados na SPEC-011 (CA-11), na SPEC-012 (CA-5 e CA-6) e na SPEC-013 (CA-2); o resto daqueles critérios continua valendo.

**Critérios da HU já cobertos por outras specs:** "Aguardando conexão" (SPEC-008, CA-2), o cancelamento antes da conexão (SPEC-008, CA-6 a CA-9) e a oferta vencida como "Expirada" (SPEC-008, CA-11 e CA-12). A recusa de outro perfil em `GET /api/ofertas` (403 e 401) já é o CA-14 da SPEC-008.

## Fora de escopo

- **Oferta dividida entre instituições**, com uma linha por parte (ajuste D15): a oferta vai inteira para uma necessidade (SPEC-010 e SPEC-011), e dividir fica para depois do MVP, numa HU nova. A HU #51 fecha sem este critério, por decisão do dono em 2026-12-09.
- **"Em entrega"**: a situação e o código da entrega no painel do doador são da SPEC-019 (CA-13), que cria o serviço de entregas.
- Saber qual instituição recebeu, mesmo depois de concluída (fora do escopo da HU; ADR-008).
- Abas ou filtros na lista.

## Riscos e perguntas

- **Ordem com a SPEC-019.** Se ela entrar antes, a oferta conectada com entrega mostra "Conectada", o destino e a linha da entrega dela. Não bloqueia nenhum `CA-N`.
- **Texto das telas.** "Conectada", "Concluída" e "Destino: Instituição atendida pelo Elos" são uma proposta; falta conferir com as telas 3.1 e 5.6 do Figma. Não bloqueia o `CA-1`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `197-situacao-e-destino-das-ofertas`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/web/src/modulos/ofertas/formato.test.ts` (`temDestino`); `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-2 | formato; web (sem os três botões) | ✅ |
| CA-3 | formato; web (as quatro situações) | ✅ |
| CA-4 | `apps/api/test/propostas.e2e-spec.ts` (conectada e concluída: só os campos da SPEC-008, sem os ids da necessidade e da proposta) | ✅ |
| CA-5 | 👁 a linha do destino quebra com `break-words`; conferir em 360 px na homologação | 👁 |

Notas:

- O CA-4 já passava antes da mudança: a api nunca mandou dado da instituição na lista. O teste fica como garantia do ADR-008.
- Os testes antigos que conferiam "Aceita por uma instituição" (CA-11 da SPEC-011) e "Doação concluída" (CA-6 da SPEC-012) passaram a conferir "Conectada" e "Concluída", porque esta spec troca os rótulos; o que eles provam não mudou.

