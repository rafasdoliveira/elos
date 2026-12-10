# SPEC-023 · Avisar o serviço de entregas por webhook assinado

- **Situação:** implementada
- **Dono:** @rafasdoliveira
- **Autor:** @daniazevedo7
- **Aprovada por:** @daniazevedo7, 2026-12-09
- **Data:** 2026-12-09
- **HU:** #60
- **Issue:** #211
- **Tipo:** feat
- **Área:** `apps/simulador-entregas` (envio dos eventos e novas tentativas), `apps/entregas` (rota `POST /provedor/eventos` e a consulta que vira rede de segurança), `packages/contratos` (`simulador-entregas.ts`)
- **Origem:** HU #60, segunda das três specs da divisão de 2026-12-09 (comentário na HU); fora de escopo da SPEC-017 e da SPEC-019; decisão do dono de 2026-12-09 (a consulta fica como rede de segurança)
- **ADRs relacionados:** ADR-022, ADR-018, ADR-014, ADR-008

## Problema

O simulador (SPEC-017) muda a situação dos pedidos, mas não avisa ninguém: o `apps/entregas` descobre a mudança perguntando a cada 15 segundos (SPEC-019), o que uma plataforma de entrega real não aceitaria e que deixa sem exercício o que o ADR-022 quis testar: assinatura, idempotência e novas tentativas. Sem o webhook, a instituição só fica sabendo da coleta e da entrega pela consulta, e a terceira spec da HU (painel do operador) não tem histórico de avisos para mostrar.

## Quem usa

