# SPEC-012 · Retirar a doação pelo código

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #58
- **Issue:** #160
- **Tipo:** feat
- **Área:** api e web, módulos `conexoes` (detalhe da proposta, SPEC-011) e `ofertas` (lista do doador, SPEC-008)
- **Origem:** HU #58 e a parte da HU #57 que mostra o endereço e o código; protótipo (#42), telas 3.3 e 5.8
- **ADRs relacionados:** ADR-008, ADR-014, ADR-018, ADR-028

## Problema

Depois da SPEC-011, a instituição aceita a proposta e a doação fica parada: a instituição não sabe onde buscar e o doador não tem como registrar que entregou. Sem a retirada, nenhuma doação conclui, e os números de impacto (ADR-028) contam só doações concluídas. O ADR-018 pede que a retirada seja confirmada com um código, para o doador ter certeza de que entregou à instituição certa sem saber qual é.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`): depois do aceite, vê onde buscar e o código para mostrar no balcão.
- **Responsável pelo doador** (perfil `doador`): no balcão, digita o código que a pessoa mostra e conclui a doação. Costuma estar no celular.
- **Admin** não usa estas telas.

## Contratos e integrações

O endpoint nasce com esta spec, com `@Perfis('doador')`, e os schemas ficam em `packages/contratos/src/ofertas.ts`. O `{id}` é o id opaco da oferta (ADR-008).

| Método | Caminho                        | Uso                                                 |
| ------ | ------------------------------ | --------------------------------------------------- |
| POST   | `/api/ofertas/{id}/retirada`   | Confirmar a retirada, com o corpo `{ "codigo": "<6 caracteres>" }` |

Mudanças em contratos que já existem:

- `GET /api/propostas/{id}` (SPEC-011) ganha, só na proposta `aceita` e ainda não retirada, o `enderecoDeRetirada` (o `endereco` do doador, sem mais nada dele) e o `codigoDeRetirada`; e, na retirada, `retiradaEm`.
- A situação da oferta em `GET /api/ofertas` (`situacaoDaOferta`) ganha `concluida`.

**Código de retirada:** 6 caracteres de `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (sem 0, O, 1, I e L, que se confundem ao ler em voz alta), sorteados no aceite com gerador criptográfico, guardados na proposta. A conferência ignora maiúsculas e minúsculas e espaços nas pontas.

## Critérios de aceite

**Instituição: onde buscar e o código (tela 5.8)**

- **CA-1** · Dado uma proposta que a instituição aceitou, quando ela abre `/instituicao/propostas/{id}`, então a tela mostra a seção "Retirada" com "Busque no endereço: <endereço do doador>", "Mostre este código ao doador na retirada:", o código em destaque (por exemplo, "K7M2QX") e o aviso "Não é preciso se identificar: o código basta.".
- **CA-2** · Dado a mesma proposta, quando a api responde `GET /api/propostas/{id}`, então a resposta traz `enderecoDeRetirada` e `codigoDeRetirada`, e continua sem nome, razão social, CNPJ, CEP, e-mail ou o id do doador (ADR-008, SPEC-011 CA-6).
- **CA-3** · Dado uma proposta `pendente`, `recusada` ou `expirada`, quando a api responde `GET /api/propostas/{id}`, então a resposta não traz `enderecoDeRetirada` nem `codigoDeRetirada`, e a tela não mostra a seção "Retirada".
- **CA-4** · Dado duas propostas aceitas, quando se comparam os códigos, então cada uma tem o seu, com 6 caracteres do alfabeto de "Contratos e integrações".

**Doador: confirmar a retirada (tela 3.3)**

- **CA-5** · Dado uma oferta `conectada`, quando o doador abre "Minhas ofertas" em `/doador`, então ela mostra a situação "Aceita por uma instituição" e o botão "Confirmar retirada" (SPEC-011 CA-11).
- **CA-6** · Dado a mesma oferta, quando o doador clica em "Confirmar retirada", digita o código certo em "Código de retirada" (em minúsculas ou com espaços nas pontas também vale) e clica em "Confirmar", então a api responde 204, a oferta passa a `concluida`, a proposta grava `retiradaEm`, e o web mostra o aviso "Retirada confirmada. Obrigado pela doação!" e a oferta com a situação "Doação concluída", sem o botão.
- **CA-7** · Dado um código errado, quando o doador confirma, então a api responde 422 com "Código não confere. Confira com quem veio buscar." e a tela mostra essa mensagem no campo; a resposta não diz de qual proposta ou instituição seria o código (ADR-008).
- **CA-8** · Dado o campo vazio ou com outro tamanho que não 6 caracteres, quando o doador confirma, então o campo mostra "Informe o código de 6 caracteres." e nada é enviado; a api responde 400 com a mesma mensagem.
- **CA-9** · Dado 5 códigos errados para a mesma oferta na última hora, quando chega a sexta tentativa, certa ou errada, então a api responde 429 sem conferir o código e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos.".

**Depois da retirada**

