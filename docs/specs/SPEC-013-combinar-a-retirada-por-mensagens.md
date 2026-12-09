# SPEC-013 · Combinar a retirada por mensagens anônimas

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #57
- **Issue:** #162
- **Tipo:** feat
- **Área:** api e web, módulo novo `mensagens` (ADR-018); detalhe da proposta (SPEC-011, SPEC-012) e lista do doador (SPEC-008)
- **Origem:** HU #57, segunda spec da história (a primeira parte, endereço e código, está na SPEC-012); protótipo (#42), telas 2.4, 5.4 e 5.5; ajuste D11 do Figma
- **ADRs relacionados:** ADR-008, ADR-014, ADR-018

## Problema

Com a SPEC-012, a instituição sabe onde buscar e o doador confirma pelo código, mas os dois ainda não têm como combinar o dia e o horário sem trocar telefone ou e-mail, e isso revelaria quem é quem (ADR-008). O ADR-018 resolve com mensagens dentro da plataforma, ligadas à doação, em que cada lado aparece só como "Doador" ou "Instituição", e que bloqueiam telefone, e-mail, CNPJ e links antes de sair.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`), no celular, entre o aceite e a retirada.
- **Responsável pelo doador** (perfil `doador`), no balcão ou no escritório, no mesmo período.
- **Admin** não usa estas telas nesta spec.

## Contratos e integrações

Os endpoints nascem com esta spec, no módulo `mensagens`, e os schemas ficam em `packages/contratos/src/mensagens.ts`. Os dois pares levam à mesma conversa, a da doação aguardando retirada: a instituição pelo id opaco da proposta, o doador pelo id opaco da oferta (ADR-008).

| Método | Caminho                          | Perfil        | Uso                                       |
| ------ | -------------------------------- | ------------- | ----------------------------------------- |
| GET    | `/api/propostas/{id}/mensagens`  | `instituicao` | Mensagens da conversa, as mais antigas primeiro |
| POST   | `/api/propostas/{id}/mensagens`  | `instituicao` | Enviar, com o corpo `{ "texto": "<texto>" }` |
| GET    | `/api/ofertas/{id}/mensagens`    | `doador`      | Mensagens da conversa, as mais antigas primeiro |
| POST   | `/api/ofertas/{id}/mensagens`    | `doador`      | Enviar, com o corpo `{ "texto": "<texto>" }` |

Cada mensagem da resposta traz só o id opaco, o `autor` (`doador` ou `instituicao`), o texto e `enviadaEm`; nunca o id da conta, o e-mail ou outro dado de quem escreveu.

**Regra de bloqueio** (uma função em `packages/contratos/src/mensagens.ts`, usada pelo web antes de enviar e pela api ao receber). A mensagem é bloqueada quando contém:

| O quê    | Exemplo bloqueado                                  |
| -------- | -------------------------------------------------- |
| Telefone | 8 ou mais dígitos seguidos, ignorando espaços, pontos, hífens e parênteses: "(85) 99876-5432", "9 9876 5432" |
| E-mail   | "algo@dominio.com"                                 |
| CNPJ     | "12.345.678/0001-90" ou "12345678000190" (já coberto pela regra dos dígitos) |
| Link     | "http://", "https://", "www." ou um domínio como "padaria.com.br" |

Horários e datas curtos continuam valendo: "amanhã às 14h30", "dia 12/12 entre 9 e 10".

## Critérios de aceite

**Conversa**

- **CA-1** · Dado uma doação aceita e ainda não retirada, quando a instituição abre a proposta em `/instituicao/propostas/{id}`, então abaixo da seção "Retirada" aparece a seção "Combinar a retirada", com o aviso "Não se identifique: não diga o nome da organização nem o seu.", as mensagens (cada uma com "Doador" ou "Instituição" e a hora dd/mm HH:MM no horário de Fortaleza), o campo "Mensagem" e o botão "Enviar".
- **CA-2** · Dado a mesma doação, quando o doador clica em "Combinar a retirada" na oferta "Aceita por uma instituição" em "Minhas ofertas", então abre a mesma conversa, com o mesmo aviso, o campo e o botão.
- **CA-3** · Dado uma conversa sem mensagens, quando um dos lados a abre, então a seção mostra "Nenhuma mensagem ainda. Combine o dia e o horário da retirada.".
- **CA-4** · Dado o texto "Posso buscar amanhã às 14h30?", quando a instituição clica em "Enviar", então a api responde 201, a mensagem aparece na conversa como "Instituição" e o campo fica vazio.
- **CA-5** · Dado uma mensagem nova do outro lado, quando a conversa está aberta, então ela aparece em até 10 segundos, sem recarregar a página.
- **CA-6** · Dado qualquer mensagem, quando a api responde `GET .../mensagens`, então cada uma traz só o id opaco, o `autor`, o texto e `enviadaEm`, sem id de conta, nome, e-mail, CNPJ ou endereço (ADR-008).

**Bloqueio**

- **CA-7** · Dado o texto "me liga no (85) 99876-5432", quando o lado clica em "Enviar", então o web não envia e o campo mostra "Mensagem não enviada: não compartilhe telefone, e-mail, CNPJ ou links. Combine só o dia e o horário.".
- **CA-8** · Dado textos com "contato@padaria.com.br", "12.345.678/0001-90", "https://exemplo.com" ou "padaria.com.br", quando o lado tenta enviar, então cada um é bloqueado com a mesma mensagem do CA-7.
- **CA-9** · Dado um texto bloqueado enviado direto à api (sem passar pelo web), quando ela recebe, então responde 422 com a mesma mensagem do CA-7 e não grava nada.
- **CA-10** · Dado os textos "amanhã às 14h30" e "dia 12/12 entre 9 e 10", quando o lado envia, então eles não são bloqueados.
- **CA-11** · Dado o campo vazio, só com espaços ou com mais de 500 caracteres, quando o lado envia, então o campo mostra "Escreva a mensagem, com até 500 caracteres." e nada é enviado; a api responde 400 com a mesma mensagem.

**Quando a conversa vale**

- **CA-12** · Dado uma proposta `pendente`, `recusada` ou `expirada`, ou uma oferta `disponivel`, `expirada` ou `cancelada`, quando um lado chama `GET` ou `POST .../mensagens`, então a api responde 409 com "Não há retirada a combinar para esta doação.", e a tela não mostra a seção "Combinar a retirada".
- **CA-13** · Dado uma retirada confirmada (SPEC-012), quando um lado abre a proposta ou a oferta, então a seção "Combinar a retirada" não aparece mais, e `GET` e `POST .../mensagens` respondem 409 com "A retirada já foi concluída."; as mensagens continuam guardadas no banco (ADR-018).

**Erros, permissões e bordas**

- **CA-14** · Dado uma proposta de outra instituição ou uma oferta de outro doador, quando o lado chama `.../mensagens` com o id dela, então a api responde 404 com "Proposta não encontrada." ou "Oferta não encontrada.", sem dizer se ela existe.
- **CA-15** · Dado uma sessão de doador nas rotas de `/api/propostas/...` ou de instituição nas de `/api/ofertas/...`, ou uma sessão de admin em qualquer uma, quando ela chama `.../mensagens`, então a api responde 403; sem sessão, responde 401.
- **CA-16** · Dado uma mensagem enviada ou bloqueada, quando a api registra, então o log grava pelo `RegistroDeAcoes` `mensagem.enviada` ou `mensagem.bloqueada`, com o id opaco da proposta e o perfil da conta, sem o texto da mensagem (ADR-014).
- **CA-17** · Dado uma tela de 360 px de largura, quando um lado abre a conversa, então as mensagens quebram linha, o campo e o botão ficam visíveis e a página não tem rolagem horizontal.

## Fora de escopo

- **Denúncia de mensagem ao admin** e a tela do admin para analisar (HU #59): spec própria.
- **Auditoria das mensagens pelo admin** (ADR-018): as mensagens ficam guardadas (CA-13), mas a tela entra com a HU #59.
- **Aviso por e-mail de mensagem nova**, mensagens em tempo real (WebSocket) e anexos.
- **Mensagens na entrega** (HU #54 a #56): a entrega não tem conversa entre as partes (ADR-018).
- **Conversa encerrada quando a proposta volta à fila** pelo prazo de espera (ADR-019): entra com a HU #54, que cria esse prazo.

## Riscos e perguntas

- **Regra de bloqueio.** A tabela de "Contratos e integrações" bloqueia o óbvio; quem quiser burlar escreve o telefone por extenso. É a mesma limitação que o ADR-018 aceita, com a denúncia (HU #59) como segunda barreira. Mudar a regra muda o CA-7 ao CA-10. Não bloqueia o `CA-1`.
- **8 dígitos seguidos.** Bloqueia também números longos legítimos (por exemplo, um número de lote); o caso é raro numa conversa sobre horário e a mensagem pede para combinar só o dia e o horário. Não bloqueia o `CA-1`.
- **Atualização a cada 10 segundos (CA-5).** Feita por consulta periódica do TanStack Query (`refetchInterval`), só com a conversa aberta. Não bloqueia nenhum `CA-N`.
- **Ordem com a SPEC-012.** A conversa existe entre o aceite e a retirada, então a implementação começa depois da SPEC-012. Não bloqueia nenhum `CA-N`.
- **Texto das telas.** Os textos dos CAs são uma proposta; falta conferir com as telas 2.4, 5.4 e 5.5 do Figma.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `162-combinar-a-retirada-por-mensagens`. Os e2e ficam em `apps/api/test/propostas.e2e-spec.ts`, que já monta a proposta aceita da SPEC-012.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/web/src/modulos/mensagens/mensagens.test.tsx` | ✅ |
| CA-2 | web (do painel do doador à conversa) | ✅ |
| CA-3 | e2e (os dois lados); web | ✅ |
| CA-4 | e2e (201 e o doador vê como "instituicao"); web (corpo, autor e campo vazio) | ✅ |
| CA-5 | web (relógio falso, 10 segundos) | ✅ |
| CA-6 | `packages/contratos/src/mensagens.test.ts`; e2e (só as 4 chaves, mais antigas primeiro) | ✅ |
| CA-7 | contratos; web (nada enviado) | ✅ |
| CA-8 | contratos; web | ✅ |
| CA-9 | e2e (422 e nada gravado) | ✅ |
| CA-10 | contratos; e2e | ✅ |
| CA-11 | contratos; e2e (vazio, espaços, 501 e número); web | ✅ |
| CA-12 | e2e (pendente, recusada, oferta disponível); web (sem a seção na pendente) | ✅ |
| CA-13 | e2e (409 e a mensagem continua no banco); web (sem a seção depois da retirada) | ✅ |
| CA-14 | e2e (proposta e oferta de outra conta) | ✅ |
| CA-15 | e2e (doador, instituição, admin e sem sessão) | ✅ |
| CA-16 | `apps/api/src/modulos/mensagens/mensagens.service.spec.ts`; `registro-de-acoes.spec.ts` (`propostaId` no log) | ✅ |
| CA-17 | 👁 `break-words` e `whitespace-pre-wrap` nas mensagens; conferir em 360 px na homologação | 👁 |

O `RegistroDeAcoes` ganhou o campo opcional `propostaId`, o id opaco que o CA-16 pede no log.
