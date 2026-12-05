# Protótipo navegável

- **Arquivo:** [Prato Cheio · Protótipo no Figma](https://www.figma.com/design/0PLpXOXi4qGUunm75SFgDA)
- **Atualizado em:** 2026-12-05
- **Relacionados:** #25, ADR-008, ADR-012, ADR-018 a ADR-021

Protótipo com dados fictícios, feito antes das HUs e specs para validar os fluxos dos três perfis. Não é spec: o que vale para o código são os critérios de aceite das specs que nascerem dele.

## Páginas do arquivo

| Página       | O que tem                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Capa         | Título do arquivo e por onde começar                                                                 |
| Fundamentos  | Variáveis do tema do shadcn/ui (cores claro e escuro, espaçamento, raio), estilos de texto e sombra  |
| Componentes  | Botão, badge, alerta, campo, área de texto, seleção, checkbox, cartão de métrica, mensagem, célula de tabela, aba e lista de abas, diálogo, item de navegação, barra lateral por perfil, cartão de tela (do mapa) e ícones (Lucide); no mobile, barra de status, barra superior, barra de abas por perfil e banner de instalação |
| Telas        | Mapa do sistema, 18 telas desktop de 1440 × 900 e 13 telas mobile (PWA) de 390 × 844, ligadas por cliques |

As variáveis têm o nome CSS do `apps/web/src/index.css` no code syntax (`var(--primary)`), para a tela virar código com os mesmos tokens.

## Visão geral

A seção **0 · Visão geral** da página Telas tem o mapa do protótipo: o ciclo de uma doação em seis etapas (cadastro, necessidade e oferta, conexão, proposta, entrega ou retirada, concluída), as telas de cada perfil com o que cada uma mostra, e as regras que valem em todas as telas. Cada cartão do mapa leva à tela.

## Telas

| Fluxo                | Telas                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| Entrada e cadastro   | Entrar; Cadastro com consulta do CNPJ; Cadastro em análise                                             |
| Instituição          | Painel; Necessidades (lista com abas: abertas, em andamento, atendidas); Nova necessidade; Proposta com a pontuação explicada e a escolha entre entrega e retirada; Recusar proposta (diálogo); Retirada combinada com código e mensagens; Entrega em andamento |
| Doador               | Painel; Ofertas (lista com abas, destino sempre anônimo); Nova oferta com itens, peso e dimensões; Confirmação da retirada pelo código |
| Admin                | Aprovações de cadastro; Recusar cadastro (diálogo com motivo); Pesos da pontuação; Denúncias           |

## Mobile (PWA)

A seção **5 · Mobile (PWA)** mostra o app instalado no celular, para instituição e doador. O admin usa só a versão desktop.

| Perfil      | Telas                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| Entrada     | Entrar, com o banner "Instalar o Prato Cheio" (convite de instalação do PWA)                           |
| Instituição | Início; Necessidades; Nova necessidade; Proposta com a pontuação e a escolha entre entrega e retirada; Retirada com QR code; Mensagens; Sem conexão |
| Doador      | Início; Ofertas; Nova oferta; Confirmação da retirada lendo o QR code ou digitando o código; Mensagens  |

- A barra lateral vira barra de abas no rodapé, uma por perfil; a ação principal da tela fica num botão flutuante acima dela.
- Sem conexão, o app mostra a última lista guardada, mas aceitar e recusar precisam de conexão: a resposta só vale quando chega ao servidor, dentro do prazo.
- O doador confirma a retirada pela câmera (QR code) ou digitando o código.

Para navegar, abra a página **Telas** e use o modo de apresentação: há um ponto de partida por fluxo (Visão geral, Entrada e cadastro, Instituição, Doador, Admin, Mobile · Instituição e Mobile · Doador). A barra lateral leva às telas do mesmo perfil, e "sair" volta para o login.

## Regras que as telas mostram

- O doador nunca vê a instituição: o destino aparece como "Instituição atendida pelo Prato Cheio" (ADR-008).
- A instituição vê só a distância e, na retirada, o endereço de retirada; o resto do doador fica oculto (ADR-018).
- Mensagens com telefone, e-mail, CNPJ ou link são bloqueadas antes do envio (ADR-018).
- A entrega é simulada e paga pela instituição; o veículo (moto ou carro) sai do peso e do volume (ADR-018).
- A pontuação mostra os quatro componentes, e recusar não reduz a pontuação; o motivo da recusa é opcional e o doador não é avisado de quem recusou (ADR-019).
- Cadastro recusado pelo admin leva motivo, enviado por e-mail a quem se cadastrou (ADR-021).
- Medicamentos só isentos de prescrição, e a categoria fica fechada até a spec com a norma (ADR-020).
- Cadastro conferido pelo CNPJ e aprovado pelo admin (ADR-021).

## Fora do protótipo

- Tema escuro aplicado às telas (as variáveis do tema escuro existem, as telas usam o claro).
- Telas mobile de cadastro, entrega em andamento e do admin.
- Manifesto, service worker e notificações push do PWA: são decisões de código, para uma spec ou ADR.
- Recuperação de senha, caixa de entrada com todas as conversas, e gestão de contas do admin.
