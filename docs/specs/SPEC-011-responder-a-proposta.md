# SPEC-011 · Ver, aceitar ou recusar a proposta de doação

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #52
- **Issue:** #152
- **Tipo:** feat
- **Área:** api e web, módulo `conexoes` (o mesmo da SPEC-010); painel da instituição; lista do doador (SPEC-008)
- **Origem:** HU #52, segunda de duas specs (decidido em 2026-12-09 com @daniazevedo7); protótipo (#42), telas 2.3, 2.7, 5.3 e 5.9
- **ADRs relacionados:** ADR-008, ADR-012, ADR-014, ADR-019, ADR-026

## Problema

A SPEC-010 cria a proposta e avisa a instituição por e-mail, mas a instituição ainda não tem onde ver a proposta, entender por que a recebeu nem responder. Sem a resposta, toda proposta vence e passa à próxima, e nenhuma doação chega. O ADR-019 pede que a instituição entenda a pontuação ("prioridade alta, sem doações há 20 dias") para confiar que a distribuição é justa.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`, conta aprovada), no celular ou no computador, logo depois do e-mail da proposta. Prazo curto para perecíveis (2 horas).
- **Doador** vê só que a doação foi aceita, sem saber por qual instituição (ADR-008).
- **Admin** não usa estas telas.

## Contratos e integrações

Os endpoints nascem com esta spec, todos com `@Perfis('instituicao')`, e os schemas ficam em `packages/contratos/src/conexoes.ts`. O `{id}` é o id opaco da proposta (ADR-008).

| Método | Caminho                          | Uso                                                                                     |
| ------ | -------------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/api/propostas`                 | Propostas da própria instituição, as mais novas primeiro, com a situação                |
| GET    | `/api/propostas/{id}`            | Uma proposta da própria instituição, com a oferta, a necessidade e a pontuação explicada |
| POST   | `/api/propostas/{id}/aceite`     | Aceitar, com o corpo `{ "atendido": <número> }`                                         |
| POST   | `/api/propostas/{id}/recusa`     | Recusar                                                                                 |

Mudança num contrato que já existe: a situação da oferta em `GET /api/ofertas` ganha `conectada` (`situacaoDaOferta`).

**Frases da pontuação** (uma por componente; o número é o do componente, de 0 a 100, da SPEC-010):

| Componente  | Frase                                                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Prioridade  | "Prioridade alta da necessidade", "Prioridade média da necessidade" ou "Prioridade baixa da necessidade"                                      |
| Urgência    | "A validade vence hoje", "A validade vence amanhã" ou "A validade vence em N dias"                                                            |
| Proximidade | 5 dígitos do CEP iguais: "Muito perto"; 4: "Perto"; 3: "Mesma região"; 2: "Região mais distante"; sem CEP: "Distância não informada"           |
| Equidade    | "Nenhuma doação recebida ainda" ou "Sem doações há N dias", seguida de "; N doações aceitas nos últimos 30 dias" (no singular, "1 doação aceita") |

A frase da proximidade é também a "distância aproximada" mostrada na proposta.

## Critérios de aceite

**Lista (tela 2.7, "Propostas")**

- **CA-1** · Dado uma proposta `pendente` para a instituição, quando ela abre `/instituicao/propostas`, então a tela "Propostas" mostra o item com o produto, a categoria, "Responda até dd/mm/aaaa HH:MM" (no horário de Fortaleza) e o link "Ver proposta"; as propostas respondidas ou vencidas aparecem abaixo, em "Respondidas", com "Aceita", "Recusada" ou "Prazo vencido".
- **CA-2** · Dado nenhuma proposta, quando a instituição abre "Propostas", então a tela mostra "Nenhuma proposta por enquanto. Avisamos por e-mail quando chegar uma.".
- **CA-3** · Dado 2 propostas `pendente`, quando a instituição abre o painel `/instituicao`, então o botão "Propostas" mostra o contador "2"; sem proposta pendente, o contador não aparece (ADR-026).

**Detalhe (telas 2.3 e 5.3)**

