# ADR-019 · Conectar ofertas a necessidades por pontuação com equidade

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #23, ADR-008, ADR-018

## Contexto

O ADR-008 diz que a plataforma faz a conexão e proíbe usar visibilidade, popularidade, porte ou relação anterior entre as partes, mas deixa o critério para depois. O dono escolheu uma pontuação que inclui equidade: quem recebeu menos sobe.

## Decisão

- **Compatíveis:** necessidades abertas da mesma categoria, de instituição aprovada e da frente que aceita a categoria (medicamentos só para instituições da frente de saúde, ADR-020), dentro da distância máxima de entrega (ADR-018).
- **Pontuação** de cada necessidade compatível, de 0 a 100, soma ponderada de:
  - **prioridade** declarada pela instituição;
  - **urgência**: quanto mais perto do vencimento da oferta, mais pesa a proximidade;
  - **proximidade** entre doador e instituição;
  - **equidade**: quanto mais tempo desde a última doação recebida e menor o volume recebido nos últimos 30 dias, maior.
- Os pesos são configurados pelo admin, com histórico de quem mudou e quando; a configuração vale para as conexões seguintes.
- Empate: a necessidade mais antiga.
- **Aceite:** a necessidade de maior pontuação recebe a proposta e tem um prazo para aceitar (menor para perecíveis; valores em configuração). Recusa ou prazo vencido passa a proposta à próxima. No aceite, a instituição vê a cotação e escolhe entre entrega (paga por ela) e retirada combinada (ADR-018); se nenhuma acontecer no prazo de espera, a proposta passa à próxima, sem penalizar a anterior.
- **Quantidade:** se a oferta for maior que a necessidade, o restante volta para uma nova rodada; se for menor, a necessidade fica aberta com o que falta.
- **Explicável:** cada decisão grava a pontuação e cada componente, sem identidade das partes, para o admin auditar e a instituição entender ("prioridade alta, sem doações há 20 dias").
- O doador não escolhe a instituição nem vê para qual foi.

## Alternativas consideradas

- **Fila por ordem de cadastro:** fácil de auditar, mas ignora urgência e distância; perecíveis iriam longe demais.
- **Rodízio entre instituições:** distribui por igual, mas não considera quem precisa mais.
- **Admin decide:** controle humano, mas não escala e concentra o risco de favorecimento.

## Consequências

- **Ganhamos:** distribuição que considera necessidade, tempo e justiça, com motivo registrado.
- **Pagamos:** os pesos precisam de calibração; endereços precisam de coordenadas (geocodificação, definida na spec do cadastro); um processo que acompanha os prazos de aceite.
- **Rever quando:** os dados mostrarem concentração de doações apesar da equidade, ou instituições recusarem muitas propostas.
- **Regra no código:** módulo `conexoes` da api; a fórmula e os valores iniciais dos pesos e prazos ficam na spec da conexão.
