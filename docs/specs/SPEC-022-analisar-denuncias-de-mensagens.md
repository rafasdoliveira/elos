# SPEC-022 · Denunciar mensagens e analisar as denúncias

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #59
- **Issue:** #204
- **Tipo:** feat
- **Área:** api e web, módulo `mensagens` (botão de denúncia na conversa da SPEC-013) e módulo novo `denuncias` (tela do admin e item na barra lateral); `packages/contratos` (`denuncias.ts` e a resposta de `mensagens.ts`)
- **Origem:** HU #59; protótipo (#42), tela 4.3; fora de escopo da SPEC-013; decisões do dono de 2026-12-09 (motivo em lista com comentário; denúncia procedente oculta a mensagem)
- **ADRs relacionados:** ADR-008, ADR-014, ADR-018

## Problema

As mensagens da retirada (SPEC-013) bloqueiam telefone, e-mail, CNPJ e links, mas quem quer se identificar escreve o telefone por extenso ou o nome da organização. O ADR-018 põe a denúncia ao admin como segunda barreira, e manda rever a regra quando as denúncias mostrarem tentativa de revelar as partes. Hoje não há como denunciar uma mensagem nem tela para o admin analisar, então uma tentativa de quebrar o anonimato (ADR-008) ou um desrespeito fica sem resposta e sem registro.

## Quem usa

- **Responsável pela instituição** (perfil `instituicao`) e **responsável pelo doador** (perfil `empresa`), na conversa da retirada, para denunciar uma mensagem da outra parte.
- **Admin** (perfil `admin`), na tela "Denúncias", poucas vezes por semana, no computador.

## Contratos e integrações

As rotas nascem com esta spec; os schemas ficam em `packages/contratos/src/denuncias.ts`. As duas rotas de denúncia seguem as da conversa da SPEC-013: a instituição pelo id opaco da proposta, o doador pelo id opaco da oferta (ADR-008).

| Método | Caminho                                              | Perfil        | Uso                                              |
| ------ | ---------------------------------------------------- | ------------- | ------------------------------------------------ |
| POST   | `/api/propostas/:id/mensagens/:mensagemId/denuncia`  | `instituicao` | Denuncia uma mensagem do doador                  |
| POST   | `/api/ofertas/:id/mensagens/:mensagemId/denuncia`    | `empresa`     | Denuncia uma mensagem da instituição             |
| GET    | `/api/denuncias?situacao=aberta\|encerrada`          | `admin`       | Lista as denúncias de uma situação               |
| GET    | `/api/denuncias/:id`                                 | `admin`       | Uma denúncia, com a conversa inteira da conexão  |
| POST   | `/api/denuncias/:id/encerramento`                    | `admin`       | Encerra como procedente ou improcedente          |

As rotas de mensagens da SPEC-013 (`GET /api/propostas/:id/mensagens` e `GET /api/ofertas/:id/mensagens`) ganham, em cada mensagem, `denunciada` (só verdadeiro para quem denunciou) e `removida`; a mensagem removida chega sem o texto original.

**Motivos:** "Tenta revelar quem é", "Desrespeito ou ofensa" e "Outro". O comentário é opcional, de até 500 caracteres. A observação do admin é obrigatória, de até 500 caracteres.

## Critérios de aceite

### Denunciar (instituição e doador)

- **CA-1** · Dado a instituição na conversa da retirada com uma mensagem do doador, quando ela clica em "Denunciar" nessa mensagem, escolhe "Tenta revelar quem é", escreve um comentário e clica em "Enviar denúncia", então a api responde 201, o diálogo fecha, a tela mostra "Denúncia enviada. A administração vai analisar." e a mensagem passa a mostrar "Denunciada" no lugar do botão. O mesmo vale para o doador, na conversa da oferta, com uma mensagem da instituição.
- **CA-2** · Dado uma conversa, quando a tela mostra as mensagens, então só as da outra parte têm o botão "Denunciar"; e, dada a denúncia de uma mensagem do próprio lado ou de outra conversa, a api responde 404 com "Mensagem não encontrada." e não grava nada.
- **CA-3** · Dado o diálogo de denúncia, quando a pessoa clica em "Enviar denúncia" sem escolher o motivo, então a tela mostra "Escolha o motivo." e nada é enviado; e, dado um comentário com mais de 500 caracteres, a tela mostra "Escreva o comentário com até 500 caracteres."; a api responde 400 nos dois casos.
- **CA-4** · Dado uma mensagem já denunciada por quem a recebeu, quando a denúncia é enviada de novo, então a api responde 409 com "Você já denunciou esta mensagem." e não grava outra.
- **CA-5** · Dado uma mensagem denunciada, quando o autor dela abre a conversa, então nada muda para ele: a mensagem não traz "Denunciada" e a resposta da api para ele vem com `denunciada` falso.

