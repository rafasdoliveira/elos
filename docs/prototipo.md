# Protótipo navegável

- **Arquivo:** [Elos · Protótipo no Figma](https://www.figma.com/design/0PLpXOXi4qGUunm75SFgDA)
- **Atualizado em:** 2026-12-10
- **Relacionados:** #25, #42, #43, #67, ADR-008, ADR-012, ADR-018 a ADR-022

Protótipo com dados fictícios, feito antes das HUs e specs para validar os fluxos dos três perfis. Não é spec: o que vale para o código são os critérios de aceite das specs que nascerem dele.

## Páginas do arquivo

| Página       | O que tem                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Capa         | Título do arquivo e por onde começar                                                                 |
| Fundamentos  | Variáveis do tema do shadcn/ui (cores claro e escuro, espaçamento, raio), estilos de texto e sombra  |
| Componentes  | Botão, badge, alerta, campo, área de texto, seleção, checkbox, cartão de métrica, mensagem, célula de tabela, aba e lista de abas, diálogo, item de navegação e item de aba com contador opcional, barra lateral por perfil (inclusive a do simulador de entregas), cartão de tela (do mapa) e ícones (Lucide); no mobile, barra de status, barra superior, barra de abas por perfil e banner de instalação |
| Telas        | Mapa do sistema, 30 telas desktop de 1440 × 900, 17 telas mobile (PWA) de 390 × 844 e 4 telas do simulador de entregas, ligadas por cliques |
| Arquitetura  | Primeira imagem da arquitetura (#27), com o k3s do ADR-025; desde a #255 a `docs/arquitetura/visao-geral.png` sai do Mermaid de `visao-geral.mmd` |

As variáveis têm o nome CSS do `apps/web/src/index.css` no code syntax (`var(--primary)`), para a tela virar código com os mesmos tokens.

## Visão geral

A seção **0 · Visão geral** da página Telas tem o mapa do protótipo: o ciclo de uma doação em seis etapas (cadastro, necessidade e oferta, conexão, proposta, entrega ou retirada, concluída), as telas de cada perfil com o que cada uma mostra, e as regras que valem em todas as telas e, por último, como a entrega acontece entre o Elos e o simulador de entregas. Cada cartão do mapa leva à tela.

## Telas

| Fluxo                | Telas                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| Entrada e cadastro   | Entrar; Cadastro com consulta do CNPJ e responsável técnico da frente de saúde; Cadastro em análise; Cadastro com consulta do CNPJ pendente; Confirme seu e-mail; Recuperar senha; Definir nova senha; Cadastro recusado com o motivo |
| Instituição          | Painel; Necessidades (lista com abas: abertas, em andamento, atendidas); Nova necessidade; Proposta com a pontuação explicada e a escolha entre entrega e retirada; Recusar proposta (diálogo); Propostas (lista com abas: aguardando resposta, aceitas, encerradas); Proposta só com retirada (itens refrigerados); Retirada combinada com código e mensagens; Entrega em andamento, sem entregador, cancelada pelo entregador e concluída |
| Doador               | Painel; Ofertas (lista com abas, destino sempre anônimo, uma linha por parte quando a oferta é dividida); Nova oferta com itens, peso e dimensões; Confirmação da retirada pelo código; Entrega em andamento com o código da entrega |
| Admin                | Aprovações de cadastro; Aprovação com consulta do CNPJ pendente (frente de saúde com responsável técnico); Recusar cadastro (diálogo com motivo); Pesos da pontuação; Denúncias |

## Simulador de entregas

A seção **6 · Simulador de entregas (aplicação externa)** desenha o painel do operador da aplicação que faz o papel da plataforma de entrega (como Uber ou 99), em `apps/simulador-entregas` (ADR-022). Usa o mesmo tema, com a marca "Entregas Simuladas" para deixar claro que é outro sistema.

| Tela                     | O que mostra                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| 6.1 Pedidos              | Pedidos recebidos do serviço de entregas, métricas e falhas                                     |
| 6.2 Pedido               | Pontos de coleta e entrega sem nomes, controles da simulação e webhooks enviados com as respostas |
| 6.3 Simular cancelamento | Diálogo que envia o evento de cancelamento                                                      |
| 6.4 Configuração         | Tarifas por veículo, tempos, falhas simuladas, URL do webhook e segredo da assinatura          |

Os controles do pedido levam às telas da instituição, para ver o efeito de cada evento: "Marcar como entregue" abre a 2.11, "Simular sem entregador" a 2.9 e o cancelamento a 2.10.

## Mobile (PWA)

A seção **5 · Mobile (PWA)** mostra o app instalado no celular, para instituição e doador. O admin usa só a versão desktop.

| Perfil      | Telas                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Entrada     | Entrar, com o banner "Instalar o Elos" (convite de instalação do PWA); Recuperar senha; Nova senha; Confirme seu e-mail; Cadastro recusado |
| Instituição | Início; Necessidades; Nova necessidade; Proposta com a pontuação e a escolha entre entrega e retirada; Retirada com QR code; Mensagens; Sem conexão |
| Doador      | Início; Ofertas; Nova oferta; Confirmação da retirada lendo o QR code ou digitando o código; Mensagens  |

- A barra lateral vira barra de abas no rodapé, uma por perfil; a ação principal da tela fica num botão flutuante acima dela.
- Sem conexão, o app mostra a última lista guardada e, para a instituição, o código e o endereço da retirada em andamento; aceitar, recusar e enviar mensagens precisam de conexão, porque a resposta só vale quando chega ao servidor, dentro do prazo (ADR-029).
- O doador confirma a retirada pela câmera (QR code) ou digitando o código.

Para navegar, abra a página **Telas** e use o modo de apresentação: há um ponto de partida por fluxo (Visão geral, Entrada e cadastro, Instituição, Doador, Admin, Mobile · Instituição, Mobile · Doador e Simulador de entregas). A barra lateral leva às telas do mesmo perfil, e "sair" volta para o login.

## Regras que as telas mostram

- O doador nunca vê a instituição: o destino aparece como "Instituição atendida pelo Elos" (ADR-008).
- A instituição vê só a distância e, na retirada, o endereço de retirada; o resto do doador fica oculto (ADR-018).
- Mensagens com telefone, e-mail, CNPJ ou link são bloqueadas antes do envio (ADR-018).
- A entrega é simulada e paga pela instituição; o veículo (moto ou carro) sai do peso e do volume, e itens refrigerados vão só por retirada (ADR-018).
- Sem entregador, a plataforma cota de novo até o prazo da oferta; cancelada a entrega, faz novo pedido; vencido o prazo, a proposta passa à próxima instituição sem penalidade (ADR-018).
- O simulador recebe só endereços, itens e um contato de cada ponto, nunca nomes ou CNPJ; o doador vê só o código da entrega e o destino anônimo (ADR-008, ADR-018).
- A pontuação mostra os quatro componentes, e recusar não reduz a pontuação; o motivo da recusa é opcional e o doador não é avisado de quem recusou (ADR-019).
- Cada proposta nova chega por e-mail e aparece no contador do item "Propostas" do menu e da barra inferior (ADR-026).
- Nova cotação de entrega mais cara que o valor confirmado espera a instituição confirmar, trocar para a retirada ou desistir, sem perder pontuação (ADR-027).
- O impacto aparece só em totais da plataforma, na entrada e nos painéis; cada organização vê os próprios números nos cartões do painel (ADR-028).
- Cadastro recusado pelo admin leva motivo, enviado por e-mail a quem se cadastrou (ADR-021).
- Medicamentos só isentos de prescrição, e a categoria fica fechada até a spec com a norma (ADR-020).
- Cadastro conferido pelo CNPJ e aprovado pelo admin; sem a consulta feita, o admin não aprova (ADR-021).
- Na retirada, a instituição mostra só o código e não diz o próprio nome (ADR-018).
- Os textos das telas não citam ADR: a base de cada regra fica nas anotações do Figma.

## Fora do protótipo

- Tema escuro aplicado às telas (as variáveis do tema escuro existem, as telas usam o claro).
- Telas mobile de cadastro, entrega em andamento e do admin.
- Manifesto, service worker e notificações push do PWA: são decisões de código, para uma spec ou ADR.
- Caixa de entrada com todas as conversas e gestão de contas do admin (fora do menu por enquanto).

## Ajustes da revisão do protótipo

Revisão do protótipo contra os ADRs em #42, aplicada no Figma em #43. Os ajustes dos ADR-026 a 029 (aceitos em #66) foram aplicados em #67. Os D16 a D18 vieram da revisão das HUs (#47, #49 e #64) e esperam a aplicação no Figma.

O estado de consulta pendente (D10) e o responsável técnico na aprovação (D5) ficaram em telas próprias, a 1.4 e a 4.5, porque a 1.3 e a 4.1 mostram um cadastro com a consulta já feita. A tela 2.12 (Propostas) atende o D7, e as telas 1.5 a 1.8 e 5.14 a 5.17, o D6.

| #   | Tela                         | Ajuste                                                                                                                                                              | Base                     | Situação |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | -------- |
| D1  | 2.2, 5.11, 4.2               | "Precisamos até" fica opcional, com a legenda "Depois dessa data a necessidade é encerrada". Na 4.2, a urgência fala só da validade da oferta                       | ADR-019, AGENTS.md       | aplicado |
| D2  | 3.2, 5.7                     | Tirar o campo "Frente" da oferta: a frente sai da categoria                                                                                                         | ADR-019, ADR-020         | aplicado |
| D3  | 3.2                          | Tirar "Aceito retirada no local": a retirada é sempre possível                                                                                                      | ADR-018                  | aplicado |
| D4  | 2.2, 5.11                    | Tirar "Observações": o doador não vê necessidades e texto livre pode identificar a instituição                                                                     | ADR-008, ADR-019         | aplicado |
| D5  | 1.2, 4.1                     | Frente de saúde pede nome e número no conselho do responsável técnico; a aprovação mostra os dois                                                                  | ADR-020, ADR-021         | aplicado |
| D6  | 1.x, 5.x                     | Telas novas: confirme seu e-mail, pedir link de nova senha, definir nova senha, cadastro recusado (motivo, corrigir e reenviar)                                    | ADR-012, ADR-021         | aplicado |
| D7  | barras laterais              | Instituição: tela da lista "Propostas" (aguardando, aceitas, encerradas). Doador: "Retiradas" vira "Entregas e retiradas". Admin: "Contas" sai do menu por enquanto | ADR-012                  | aplicado |
| D8  | 2.1, 2.3, barra lateral      | Contador de propostas aguardando resposta no menu e no painel                                                                                                       | ADR-026 (aceito)         | aplicado |
| D9  | 2.10                         | Nova cotação mais cara: situação "aguardando confirmação do novo valor", com confirmar, trocar para retirada ou desistir                                           | ADR-027 (aceito)         | aplicado |
| D10 | 1.3, 4.1                     | Estado "consulta do CNPJ pendente": aviso na 1.3; na 4.1, aprovar desabilitado com a hora da próxima tentativa                                                    | ADR-021                  | aplicado |
| D11 | 2.4, 5.4                     | Aviso: "Na retirada, não diga o nome da instituição: mostre só o código"                                                                                           | ADR-018                  | aplicado |
| D12 | 2.8, 3.4, 6.1                | Tirar "(ADR-0xx)" dos textos de tela; a referência vai para as anotações do Figma                                                                                  | —                        | aplicado |
| D13 | 3.5, 6.x                     | Um código de conexão por cenário (a #M3P9 é leite e carro em todas as telas) e todos os endereços em Fortaleza                                                     | —                        | aplicado |
| D14 | 1.1, 2.1, 3.1                | Cartões de impacto: totais da plataforma na entrada; números próprios no painel de cada perfil                                                                     | ADR-028 (aceito)         | aplicado |
| D15 | 3.1, 3.4, 5.12               | Oferta dividida entre instituições: uma linha por parte, com quantidade e situação, destino sempre anônimo                                                         | ADR-019                  | aplicado |
| —   | 5.9                          | Sem conexão: mostrar também o código e o endereço da retirada em andamento                                                                                         | ADR-029 (aceito)         | aplicado |
| D16 | 1.8, 5.17                    | Cadastro recusado mostra só o motivo, que também vai por e-mail: sai o "Corrigir e reenviar" e o texto que pede para corrigir                                      | #47                      | pendente |
| D17 | 2.1, 3.1, 5.2, 5.6           | Números próprios no mês e no total, por categoria ("no mês" no lugar de "nos últimos 30 dias"); mensagem para quem ainda não tem doação concluída                  | ADR-028 (aceito), #49, #64 | pendente |
| D18 | todas                        | "Prato Cheio" vira "Elos" nos textos, na marca da barra lateral, no banner de instalação e nos nomes das camadas                                                   | ADR-033                  | pendente — 87 ocorrências |

**Conferência de 2026-12-10 (#253):** o arquivo ainda se chama "Prato Cheio · Protótipo" e a busca por "Prato Cheio" encontra 87 resultados: 1 na Capa, 6 em Componentes, 76 nas Telas e 4 na Arquitetura. A conta usada estava em modo leitura ("Solicitar acesso"), então a aplicação depende de quem tem edição no Figma.
