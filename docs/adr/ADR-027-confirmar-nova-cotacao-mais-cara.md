# ADR-027 · Pedir à instituição a confirmação de uma nova cotação de entrega mais cara

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Proposta por:** @AMorlin
- **Aceita por:** @AMorlin, 2026-12-05 (ADR-031)
- **Relacionadas:** #42, ADR-018, ADR-019, ADR-022, ADR-026

## Contexto

Pelo ADR-018, a instituição paga a entrega e confirma o valor da cotação ao aceitar a proposta. Quando não há entregador, a plataforma cota de novo periodicamente; quando o entregador cancela, faz um novo pedido. O ADR-018 não diz o que acontece se a nova cotação sair com valor diferente do confirmado. O protótipo (tela 2.10) mostra a cotação subindo de R$ 24,90 para R$ 26,40 sem pedir nada à instituição, que pagaria mais sem ter concordado. Mesmo com o pagamento simulado, a regra precisa estar certa para quando houver pagamento real.

## Decisão

- O valor que a instituição confirmou no aceite é o **teto** da entrega daquela conexão.
- Nova cotação **igual ou menor** que o teto: o pedido segue sozinho, o novo valor fica registrado e aparece na tela da entrega.
- Nova cotação **maior** que o teto: o pedido não é feito, e a entrega passa à situação "aguardando confirmação do novo valor". A instituição vê o valor confirmado e o novo, e escolhe entre:
  - **confirmar** o novo valor, que passa a ser o teto;
  - **trocar para a retirada combinada** (ADR-018);
  - **desistir** da doação, que passa à próxima instituição.
- A instituição é avisada pelos mesmos canais da proposta (ADR-026). O tempo para responder conta dentro do prazo de espera do ADR-018; vencido sem resposta, a doação passa à próxima instituição.
- Trocar para a retirada ou desistir por causa do custo não reduz a pontuação (como no ADR-018).
- A conexão registra cada valor confirmado, quem confirmou e quando. O pagamento continua simulado.
- Este ADR complementa a seção "Espera" do ADR-018 e não substitui nenhuma parte dele.

## Alternativas consideradas

- **Seguir sempre automático com o novo valor:** mais simples, mas a instituição paga mais sem ter concordado, o que seria um problema real assim que houvesse cobrança de verdade.
- **Tolerância automática (por exemplo, até 10% a mais):** menos interrupções para a instituição, mas o limite é arbitrário e soma valores ao longo de várias recotações.
- **A plataforma absorve a diferença:** a melhor experiência para a instituição, mas o projeto não tem caixa nem meio de pagamento próprio.

## Consequências

- **Ganhamos:** a instituição nunca paga mais do que concordou; a regra continua valendo quando o pagamento for real.
- **Pagamos:**
  - uma situação a mais na entrega, no contrato entre a api e o serviço de entregas e na tela;
  - mais um cenário para testar e para o simulador provocar (cancelamento seguido de cotação mais cara);
  - em perecíveis, a espera pela confirmação consome parte da validade.
- **Rever quando:** houver pagamento real (o teto vira pré-autorização no meio de pagamento), ou os dados mostrarem que quase toda nova cotação é confirmada (cabe uma tolerância automática).
- **Regra no código:** situação da entrega em `apps/entregas`; `packages/contratos/src/entregas.ts`; tela de entrega no web (protótipo 2.10); spec da entrega.

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (teste, lint, hook, AGENTS.md)
