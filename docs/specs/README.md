# Specs

O que cada funcionalidade faz, em critérios de aceite verificáveis (`CA-N`). Toda spec nasce de uma história de usuário (HU), uma issue com a label `historia` (ADR-006). O fluxo (escrever, revisar, aprovar, implementar) está em [`docs/README.md`](../README.md); o modelo, em [`docs/modelos/spec.md`](../modelos/spec.md).

Spec nova: próximo número livre da tabela, sem reaproveitar números. Ao mudar a situação de uma spec, atualize a linha aqui.

| Spec | Título | HU | Situação | Issue |
| ---- | ------ | -- | -------- | ----- |
| [SPEC-001](SPEC-001-cadastrar-doador-pelo-cnpj.md) | Cadastrar estabelecimento doador pelo CNPJ | #45 | implementada | #75, #125 |
| [SPEC-002](SPEC-002-entrar-e-recuperar-o-acesso.md) | Entrar e recuperar o acesso | #48 | implementada | #109 |
| [SPEC-003](SPEC-003-aprovar-ou-recusar-cadastros-de-doador.md) | Aprovar ou recusar cadastros de doador | #47 | implementada | #124 |
| [SPEC-004](SPEC-004-cadastrar-instituicao-pelo-cnpj.md) | Cadastrar instituição pelo CNPJ | #46 | aprovada | #130 |
| [SPEC-005](SPEC-005-aprovar-ou-recusar-cadastros-de-instituicao.md) | Aprovar ou recusar cadastros de instituição | #47 | implementada | #134 |
| [SPEC-006](SPEC-006-registrar-e-acompanhar-necessidades.md) | Registrar e acompanhar necessidades | #49 | implementada | #137 |
| [SPEC-007](SPEC-007-publicar-oferta-de-excedente.md) | Publicar oferta de excedente | #50 | implementada | #139 |
| [SPEC-008](SPEC-008-acompanhar-minhas-ofertas.md) | Acompanhar e cancelar minhas ofertas | #51 | implementada | #142 |
| [SPEC-009](SPEC-009-convidar-administradores.md) | Convidar e desativar administradores | #62 | implementada | #145 |
| [SPEC-010](SPEC-010-calcular-a-conexao-e-propor.md) | Calcular a conexão e propor a doação | #52 | implementada | #151 |
| [SPEC-011](SPEC-011-responder-a-proposta.md) | Ver, aceitar ou recusar a proposta de doação | #52 | implementada | #152 |
| [SPEC-012](SPEC-012-retirar-a-doacao-pelo-codigo.md) | Retirar a doação pelo código | #58 | implementada | #160 |
| [SPEC-013](SPEC-013-combinar-a-retirada-por-mensagens.md) | Combinar a retirada por mensagens anônimas | #57 | implementada | #162 |
| [SPEC-014](SPEC-014-ver-o-impacto-da-plataforma.md) | Ver o impacto da plataforma | #63 | implementada | #164 |
| [SPEC-015](SPEC-015-ver-o-impacto-do-meu-estabelecimento.md) | Ver o impacto do meu estabelecimento | #64 | implementada | #165 |
| [SPEC-016](SPEC-016-ver-o-que-a-instituicao-recebeu.md) | Ver o que a instituição recebeu | #49 | implementada | #179 |
| [SPEC-017](SPEC-017-api-do-provedor-simulado.md) | Cotar, pedir e acompanhar entregas no provedor simulado | #60 | implementada | #184 |
| [SPEC-018](SPEC-018-usar-o-app-no-celular.md) | Usar o app no celular, inclusive sem conexão | #61 | implementada | #190 |
| [SPEC-019](SPEC-019-escolher-entre-entrega-e-retirada.md) | Escolher entre entrega e retirada | #54 | implementada | #199 |
| [SPEC-020](SPEC-020-situacao-e-destino-das-ofertas.md) | Ver a situação e o destino anônimo das minhas ofertas | #51 | implementada | #197 |
| [SPEC-021](SPEC-021-ajustar-pesos-e-prazos.md) | Ajustar pesos e prazos da pontuação | #53 | implementada | #201 |
| [SPEC-022](SPEC-022-analisar-denuncias-de-mensagens.md) | Denunciar mensagens e analisar as denúncias | #59 | implementada | #204 |
| [SPEC-023](SPEC-023-webhooks-do-simulador.md) | Avisar o serviço de entregas por webhook assinado | #60 | implementada | #211 |
| [SPEC-024](SPEC-024-painel-do-operador.md) | Operar os pedidos no painel do simulador | #60 | implementada | #217 |
| [SPEC-025](SPEC-025-acompanhar-a-entrega.md) | Acompanhar a entrega e tentar de novo quando ela falha | #55 | implementada | #219 |
| [SPEC-026](SPEC-026-decidir-e-encerrar-a-entrega-que-falha.md) | Decidir sobre a entrega mais cara e passar a doação adiante | #55 | implementada | #222 |
| [SPEC-027](SPEC-027-configurar-a-simulacao-de-entregas.md) | Configurar a simulação de entregas | #60 | implementada | #225 |
| [SPEC-028](SPEC-028-acompanhar-a-coleta-da-entrega.md) | Acompanhar a coleta da entrega | #56 | implementada | #231 |
| [SPEC-029](SPEC-029-apresentar-o-elos-na-pagina-inicial.md) | Apresentar o Elos na página inicial | #264 | implementada | #266 |
| [SPEC-030](SPEC-030-refazer-a-pagina-inicial.md) | Refazer a página inicial | #280 | implementada | #282 |
| [SPEC-031](SPEC-031-mostrar-a-quantidade-da-doacao.md) | Mostrar a quantidade da doação na proposta | #290 | aprovada | - |
| [SPEC-032](SPEC-032-acompanhar-ofertas-necessidades-e-conexoes.md) | Acompanhar ofertas, necessidades e conexões como administrador | #293 | aprovada | - |
| [SPEC-033](SPEC-033-auditar-uma-conexao.md) | Auditar uma conexão como administrador | #293 | aprovada | - |
