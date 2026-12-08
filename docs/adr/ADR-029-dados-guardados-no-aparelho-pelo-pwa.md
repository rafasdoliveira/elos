# ADR-029 · Guardar no aparelho só o necessário para consultar sem conexão, e apagar ao sair

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Proposta por:** @AMorlin
- **Aceita por:** @AMorlin, 2026-12-05 (ADR-031)
- **Relacionadas:** #42, ADR-008, ADR-012, ADR-013, ADR-018, ADR-026

## Contexto

O protótipo mobile (seção 5, tela 5.9) é um PWA que mostra a última lista guardada quando o celular está sem conexão, e só aceita ou recusa com conexão. Nenhum ADR diz o que fica guardado no aparelho. O celular pode ser de uso compartilhado na ONG, e o que fica nele inclui dados protegidos pelo anonimato (o endereço de retirada é uma exceção temporária do ADR-018) e dados pessoais sob a LGPD. Ao mesmo tempo, a retirada acontece na rua, onde o sinal pode faltar justamente quando é preciso mostrar o código ao doador.

## Decisão

- O web é instalável como PWA, com service worker que guarda os arquivos do app e só estas respostas da api:
  - as listas de propostas, necessidades e ofertas do próprio perfil, sem mensagens;
  - para a instituição, o **código de retirada e o endereço de retirada** da retirada em andamento, para funcionar sem sinal na hora da retirada.
- Nada mais é guardado: nem mensagens, nem dados de cadastro, nem tokens (a sessão continua só em cookie httpOnly, ADR-012).
- Sem conexão, a tela mostra a hora da última atualização, e toda ação (aceitar, recusar, escolher entrega ou retirada, confirmar retirada, enviar mensagem) fica bloqueada com a explicação. Não há fila de ações para enviar depois.
- O que foi guardado vale no máximo **24 horas**. O código e o endereço de retirada são apagados assim que a retirada termina ou a doação passa a outra instituição.
- Ao sair da conta, ou quando a api responder que a sessão acabou, o app apaga tudo o que guardou.
- A biblioteca do service worker é escolhida na spec, seguindo o ADR-013.

## Alternativas consideradas

- **Sem modo offline:** nada guardado no aparelho, mas sem sinal a instituição não consegue mostrar o código na retirada nem ver o prazo de uma proposta.
- **Offline completo, com fila de ações:** a instituição poderia aceitar sem sinal, mas o aceite precisa ser decidido no servidor, dentro do prazo e para uma instituição só (ADR-019); a fila criaria aceites que já não valem.
- **App nativo:** mais controle sobre o armazenamento, mas exige publicar nas lojas e manter dois códigos.

## Consequências

- **Ganhamos:** a retirada funciona sem sinal; o que fica no aparelho é pouco, tem validade e some ao sair.
- **Pagamos:**
  - service worker é fonte conhecida de bug de cache (o usuário fica com uma versão velha do app); a atualização precisa ser tratada na spec;
  - num celular sem bloqueio de tela, o que está guardado fica visível até alguém sair da conta;
  - testes e2e a mais para o modo sem conexão.
- **Rever quando:** entrar a notificação push (ADR-026), ou a LGPD ou uma auditoria pedirem criptografia do que fica no aparelho.
- **Regra no código:** `apps/web` (configuração do service worker e limpeza ao sair); spec do PWA; o agente `revisor-codigo` confere que nenhuma rota de mensagens ou de cadastro entra no cache.

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (teste, lint, hook, AGENTS.md)
