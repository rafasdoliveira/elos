# ADR-031 · Deixar qualquer membro da equipe aceitar ADRs e aprovar specs, inclusive o autor

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Proposta por:** @rafasdoliveira
- **Aceita por:** @rafasdoliveira, 2026-12-05 (pelo dono, por exceção ao ADR-030, que pedia outro membro)
- **Relacionadas:** #70, #68, ADR-030

## Contexto

O ADR-030 deixou a equipe aceitar ADRs e aprovar specs, mas exigiu que quem aceita não seja o autor. Numa equipe de quatro pessoas, cada uma com outras tarefas, isso faz o documento esperar a leitura de um colega antes de virar issue e código. O dono decidiu que o ADR e a spec podem ser aceitos de forma independente, para o fluxo andar mais rápido. Este ADR substitui só a regra do autor no ADR-030. A lista da equipe e o registro de quem aceitou continuam valendo.

## Decisão

- Qualquer membro da equipe (`docs/README.md`, seção "Equipe") aceita um ADR ou aprova uma spec, **inclusive o autor**. Não é preciso a leitura de outro colega.
- A spec continua precisando do veredito "pronta para aprovar" da skill `revisar-spec` antes da aprovação.
- O aceite continua registrado no documento: **Aceita por** (ADR) ou **Aprovada por** (spec), com o login e a data.
- O agente de IA continua sem aceitar nem aprovar por conta própria. Ele só muda a situação com o pedido de um membro, ou com a aprovação dele no PR, e confere o login com `gh api user --jq .login`.
- O merge de PR e a prioridade das HUs continuam sendo do dono (ADR-007).
- No ADR-030 deixam de valer a regra "que não seja o autor" e as alternativas que dependiam dela. A lista da equipe, as duas formas de dar o aceite e os campos continuam valendo.

## Alternativas consideradas

- **Manter o ADR-030 (outra pessoa aceita):** dá uma segunda opinião em toda decisão, mas trava o fluxo quando os colegas estão ocupados.
- **Independente só para specs:** a spec andaria rápido, mas o ADR, que costuma destravar várias specs, continuaria esperando.
- **Voltar a ser só o dono:** uma pessoa decide tudo, e ela vira gargalo.

## Consequências

- **Ganhamos:** quem escreve o ADR ou a spec segue sem esperar ninguém, e a decisão continua registrada com o login e a data.
- **Pagamos:**
  - uma decisão pode entrar sem a leitura de mais ninguém;
  - a revisão do dono no merge vira o único ponto em que outra pessoa lê o documento;
  - uma decisão ruim só aparece depois, e corrigi-la custa um ADR novo ou uma spec revista.
- **Rever quando:** alguma decisão aceita sem leitura de outra pessoa precisar ser revertida, ou a equipe crescer.
- **Regra no código:**
  - seção "Equipe" e passo "Aprovar" do `docs/README.md`;
  - modelos `docs/modelos/adr.md` e `docs/modelos/spec.md`;
  - "Specs e decisões" e "Não faça" do `AGENTS.md`;
  - skills `registrar-decisao`, `revisar-spec` e `escrever-spec`.
