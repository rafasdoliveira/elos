# Arquitetura (C4 Model)

Como o sistema é montado, em diagramas do [C4 Model](https://c4model.com): do contexto, para quem não conhece o projeto, até os componentes de um container, para quem vai mexer nele. Os diagramas são Mermaid dentro do markdown, que o GitHub desenha sem ferramenta extra e que muda no mesmo PR que o código. O modelo está em [`docs/modelos/c4.md`](../modelos/c4.md).

## Visão geral

![Arquitetura do Elos: quem usa, containers por ambiente, simulador de entregas, sistemas externos, observabilidade, pipeline com SonarQube e Trivy, e o monorepo](visao-geral.png)

A imagem resume os diagramas abaixo numa página só: quem usa, o que roda em cada ambiente, o simulador de entregas (ADR-022), os sistemas externos, a observabilidade com logs e métricas (ADR-014, ADR-024), a implantação (ADR-032; a imagem ainda mostra o cluster k3s do ADR-025 e está defasada — os diagramas Mermaid abaixo são a referência até a reexportação), o caminho do commit à produção com o SonarQube Cloud e o Trivy (ADR-016, ADR-023) e onde cada parte mora no monorepo. Ela é desenhada na página **Arquitetura** do [arquivo do protótipo no Figma](../prototipo.md) e exportada para `visao-geral.png`; quem muda um container, um sistema externo ou o pipeline atualiza a imagem junto com os diagramas Mermaid, no mesmo PR.

## Níveis

| Nível | Responde                                                        | Quando existe                                    | Arquivo                      |
| ----- | --------------------------------------------------------------- | ------------------------------------------------ | ---------------------------- |
| 1 · Contexto   | Quem usa o sistema e com quais sistemas externos ele conversa | Sempre                                     | `c1-contexto.md`             |
| 2 · Containers | O que roda separado (web, API, worker, banco, fila), a tecnologia e como conversam | Sempre                  | `c2-containers.md`           |
| 3 · Componentes | As partes de um container e as dependências entre elas | Para o container com regra de negócio ou estrutura que não se vê pelas pastas | `c3-componentes-<container>.md` |
| 4 · Código     | Classes e funções                                              | Não é mantido à mão: o código e o `docs/agentes/mapa-do-codigo.md` já mostram | —            |
| Implantação    | Onde cada container roda e como a mudança chega lá (pipeline)  | Sempre que houver ambiente além do local         | `implantacao.md`             |

## Regras

- O diagrama mostra o que existe. O que ainda é plano leva "(planejado)" no nome e aponta para a spec ou o ADR que o cria
- Mudança que cria, remove ou troca um container, um sistema externo ou uma relação entre eles atualiza o diagrama no mesmo PR. Se a mudança é uma decisão (ADR), o ADR cita o diagrama em **Regra no código**
- Os nomes são os mesmos em todos os níveis e no `docs/agentes/mapa-do-codigo.md`
- Sem segredos, endereços internos nem dados pessoais nos diagramas

## Diagramas

Diagrama novo: copie o modelo, use o nome do nível e acrescente a linha aqui.

| Nível | Diagrama                                    | Atualizado em |
| ----- | ------------------------------------------- | ------------- |
| 1     | [Contexto](c1-contexto.md)                  | 2026-12-05    |
| 2     | [Containers](c2-containers.md)              | 2026-12-05    |
| —     | [Implantação e pipeline](implantacao.md)    | 2026-12-05    |
| —     | [Visão geral (imagem, defasada)](visao-geral.png) | 2026-12-05    |
