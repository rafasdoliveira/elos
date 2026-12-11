---
name: desenhar-interface
description: Desenha, melhora ou revisa a interface (UX/UI) do web, com a escolha visual do dono antes do código e a conferência da tela pronta em vários tamanhos. Use ao criar uma tela, mudar a aparência ou a organização de uma tela, escrever textos de interface ou quando pedirem para melhorar, redesenhar, propor ou revisar o visual, a usabilidade ou a acessibilidade.
---

# Desenhar interface

O "pronto" desta tarefa é: o dono escolheu o visual antes do código e alguém olhou a tela pronta, não só o código dela. As regras do que é uma boa tela estão em `docs/agentes/interface.md`; esta skill diz a ordem. Issue, branch, testes e PR seguem a skill `implementar-mudanca` (ou `implementar-spec`, quando há spec).

## Qual caminho seguir

| Pedido                                                        | Passos                        |
| ------------------------------------------------------------- | ----------------------------- |
| Tela nova, redesenho ou mudança de organização da tela         | 1 a 5                         |
| Ajuste pequeno (texto, espaço, cor de um estado, alinhamento)  | 1, 3, 4 e 5                   |
| Só proposta, sem implementar                                   | 1 e 2                         |
| Só revisão                                                     | "Modo revisão", no fim        |

Na dúvida entre ajuste e redesenho, é redesenho se a pessoa que já usa a tela precisar procurar algo que mudou de lugar.

## 1. Entender

1. Leia `docs/agentes/interface.md` inteiro, inclusive os "Gostos do dono".
2. Leia a spec (se houver), o item da tela em `docs/prototipo.md` e o código de duas telas vizinhas do mesmo perfil.
3. Responda em até cinco linhas, antes de desenhar:
   - **Quem usa** e em que aparelho;
   - **A tarefa principal:** o que a pessoa veio fazer, numa frase;
   - **O que ela precisa ver** para decidir, em ordem de importância;
   - **Os estados** que a tela pode ter;
   - **O que o anonimato proíbe** mostrar (ADR-008).

A spec manda nos textos e no comportamento. Se o desenho pedir algo diferente, proponha mudar a spec; não mude por conta própria.

## 2. Propor e esperar a escolha

1. Crie **2 ou 3 direções realmente diferentes**: mudam a organização, a ênfase ou o fluxo. A mesma tela com outra cor não conta. Tela interna do app não troca a identidade; a liberdade de cor, letra e ilustração é das páginas de apresentação.
2. Mostre em imagem ou página que o dono possa abrir (página HTML fora do repositório, Figma ou captura), em computador e celular, com dados fictícios realistas. Descrição em texto não serve para escolher visual.
3. Para cada direção, uma linha com o que ela favorece e uma com o que ela sacrifica. Recomende uma.
4. **Pare e espere a escolha.** Não escreva código da tela antes dela.
5. Se o dono recusar, pergunte o que incomodou (cores, organização, textos, ilustração, estilo geral) antes de propor de novo, se ele não tiver dito.
6. Registre a escolha ou a recusa, com o motivo que o dono deu, em "Gostos do dono" de `docs/agentes/interface.md`. Nunca invente o motivo.

## 3. Construir

- Componentes de `apps/web/src/components/ui`; falta um, adicione pelo CLI do shadcn antes de criar.
- Cores, raios e tons só pelos tokens de `apps/web/src/index.css`. Token novo entra nos dois temas, claro e escuro.
- Comece pelos 360 px e depois alargue.
- Faça todos os estados da tela no mesmo PR: carregando, vazio, erro e cheio.

## 4. Olhar

O jsdom dos testes não mede layout: teste verde não diz que a tela está boa.

1. Rode `pnpm telas` (ADR-035). Ele captura as telas dos três perfis em **360, 768 e 1440 px** com a api simulada e falha se houver rolagem lateral em 360 px; as imagens ficam na pasta que o comando imprime.
2. **Olhe cada captura** e percorra o checklist de `docs/agentes/interface.md`.
3. Corrija e rode de novo; confira as capturas do que mudou.
4. Tela nova ou alterada entra em `scripts/telas.mjs` (rota, nome e os endpoints que ela usa), no mesmo PR; sem isso ela não é capturada.
5. Se o comando não puder rodar (por exemplo, sem o navegador do Playwright), diga exatamente o que não foi conferido. Nunca declare "conferido" pelo código.

## 5. Entregar

- As capturas, ou o endereço onde ver a tela.
- O que foi conferido e o que ainda precisa de uma pessoa, com o passo a passo curto de como conferir.
- No PR, isso vai em "Como verificar".

## Modo revisão

Não altere nada. Percorra o checklist na tela (ou no código, dizendo que foi só no código) e responda:

| Gravidade     | Onde            | Problema para quem usa | Sugestão |
| ------------- | --------------- | ---------------------- | -------- |
| **Impede**    | `arquivo:linha` |                        |          |
| **Atrapalha** |                 |                        |          |
| **Polimento** |                 |                        |          |

- **Impede:** a pessoa não conclui a tarefa, perde dados, ou o anonimato quebra.
- **Atrapalha:** conclui com erro, dúvida ou esforço a mais.
- **Polimento:** incomoda, mas não muda o resultado.

Descreva o efeito em quem usa, não a regra violada. Preferência pessoal não é problema: se não há efeito, não liste. Termine com as três correções que mais valem a pena e proponha uma issue por grupo.
