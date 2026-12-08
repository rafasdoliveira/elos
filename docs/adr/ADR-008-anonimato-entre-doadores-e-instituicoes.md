# ADR-008 · Manter o anonimato entre doadores e instituições

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #5, ADR-006

## Contexto

O Prato Cheio conecta estabelecimentos comerciais que têm produtos para doar a ONGs e instituições sociais. Quando o doador escolhe a quem doar, as doações tendem a se concentrar nas organizações de maior visibilidade, e abre-se espaço para favorecimentos. A definição do projeto põe o anonimato entre doadores e instituições como um dos pilares da plataforma: quem conecta as ofertas às necessidades é a plataforma, não as partes.

## Decisão

- Doador e instituição não conhecem a identidade um do outro. Nome, razão social, CNPJ, endereço, contatos, logo ou qualquer dado que permita identificar uma parte não aparecem para a outra: nem em resposta da API, tela, notificação, e-mail, exportação, log ou URL.
- Identificador mostrado à outra parte é opaco: não sequencial e não derivado de CNPJ, nome ou endereço.
- A conexão entre oferta e necessidade é feita pela plataforma, e o critério não usa visibilidade, popularidade, porte da instituição nem relação anterior entre as partes. O critério em si é definido em spec.
- Revelar qualquer dado de uma parte à outra (por exemplo, para viabilizar a entrega) exige um ADR que diga em que momento, qual o mínimo revelado e por quê.

## Alternativas consideradas

- **Doador escolhe a instituição:** mais simples e dá ao doador o controle, mas é exatamente o que concentra as doações nas organizações mais conhecidas.
- **Anonimato só para o doador:** protege quem doa, mas a instituição ainda poderia buscar doadores fora da plataforma, e o favorecimento continua possível.
- **Identidade revelada logo após a conexão:** resolve a entrega, mas transforma a primeira conexão em relação direta, e as seguintes deixam de passar pelo critério da plataforma.

## Consequências

- **Ganhamos:** distribuição decidida por critério e não por visibilidade; proteção contra favorecimento; um princípio verificável em toda spec e todo PR.
- **Pagamos:** a entrega fica mais difícil (alguém precisa levar a doação sem que as partes se conheçam); toda tela, notificação e resposta da API precisa ser conferida contra vazamento de identidade; o suporte não pode simplesmente "pôr as partes em contato".
- **Perguntas abertas:** como a doação chega à instituição (entrega intermediada, ponto de coleta, parceiro de logística, revelação mínima após a conexão); se relatórios de impacto podem mostrar dados agregados por doador ou por instituição, e com qual agregação mínima.
- **Rever quando:** a logística de entrega for definida, ou a lei exigir identificar as partes (ex.: rastreabilidade de medicamentos).
- **Regra no código:** "Dados sensíveis e segurança" do `AGENTS.md`; o agente `revisor-codigo` confere vazamento de identidade como dado sensível; cada spec de tela, notificação ou API diz o que a outra parte vê.