- **CA-4** · Dado uma proposta `pendente`, quando a instituição abre `/instituicao/propostas/{id}` (o link do e-mail), então a tela mostra o produto, a categoria, a quantidade de itens, a validade (dd/mm/aaaa), a distância aproximada (a frase da proximidade), a necessidade a que ela atende ("Arroz · faltam 60 pacotes") e "Responda até dd/mm/aaaa HH:MM".
- **CA-5** · Dado a mesma proposta, quando a instituição a vê, então a tela mostra "Pontuação 97 de 100" e, para cada componente, o nome, o número e a frase da tabela de "Contratos e integrações" (por exemplo, "Equidade · 100 · Nenhuma doação recebida ainda; 0 doações aceitas nos últimos 30 dias").
- **CA-6** · Dado qualquer proposta, quando a api responde `GET /api/propostas` ou `GET /api/propostas/{id}`, então a resposta não traz nome, razão social, CNPJ, endereço, CEP, e-mail, as condições da oferta nem o id do doador (ADR-008).

**Aceitar**

- **CA-7** · Dado uma proposta `pendente` para uma necessidade de 60 pacotes sem nada atendido, quando a instituição clica em "Aceitar", informa 60 em "Quanto desta doação atende a necessidade? (pacotes)" e clica em "Confirmar aceite", então a api responde 204, a proposta passa a `aceita`, a necessidade passa a `atendida` com 60 de 60, a oferta passa a `conectada`, e o web volta a "Propostas" com o aviso "Proposta aceita.".
- **CA-8** · Dado a mesma proposta, quando a instituição informa 40, então a necessidade fica `aberta` com 40 de 60 e volta a concorrer pelo que falta.
- **CA-9** · Dado o campo do aceite vazio, zero, negativo ou acima do que falta na necessidade, quando a instituição confirma, então o campo mostra "Informe um número de 1 a <falta>." e nada é enviado; a api responde 400 com a mesma mensagem.
- **CA-10** · Dado uma doação aceita, quando a rodada da SPEC-010 calcula a equidade da instituição, então a doação conta como a última recebida e entra nas aceitas dos últimos 30 dias.
- **CA-11** · Dado uma oferta `conectada`, quando o doador abre "Minhas ofertas", então ela mostra a situação "Aceita por uma instituição", sem dizer qual, e sem o botão "Cancelar oferta".

**Recusar**

- **CA-12** · Dado uma proposta `pendente`, quando a instituição clica em "Recusar" e confirma em "Recusar proposta", então a api responde 204, a proposta passa a `recusada`, a necessidade volta a `aberta`, a oferta volta a `disponivel` e concorre de novo sem as necessidades desta instituição (como no prazo vencido, SPEC-010, CA-13), e o web volta a "Propostas" com o aviso "Proposta recusada. A doação vai para outra instituição.".
- **CA-13** · Dado uma instituição que recusou uma proposta, quando a rodada calcula a equidade dela, então a nota não muda: recusar não reduz a pontuação.

**Erros, permissões e bordas**

- **CA-14** · Dado uma proposta `aceita`, `recusada` ou `expirada`, quando a instituição a abre, então "Aceitar" e "Recusar" não aparecem e a tela mostra a situação; um `POST .../aceite` ou `.../recusa` para ela responde 409 com "Esta proposta não está mais aguardando resposta.".
- **CA-15** · Dado uma proposta cujo prazo vence enquanto a tela está aberta, quando a instituição clica em "Confirmar aceite", então a api responde 409 com a mesma mensagem do CA-14, e a tela a mostra.
- **CA-16** · Dado uma proposta de outra instituição, quando a instituição chama `GET`, `POST .../aceite` ou `POST .../recusa` com o id dela, então a api responde 404 com "Proposta não encontrada.", sem dizer que ela existe.
- **CA-17** · Dado uma sessão de doador ou de admin, quando ela chama qualquer endpoint de `/api/propostas`, então a api responde 403; sem sessão, responde 401.
- **CA-18** · Dado um aceite ou uma recusa, quando a api grava, então o log registra pelo `RegistroDeAcoes` `proposta.aceita` ou `proposta.recusada`, com o id opaco e o perfil da conta, sem o produto nem a necessidade.
- **CA-19** · Dado uma tela de 360 px de largura, quando a instituição abre "Propostas" e o detalhe da proposta, então o conteúdo fica em uma coluna e a página não tem rolagem horizontal.