- **CA-10** · Dado uma retirada confirmada, quando a instituição abre a proposta, então a seção "Retirada" mostra só "Retirada concluída em dd/mm/aaaa HH:MM" (no horário de Fortaleza), sem o endereço nem o código; a api deixa de enviar `enderecoDeRetirada` e `codigoDeRetirada` e envia `retiradaEm` (ADR-018).
- **CA-11** · Dado uma retirada confirmada, quando a instituição abre "Propostas", então o item mostra "Retirada concluída" no lugar de "Aceita".

**Erros, permissões e bordas**

- **CA-12** · Dado uma oferta `disponivel`, `concluida`, `expirada` ou `cancelada`, quando o doador chama `POST /api/ofertas/{id}/retirada`, então a api responde 409 com "Esta oferta não está aguardando retirada.".
- **CA-13** · Dado uma oferta de outro doador ou um id que não existe, quando o doador chama `POST /api/ofertas/{id}/retirada`, então a api responde 404 com "Oferta não encontrada.", sem dizer se ela existe.
- **CA-14** · Dado uma sessão de instituição ou de admin, quando ela chama `POST /api/ofertas/{id}/retirada`, então a api responde 403; sem sessão, responde 401.
- **CA-15** · Dado uma retirada confirmada, quando a api grava, então o log registra pelo `RegistroDeAcoes` `oferta.retirada` com o id opaco da oferta e o perfil da conta, sem o código, o produto nem o endereço; um código errado registra `oferta.retirada-recusada`, também sem o código.
- **CA-16** · Dado uma tela de 360 px de largura, quando a instituição abre a proposta aceita e o doador abre "Confirmar retirada", então o conteúdo fica em uma coluna, o código cabe inteiro na tela e a página não tem rolagem horizontal.

## Fora de escopo

- **QR code do código** (HU #58 e #57): o código vai só em texto nesta spec. O QR é uma segunda spec da HU #58, se houver tempo.
- **Mensagens anônimas para combinar o horário, bloqueio de contato e denúncia** (HU #57 e #59): o horário fica combinado fora da plataforma no MVP, e o aviso do CA-1 orienta a não se identificar. Ficam para a spec da HU #57.
- **Escolha entre entrega e retirada e a cotação** (HU #54, microsserviço `entregas` do ADR-018): até ela, toda doação aceita segue por retirada.
- **Prazo de espera da retirada** que devolve a proposta à próxima instituição (ADR-019): fica com a HU #54.
- **Retirada parcial** (fora do escopo da HU #58).
- **Números de impacto** a partir das doações concluídas (HUs #63 e #64): spec própria.

## Riscos e perguntas

- **Toda doação aceita vai por retirada.** Sem a HU #54, esta spec trata qualquer oferta `conectada` como aguardando retirada, inclusive as de modo "moto" ou "carro". Quando a entrega entrar, só as conexões com a retirada escolhida mostram o código. Não bloqueia nenhum `CA-N`.
- **Ordem com a SPEC-011.** A implementação começa depois da SPEC-011 (#152), que cria o aceite e a situação `conectada`. O código é sorteado no aceite: a implementação desta spec acrescenta isso ao aceite da SPEC-011. Não bloqueia nenhum `CA-N`.
- **Limite de tentativas (CA-9).** 5 erros por oferta por hora é valor inicial, ajustável sem mudar a spec. O limite é por oferta, e não por IP, porque o doador costuma confirmar de um mesmo celular; com 31⁶ combinações (cerca de 887 milhões), 5 tentativas por hora tornam o chute inviável.
- **Texto das telas.** Os textos dos CAs são uma proposta; falta conferir com as telas 3.3 e 5.8 do Figma. Mudar os textos não muda o comportamento.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `160-retirar-a-doacao-pelo-codigo`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/web/src/modulos/conexoes/conexoes.test.tsx` | ✅ |
| CA-2 | `apps/api/test/propostas.e2e-spec.ts` (endereço, código e nada mais do doador) | ✅ |
| CA-3 | e2e (proposta pendente) | ✅ |
| CA-4 | e2e (alfabeto e tamanho); `sortearCodigo` usa `crypto.randomInt` | ✅ |
| CA-5 | `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-6 | `packages/contratos/src/ofertas.test.ts`; e2e; web (corpo enviado, aviso e situação) | ✅ |
| CA-7 | e2e; web (mensagem no campo) | ✅ |
| CA-8 | contratos; e2e; web (nada enviado) | ✅ |
| CA-9 | e2e (sexta tentativa, mesmo certa, responde 429) | ✅ |
| CA-10 | e2e; web | ✅ |
| CA-11 | e2e (lista com `retiradaEm`); web | ✅ |
| CA-12 | e2e | ✅ |
| CA-13 | e2e | ✅ |
| CA-14 | e2e (instituição, admin e sem sessão) | ✅ |
| CA-15 | `apps/api/src/modulos/ofertas/ofertas.service.spec.ts` | ✅ |
| CA-16 | 👁 uma coluna e `break-words` no endereço; conferir em 360 px na homologação | 👁 |

Os erros de código ficam na própria proposta (`errosDeRetirada` e `errosDeRetiradaDesde`), numa janela de uma hora que começa no primeiro erro; assim o limite vale por oferta e sobrevive a reinício da api.