### Analisar (admin)

- **CA-6** · Dado o admin com duas denúncias abertas, quando ele clica em "Denúncias" na barra lateral, então abre `/admin/denuncias` com o título "Denúncias", na aba "Abertas", da mais antiga à mais recente; cada denúncia mostra a data e a hora em Fortaleza ("09/12/2026 15:05"), o motivo, quem denunciou ("Doador" ou "Instituição"), o trecho denunciado (até 120 caracteres, com "…" quando corta) e a conexão pelo código "Conexão 1A2B3C4D" (os 8 primeiros caracteres do id opaco da proposta, em maiúsculas).
- **CA-7** · Dado nenhuma denúncia aberta, quando o admin abre a aba "Abertas", então vê "Nenhuma denúncia aberta."; e, na aba "Encerradas" sem nenhuma, "Nenhuma denúncia encerrada.".
- **CA-8** · Dado uma denúncia aberta, quando o admin clica nela, então abre `/admin/denuncias/:id` com o motivo, o comentário (ou "Sem comentário.") e a conversa inteira da conexão, em ordem, com cada mensagem só como "Doador" ou "Instituição" e a hora, e a denunciada marcada com "Mensagem denunciada"; a tela e a resposta não trazem nome, e-mail, CNPJ, endereço ou id de conta das partes (ADR-008).
- **CA-9** · Dado a denúncia aberta, quando o admin escolhe "Procedente", escreve a observação e clica em "Encerrar denúncia", então a api responde 200, grava o resultado, a observação, o id do admin e o momento, a tela mostra "Denúncia encerrada." e, na aba "Encerradas", a denúncia aparece com "Procedente", a observação, o e-mail do admin e a data e a hora do encerramento em Fortaleza.
- **CA-10** · Dado uma denúncia encerrada como procedente, quando a instituição ou o doador abre a conversa, então os dois veem "Mensagem removida pela moderação." no lugar do texto, e a resposta da api não traz o texto original; o admin, no detalhe da denúncia, continua vendo o texto original, marcado com "Removida".
- **CA-11** · Dado a denúncia aberta, quando o admin a encerra como "Improcedente", então a mensagem continua igual para os dois lados e a denúncia aparece em "Encerradas" com "Improcedente".
- **CA-12** · Dado o formulário de encerramento, quando o admin clica em "Encerrar denúncia" sem escolher o resultado, então vê "Escolha o resultado."; e, com a observação vazia ou com mais de 500 caracteres, "Escreva a observação, com até 500 caracteres."; nada é enviado, e a api responde 400 nos dois casos.
- **CA-13** · Dado dois admins com a mesma denúncia aberta, quando o segundo clica em "Encerrar denúncia" depois do primeiro, então a api responde 409 com "Esta denúncia já foi encerrada.", nada muda no encerramento do primeiro, e a tela passa a mostrar o resultado e a observação dele.
- **CA-14** · Dado uma denúncia criada ou encerrada, quando a ação termina, então o log registra `denuncia.criada` ou `denuncia.encerrada` com o id da conta e o perfil, sem o texto da mensagem, o motivo, o comentário ou a observação (ADR-014).
- **CA-15** · Dado uma sessão de doador ou de instituição, quando ela chama qualquer rota de `/api/denuncias`, então a api responde 403; sem sessão, 401.
- **CA-16** · Dado a tela de 360 px de largura, quando o admin abre a lista e o detalhe, e a instituição abre o diálogo de denúncia, então tudo cabe numa coluna, sem rolagem horizontal.

## Fora de escopo

