# ADR-026 · Avisar a instituição de cada proposta por e-mail e no painel

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Proposta por:** @AMorlin
- **Aceita por:** @AMorlin, 2026-12-05 (ADR-031)
- **Relacionadas:** #42, ADR-008, ADR-015, ADR-019, ADR-029

## Contexto

O ADR-019 dá à instituição um prazo para aceitar cada proposta, menor para perecíveis; vencido o prazo, a doação passa à próxima. O protótipo mostra propostas que vencem no mesmo dia ("Responda até hoje, 18:00", telas 2.3 e 5.9), mas nenhum ADR define como a instituição fica sabendo que recebeu uma proposta. Sem aviso, a instituição só descobre a proposta se abrir a plataforma por acaso, e o perecível tende a passar de mão em mão até vencer. O e-mail já está decidido (ADR-015) e o painel web e o PWA já existem no protótipo.

## Decisão

- Cada proposta nova gera dois avisos para a instituição:
  - um **e-mail** pelo Resend (ADR-015) para o e-mail de acesso da conta, com a categoria, a quantidade, o prazo para responder e o link da proposta. Sem nada que identifique o doador (ADR-008): nem nome, nem endereço, nem distância exata;
  - um **contador** de propostas aguardando resposta no item "Propostas" do menu e no painel, na web e no PWA.
- Se a proposta continuar sem resposta quando restar um quarto do prazo, a instituição recebe **um lembrete** por e-mail. Só um.
- O prazo mínimo de resposta é de **2 horas para perecível** e **24 horas para os demais**. Os valores iniciais ficam na configuração de prazos do admin (ADR-019) e a spec da conexão não aceita valor abaixo desses mínimos.
- Falha no envio do e-mail não muda o prazo nem desfaz a proposta (ADR-015): fica no log com o trace id, e o contador continua valendo.
- Notificação push do navegador fica fora desta decisão.

## Alternativas consideradas

- **Só o contador no painel:** sem dependência do e-mail, mas a instituição precisa abrir a plataforma para ver, e é justamente isso que não acontece no dia a dia de uma ONG.
- **Notificação push do PWA:** aviso mais imediato, mas exige service worker com chaves VAPID, permissão do usuário e, no iPhone, o app instalado; é infraestrutura demais para o primeiro ciclo. Pode entrar depois, como outro canal da mesma regra.
- **WhatsApp ou SMS:** é o canal que as ONGs mais leem, mas exige provedor pago, aprovação de modelos de mensagem e guardar o telefone do responsável, que é mais um dado pessoal sob a LGPD.

## Consequências

- **Ganhamos:** a instituição fica sabendo da proposta sem precisar abrir a plataforma; o prazo mínimo impede proposta que vence antes de alguém poder ver.
- **Pagamos:**
  - e-mail pode cair no spam ou ser lido tarde, e o perecível ainda pode vencer sem resposta (a doação passa à próxima, sem penalidade, como no ADR-019);
  - um agendador para os lembretes, além do que já acompanha os prazos;
  - mais envios no Resend, que contam na cota do plano.
- **Rever quando:** os dados mostrarem muitas propostas vencidas sem resposta (entra o push ou outro canal), ou o volume de e-mails passar da cota do Resend.
- **Regra no código:** módulo `conexoes` da api (envio na criação da proposta e lembrete pelo agendador de prazos); modelos de e-mail na api (ADR-015); contador no web; spec da conexão (prazos mínimos).

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (teste, lint, hook, AGENTS.md)
