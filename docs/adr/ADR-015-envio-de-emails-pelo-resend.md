# ADR-015 · Enviar e-mails pelo Resend

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #15, ADR-008, ADR-012, ADR-014

## Contexto

A plataforma envia e-mails de confirmação de cadastro e recuperação de senha (ADR-012), avisos de conexões e alertas do Grafana (ADR-014). Um servidor próprio enviando e-mail cai em spam sem reputação de IP. O dono escolheu o Resend.

## Decisão

- A api envia pelo SDK do Resend, atrás de uma interface própria (`EnvioDeEmail` em `src/compartilhado/email/`). Módulos dependem da interface, nunca do SDK.
- Fora de produção e homologação (desenvolvimento local, testes e CI), a implementação grava o e-mail no log em vez de enviar; nos testes, um falso que guarda os envios.
- Remetente num subdomínio verificado no Resend (`nao-responda@mail.<dominio>`, com SPF, DKIM e DMARC no DNS). Homologação só envia para endereços de uma lista permitida, para não mandar e-mail a pessoas reais.
- Os modelos de e-mail ficam na api, em texto e HTML simples, em português. Nenhum e-mail leva a identidade da outra parte (ADR-008).
- Falha no envio não desfaz a ação: é registrada no log com o trace id; reenvio automático fica para quando houver fila.
- A chave da api é secret por ambiente (`HOMOLOGACAO_RESEND_CHAVE`, `PRODUCAO_RESEND_CHAVE`). O Grafana usa o SMTP do Resend para os alertas.

## Alternativas consideradas

- **SMTP próprio no servidor:** sem custo, mas IP sem reputação vai para spam e exige manutenção.
- **Amazon SES ou SendGrid:** consolidados, mas pedem conta e configuração maiores para o volume do projeto.

## Consequências

- **Ganhamos:** entrega confiável, sem operar servidor de e-mail; trocar de provedor é trocar uma implementação.
- **Pagamos:** dependência de um serviço externo e dos limites do plano gratuito (3.000 e-mails por mês e 100 por dia, conferir na contratação).
- **Rever quando:** o volume passar do plano gratuito.
- **Regra no código:** `src/compartilhado/email/` na api; C1 e C2 em `docs/arquitetura/`.