- Suspender ou bloquear a conta pela denúncia (fora da HU #59).
- Detecção automática de linguagem ofensiva (fora da HU #59).
- Avisar quem denunciou, ou o autor, do resultado da análise.
- Avisar o admin por e-mail de uma denúncia nova; ele vê na tela.
- Reabrir ou mudar o resultado de uma denúncia encerrada.
- Denunciar a mensagem depois que a conversa some da tela; vale onde a conversa da SPEC-013 aparece.

## Riscos e perguntas

- **Motivo:** decidido em 2026-12-09: lista fixa ("Tenta revelar quem é", "Desrespeito ou ofensa", "Outro") com comentário opcional, para o admin contar as tentativas de identificação que o ADR-018 pede para acompanhar.
- **Procedente:** decidido em 2026-12-09: oculta a mensagem para os dois lados (CA-10), sem apagar o texto, que o admin continua vendo.
- **Tamanho:** são 16 critérios (XL). A denúncia (CA-1 a CA-5) é pré-requisito da análise e entra junto para a HU sair numa entrega só; se a equipe preferir, divide-se em duas specs pelos dois blocos, sem mudar os critérios.
- **O autor não é avisado:** com a mensagem oculta (CA-10), ele vê que foi removida, mas não quem denunciou nem o motivo; como só há duas partes na conversa, ele deduz que foi a outra. É o mínimo que o ADR-018 aceita, sem revelar identidade.

## Implementação

Branch `204-denunciar-mensagens-e-analisar-as-denuncias`. Arquivos de teste: contrato em `packages/contratos/src/denuncias.test.ts`; services em `apps/api/src/modulos/mensagens/mensagens.service.spec.ts` e `apps/api/src/modulos/denuncias/denuncias.service.spec.ts`; banco real em `apps/api/test/denuncias.e2e-spec.ts`; web em `apps/web/src/modulos/mensagens/denuncia.test.tsx` e `apps/web/src/modulos/denuncias/denuncias.test.tsx`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | contrato; e2e (instituição e doador); web (diálogo, aviso e "Denunciada") | ✅ |
| CA-2 | e2e (própria mensagem, outra conversa e id fora do formato); web (botão só na da outra parte) | ✅ |
| CA-3 | contrato; e2e (400); web | ✅ |
| CA-4 | service (inclusive duas denúncias ao mesmo tempo); e2e (409); web (recusa no diálogo) | ✅ |
| CA-5 | service; e2e (o autor recebe `denunciada` falso) | ✅ |
| CA-6 | service (denunciante, código e trecho de 120 caracteres); e2e (a ordem das abertas); web (pelo item da barra lateral) | ✅ |
| CA-7 | web (as duas abas vazias) | ✅ |
| CA-8 | service (só a mensagem desta denúncia marcada); e2e (sem dado das contas); web | ✅ |
| CA-9 | contrato; service; e2e (resultado, observação, admin e momento); web (detalhe e aba "Encerradas") | ✅ |
| CA-10 | service; e2e (os dois lados sem o texto); web (aviso da moderação na conversa e "Removida" no detalhe) | ✅ |
| CA-11 | e2e | ✅ |
| CA-12 | contrato; e2e (400); web | ✅ |
| CA-13 | service (409 e 404); e2e (o encerramento do primeiro fica); web (aviso e encerramento do outro) | ✅ |
| CA-14 | service (`denuncia.criada` e `denuncia.encerrada`, sem textos) | ✅ |
| CA-15 | e2e (doador e instituição nas três rotas, e sem sessão) | ✅ |
| CA-16 | 👁 uma coluna e quebra de texto longo; conferir em 360 px na homologação | 👁 |

Notas:

- **Quem denunciou:** não é guardado. Só quem recebeu a mensagem denuncia, então o denunciante é sempre o outro lado do autor, e a denúncia é uma por mensagem (índice único em `mensagemId`).
- **Mensagem removida:** o texto fica no banco para o admin; para os dois lados, a api manda `texto` vazio e `removida` verdadeiro, e a tela mostra "Mensagem removida pela moderação.".
- **SPEC-013:** a mensagem da conversa ganhou `denunciada` e `removida`; os testes que conferem que ela não traz dado de conta (contrato e e2e) passaram a esperar esses dois campos.
- **Encerramento:** o `updateMany` só muda a denúncia ainda aberta, então dois admins ao mesmo tempo não encerram os dois, sem trava de transação.