- **O `apps/simulador-entregas`**, que envia um evento a cada mudança de situação de um pedido.
- **O `apps/entregas`**, que recebe, confere e repassa a situação à api, como já faz hoje (SPEC-019).
- Ninguém usa tela nesta spec: a instituição continua vendo a situação pela api, e o operador verá o histórico no painel (terceira spec da HU #60).

## Contratos e integrações

A rota e os formatos nascem com esta spec; os schemas ficam em `packages/contratos/src/simulador-entregas.ts` (ADR-022). As duas pontas andam só pela rede interna do ambiente.

| Método | Caminho                          | Quem chama  | Uso                                         |
| ------ | -------------------------------- | ----------- | ------------------------------------------- |
| POST   | `/provedor/eventos` (`apps/entregas`) | simulador | Recebe a mudança de situação de um pedido |
| POST   | `/interno/entregas/eventos` (api) | `apps/entregas` | Já existe (SPEC-019): o aviso à api continua igual |

**Evento:** `id` (UUID, um por mudança), `pedido` (o `ENT-XXXX` da SPEC-017), `referencia` (a referência opaca do `apps/entregas`), `situacao`, `motivoDoCancelamento` (só no `cancelado`) e `em` (data e hora ISO da mudança). Sem endereço, contato nem dado das partes (ADR-008, ADR-022).

**Assinatura:** `X-Timestamp` com os segundos desde 1970 no envio e `X-Assinatura` com `sha256=` seguido do HMAC-SHA256 em hexadecimal de `<X-Timestamp>.<corpo>`, com o segredo `SIMULADOR_SEGREDO_DO_WEBHOOK`, o mesmo nas duas aplicações do ambiente. O trace id vai no `X-Trace-Id` (ADR-014).

**Novas tentativas:** 1, 2, 4, 8, 16 e 30 minutos depois da tentativa anterior, e depois a cada 60 minutos, até 24 horas depois da primeira. Cada tentativa espera a resposta por até 10 segundos.

## Critérios de aceite

### Envio (simulador)

- **CA-1** · Dado um pedido que muda de situação (pelo avanço automático ou por cancelamento), quando a mudança é gravada, então o simulador envia `POST <ENTREGAS_URL>/provedor/eventos` com o evento e os cabeçalhos `X-Timestamp`, `X-Assinatura` e `X-Trace-Id` descritos em "Contratos e integrações", e o corpo não traz endereço nem contato.
- **CA-2** · Dado o envio de um evento, quando o `apps/entregas` responde 2xx, então o simulador grava a tentativa (número 1, momento e status da resposta), marca o evento como entregue e não o envia de novo.
- **CA-3** · Dado o envio de um evento, quando a resposta não é 2xx, a conexão falha ou não há resposta em 10 segundos, então o simulador grava a tentativa com o status ou "sem resposta" e envia de novo nos intervalos de "Contratos e integrações", com o mesmo `id` e uma assinatura nova.
- **CA-4** · Dado um evento sem resposta 2xx por 24 horas desde a primeira tentativa, quando chega a hora da próxima, então o simulador marca o evento como esgotado, não tenta mais e registra `webhook.esgotado` no log.
- **CA-5** · Dado um evento com nova tentativa marcada, quando o simulador reinicia antes da hora, então a tentativa sai na hora marcada, porque eventos e tentativas ficam no banco do simulador.

### Recebimento (`apps/entregas`)

- **CA-6** · Dado um evento com assinatura válida, `X-Timestamp` de até 5 minutos e `id` novo, de uma entrega que o serviço conhece, quando ele chega, então o serviço responde 200, grava a situação e o momento da entrega e avisa a api em `/interno/entregas/eventos` como na SPEC-019.
- **CA-7** · Dado um evento cujo `id` já foi recebido, quando ele chega de novo, então o serviço responde 200 e nada muda: nem a entrega nem um novo aviso à api.
- **CA-8** · Dado um evento sem `X-Assinatura` ou com assinatura que não confere com o corpo, quando ele chega, então o serviço responde 401 com "Assinatura inválida." e nada muda.
- **CA-9** · Dado um evento com `X-Timestamp` mais de 5 minutos antes ou depois do relógio do serviço, quando ele chega, então o serviço responde 401 com "Evento fora do prazo." e nada muda.
- **CA-10** · Dado um evento com assinatura válida e corpo fora do contrato, quando ele chega, então o serviço responde 400 com "Evento inválido." e nada muda.
- **CA-11** · Dado um evento mais antigo que a situação que o serviço já tem (o `em` anterior ao da última mudança gravada), ou de uma entrega que já chegou a `entregue`, `sem-entregador` ou `cancelado`, quando ele chega, então o serviço responde 200, guarda o `id` e não muda a entrega: um `coletado` atrasado não desfaz um `entregue`.
- **CA-12** · Dado um evento de uma referência que o serviço não conhece, quando ele chega, então o serviço responde 200 sem efeito e registra `evento.ignorado`, para o simulador não tentar por 24 horas.
- **CA-13** · Dado a rota `/provedor/eventos`, quando ela é chamada com a assinatura válida e sem o token de serviço, então ela aceita; e as demais rotas do serviço continuam exigindo o `ENTREGAS_TOKEN` (SPEC-019).

### Rede de segurança e configuração

- **CA-14** · Dado uma entrega fora das situações finais e sem nenhum evento recebido há mais de 5 minutos, quando passa a rodada de consulta, que agora roda a cada 5 minutos e não mais a cada 15 segundos, então o serviço consulta o simulador, grava a mudança e avisa a api; a entrega com evento nos últimos 5 minutos não é consultada.
- **CA-15** · Dado o simulador ou o `apps/entregas` sem `SIMULADOR_SEGREDO_DO_WEBHOOK`, ou com menos de 32 caracteres, quando a aplicação sobe, então ela não sobe e o erro diz "SIMULADOR_SEGREDO_DO_WEBHOOK precisa de 32 caracteres ou mais.".
- **CA-16** · Dado qualquer envio, recebimento ou recusa, quando o log é gravado, então ele registra `webhook.enviado`, `webhook.falhou` ou `webhook.esgotado` (simulador) e `evento.recebido`, `evento.repetido`, `evento.recusado` ou `evento.ignorado` (`apps/entregas`), com o pedido, a situação e o número da tentativa quando houver, sem o corpo, o segredo, a assinatura, endereço ou contato (ADR-014).

## Fora de escopo

- O histórico de eventos e tentativas no painel do operador e o reenvio manual: terceira spec da HU #60, que usa o que esta grava.
- Troca do segredo sem parar as aplicações (dois segredos válidos ao mesmo tempo).
- Webhook de cotação ou de outros acontecimentos além da mudança de situação do pedido.
- Plataforma de entrega real (ADR-018, ADR-022).
- Mudanças nas telas da instituição e do doador: a situação continua chegando à api pelo mesmo aviso da SPEC-019.

## Riscos e perguntas

- **Consulta:** decidido em 2026-12-09: fica como rede de segurança a cada 5 minutos, só para a entrega sem evento há mais de 5 minutos (CA-14).
- **Ordem dos eventos:** o simulador não segura um evento até o anterior ser entregue; quem garante a ordem é o `apps/entregas`, que ignora o evento mais antigo que a situação gravada (CA-11).
- **Relógios:** a janela de 5 minutos do CA-9 depende dos relógios do simulador e do serviço de entregas, que rodam no mesmo servidor em cada ambiente.
- **Tamanho:** são 16 critérios (XL), divididos entre o envio e o recebimento; se a equipe preferir, divide-se em duas specs pelos dois blocos, sem mudar os critérios.

## Pendências de outros times

- **Segredo por ambiente:** `SIMULADOR_SEGREDO_DO_WEBHOOK` precisa existir em homologação e em produção, nas duas aplicações. Como o `ENTREGAS_TOKEN`, ele é sorteado pelo Terraform (`random_password`), sem secret no GitHub; a mudança no Terraform, no `docker-compose.yml` e no `.env.example` é a #210, que precisa entrar antes desta implementação.

## Implementação

Branch `211-avisar-o-servico-de-entregas-por-webhook-assinado`.

| Critério | Teste | Situação |
| -------- | ----- | -------- |
| CA-1 | `apps/simulador-entregas/test/webhooks.e2e-spec.ts`; `packages/contratos/src/simulador-entregas.test.ts` | ✅ |
| CA-2 | `apps/simulador-entregas/test/webhooks.e2e-spec.ts` | ✅ |
| CA-3 | `apps/simulador-entregas/test/webhooks.e2e-spec.ts` | ✅ |
| CA-4 | `apps/simulador-entregas/test/webhooks.e2e-spec.ts` | ✅ |
| CA-5 | `apps/simulador-entregas/test/webhooks.e2e-spec.ts` | ✅ |
| CA-6 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-7 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-8 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-9 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-10 | `apps/entregas/test/eventos.e2e-spec.ts`; `packages/contratos/src/simulador-entregas.test.ts` | ✅ |
| CA-11 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-12 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-13 | `apps/entregas/test/eventos.e2e-spec.ts` | ✅ |
| CA-14 | `apps/entregas/src/modulos/entregas/acompanhamento.service.spec.ts` | ✅ |
| CA-15 | `apps/simulador-entregas/src/modulos/webhooks/webhooks.service.spec.ts`; `apps/entregas/src/modulos/entregas/eventos.service.spec.ts` | ✅ |
| CA-16 | `apps/simulador-entregas/test/webhooks.e2e-spec.ts`; `apps/entregas/src/modulos/entregas/eventos.service.spec.ts` | ✅ |

O evento é criado na mesma transação da mudança de situação e enviado por uma rodada a cada 5 segundos, que retoma sozinha depois de um reinício (CA-5).

