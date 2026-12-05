# ADR-020 · Aceitar só medicamentos isentos de prescrição, lacrados e para instituições de saúde

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #23, ADR-008, ADR-018, ADR-019

## Contexto

A frente de saúde inclui medicamentos, sujeitos à vigilância sanitária. A categoria estava bloqueada até haver regra. O dono escolheu aceitar só os isentos de prescrição.

## Decisão

- Só **medicamentos isentos de prescrição (MIPs)**. Medicamentos de prescrição, controlados, antimicrobianos, amostras grátis e manipulados são recusados na oferta.
- A oferta informa nome, princípio ativo, apresentação, lote, validade e fabricante. Só embalagem original lacrada, sem fracionamento; nada que precise de refrigeração (ADR-018).
- Validade mínima restante para ofertar, com valor definido na spec.
- Só instituições da **frente de saúde** com **responsável técnico** cadastrado (nome e número no conselho), conferido pelo admin na aprovação (ADR-021), recebem medicamentos.
- O lote e a validade ficam registrados na conexão, para rastrear um recolhimento; esse registro não identifica uma parte à outra.
- A categoria continua bloqueada no código até a spec de medicamentos citar a norma sanitária em que se baseia e ser revista por um farmacêutico; a spec define a validade mínima e a lista de exclusões.

## Alternativas consideradas

- **Bloquear medicamentos no MVP:** menos risco, mas deixa a frente de saúde sem o recurso que mais falta às instituições.
- **Incluir os de prescrição (exceto controlados):** atende mais, mas exige receita, farmacêutico na dispensação e muito mais regra.

## Consequências

- **Ganhamos:** a frente de saúde com o tipo de medicamento de menor risco, com rastreio de lote.
- **Pagamos:** campos a mais na oferta e no cadastro da instituição; dependência de revisão por farmacêutico antes do código.
- **Rever quando:** a norma mudar, ou houver parceria com farmacêutico para ampliar as categorias.
- **Regra no código:** "Medicamentos" em "Dados sensíveis e segurança" do `AGENTS.md`; módulo `ofertas` e a spec de medicamentos.