## Fora de escopo

- **Entrega e retirada depois do aceite** (cotação, escolha, código de retirada, mensagens; ADR-018): HUs próprias. Aqui o aceite só registra a doação.
- **Prazo de espera da entrega ou retirada** que devolve a proposta à próxima (ADR-019, "Aceite"): entra com a entrega e a retirada.
- **Dividir a oferta** e devolver o excesso para nova rodada (ADR-019, "Quantidade"), como na SPEC-010.
- **Motivo da recusa:** a recusa não pede motivo no MVP.
- **Cartões do que a instituição já recebeu** (segunda spec da HU #49) e o impacto do doador (HU #64).
- Contraproposta, pedido de quantidade diferente e escolher o doador (fora do escopo da HU).

## Riscos e perguntas

- **Quanto do aceite conta na necessidade.** A oferta tem itens em unidades, e a necessidade, uma quantidade em kg, litros, pacotes... Esta spec pede à instituição, no aceite, quanto da doação atende a necessidade, na unidade dela (CA-7 a CA-9). É uma proposta desta spec; se a equipe preferir outra regra, mudam o CA-7, o CA-8 e o CA-9. Não bloqueia o `CA-1`.
- **Frases da pontuação.** A tabela de "Contratos e integrações" é uma proposta; mudar as frases não muda o comportamento. Falta conferir com as telas 2.3 e 5.3 do Figma. Bloqueia só os textos do CA-5.
- **Dados para as frases.** A frase da equidade precisa dos dias sem doação e das aceitas nos últimos 30 dias da hora do cálculo: a proposta guarda esses dois números junto com os componentes da SPEC-010 (CA-7 de lá).
- **Ordem com a SPEC-010.** A implementação começa depois da SPEC-010. Não bloqueia nenhum `CA-N`.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (recusa, sem permissão, dado inválido) e um de borda (lista vazia, limite, fuso, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`

## Implementação

Branch `152-ver-aceitar-ou-recusar-a-proposta`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `packages/contratos/src/conexoes.test.ts`; `apps/api/test/propostas.e2e-spec.ts`; `apps/web/src/modulos/conexoes/conexoes.test.tsx` | ✅ |
| CA-2 | `apps/web/src/modulos/conexoes/conexoes.test.tsx` | ✅ |
| CA-3 | `apps/web/src/modulos/conexoes/conexoes.test.tsx` (com e sem pendentes) | ✅ |
| CA-4 | contratos; e2e; web | ✅ |
| CA-5 | `apps/api/src/modulos/conexoes/frases.spec.ts`; e2e; web | ✅ |
| CA-6 | contratos (descarta campos a mais); e2e (lista e detalhe sem dado do doador) | ✅ |
| CA-7 | e2e (proposta, necessidade e oferta); web (corpo enviado e aviso) | ✅ |
| CA-8 | e2e | ✅ |
| CA-9 | contratos; e2e (vazio, zero, negativo, acima, texto); web (nada enviado) | ✅ |
| CA-10 | e2e (a próxima rodada grava 0 dias e 1 aceita) | ✅ |
| CA-11 | e2e (`GET /api/ofertas` com `conectada`); `apps/web/src/modulos/ofertas/ofertas.test.tsx` | ✅ |
| CA-12 | e2e (devolve e não volta à mesma instituição); web (confirmação e aviso) | ✅ |
| CA-13 | e2e | ✅ |
| CA-14 | e2e (aceite e recusa de proposta respondida); web (sem os botões) | ✅ |
| CA-15 | e2e (prazo vencido); web (mensagem da api) | ✅ |
| CA-16 | e2e (GET, aceite e recusa de outra instituição) | ✅ |
| CA-17 | e2e (doador, admin e sem sessão) | ✅ |
| CA-18 | `apps/api/src/modulos/conexoes/propostas.service.spec.ts` | ✅ |
| CA-19 | 👁 uma coluna, `break-words` nos textos longos; conferir em 360 px na homologação | 👁 |

O painel da instituição (`/instituicao`) saiu do módulo `auth` e passou para o `conexoes`, com os botões "Necessidades" e "Propostas", como o painel do doador fica no `ofertas`.
