# SPEC-032 · Acompanhar ofertas, necessidades e conexões como administrador

- **Situação:** aprovada
- **Dono:** @rafasdoliveira
- **Autor:** @AMorlin
- **Aprovada por:** @AMorlin, 2026-12-11
- **Data:** 2026-12-11
- **HU:** #293
- **Issue:** —
- **Tipo:** feat
- **Área:** api (`administracao`), web (`admin`), `packages/contratos` (`administracao.ts`)
- **Origem:** HU #293, 2026-12-11; teste de 10/12/2026 com a oferta de farinha de trigo
- **ADRs relacionados:** ADR-008, ADR-018, ADR-019, ADR-028

## Problema

O admin não tem uma visão única das ofertas, necessidades e conexões. Para explicar por que uma oferta foi para uma necessidade, é preciso entrar na conta de cada doador e de cada instituição e refazer a conta da pontuação à mão. No teste de 10/12/2026, a oferta de farinha de trigo foi para a necessidade de arroz e feijão do Projeto Semear, e não para a de farinha de outra instituição; só entrando em várias contas foi possível entender que a oferta foi proposta antes de a outra necessidade existir.

## Quem usa

- **Admin** (equipe do Elos), no computador; a tela não quebra no celular.
- Somente leitura: esta spec não muda ofertas, necessidades nem conexões.

## Contratos e integrações

| Método | Caminho               | Uso                                                                 |
| ------ | --------------------- | ------------------------------------------------------------------- |
| GET    | `/admin/ofertas`      | Novo, só admin: todas as ofertas, com `situacao`, `categoria` e `busca` |
| GET    | `/admin/necessidades` | Novo, só admin: todas as necessidades, com `situacao`, `categoria` e `busca` |
| GET    | `/admin/conexoes`     | Novo, só admin: todas as propostas, com `situacao` e `busca`        |
| GET    | `/admin/conexoes/{id}` | Novo, só admin: o detalhe da conexão (SPEC-033)                     |

**Dados e permissões.** As listas leem `Oferta`/`Doador`, `Necessidade`/`Instituicao` e `Proposta`. O admin já vê razão social e CNPJ na fila de cadastros (SPEC-003 e SPEC-005); aqui vê os mesmos dados, nunca endereço, CEP, telefone, contato da entrega ou conversa (a conversa é só na SPEC-033). Todas as rotas declaram `@Perfis('admin')`: sem sessão, a api responde 401; com perfil diferente, 403.

**Busca.** O parâmetro `busca` é aplicado depois de `trim`, sem diferenciar maiúsculas, minúsculas nem acentos, e aceita parte da razão social ou o CNPJ com ou sem pontuação. Vazio, devolve tudo.

**Ordem.** As três listas vão da mais recente para a mais antiga (`criadaEm`); não há ordenação por pontuação, volume ou qualquer comparação entre organizações (ADR-028).

## Critérios de aceite

**Ofertas**

- **CA-1** · Dado um admin com sessão, quando abre `/admin/auditoria?aba=ofertas`, então vê todas as ofertas, da mais recente para a mais antiga, e em cada uma a razão social do doador, o produto, a categoria (texto e ícone), a situação pelo componente `Situacao` e a validade em `DD/MM/AAAA`; a resposta da api é 200.
- **CA-2** · Dado a aba Ofertas, quando escolhe uma situação (Todas, Aguardando conexão, Aguardando resposta da instituição, Conectada, Concluída, Expirada, Cancelada) ou uma categoria (Todas, Alimentos, Higiene, Limpeza, Outros), então a lista mostra só as ofertas que atendem aos dois filtros, e os filtros ficam na URL e sobrevivem a recarregar e a voltar.
- **CA-3** · Dado um filtro ou uma busca sem resultado, quando a lista carrega, então aparece "Nenhuma oferta encontrada com esses filtros." e o botão "Limpar filtros", que volta à lista completa; sem nenhuma oferta cadastrada, aparece "Nenhuma oferta cadastrada ainda. Quando um doador publicar uma oferta, ela aparece aqui."
- **CA-4** · Dado a busca por razão social ou CNPJ de um doador, quando a lista carrega, então aparecem só as ofertas desse doador; limpar a busca volta a todas; sem resultado, aparece "Nenhuma oferta encontrada para esta busca."

**Necessidades**

- **CA-5** · Dado a aba Necessidades, quando abre, então vê todas as necessidades, da mais recente para a mais antiga, e em cada uma a razão social da instituição, a descrição, a categoria (texto e ícone), a prioridade ("Alta", "Média" ou "Baixa") e a situação pelo componente `Situacao`.
- **CA-6** · Dado a aba Necessidades, quando escolhe uma situação (Todas, Aberta, Em andamento, Atendida, Encerrada) ou uma categoria, então a lista mostra só as necessidades que atendem aos dois filtros, e os filtros ficam na URL e sobrevivem a recarregar e a voltar.
- **CA-7** · Dado um filtro ou uma busca sem resultado, quando a lista carrega, então aparece "Nenhuma necessidade encontrada com esses filtros." e o botão "Limpar filtros"; sem nenhuma necessidade cadastrada, aparece "Nenhuma necessidade cadastrada ainda. Quando uma instituição registrar uma necessidade, ela aparece aqui."
- **CA-8** · Dado a busca por razão social ou CNPJ de uma instituição, quando a lista carrega, então aparecem só as necessidades dessa instituição; limpar a busca volta a todas; sem resultado, aparece "Nenhuma necessidade encontrada para esta busca."

**Conexões**

- **CA-9** · Dado a aba Conexões, quando abre, então vê todas as propostas, da mais recente para a mais antiga, e em cada uma a razão social do doador, o produto, a razão social da instituição, a descrição da necessidade, a situação da proposta e o prazo em `DD/MM/AAAA HH:mm`.
- **CA-10** · Dado uma proposta aceita, quando a lista carrega, então a linha mostra também a forma de chegada ("Entrega" ou "Retirada") e a situação atual com o mesmo rótulo e a mesma cor das telas das partes; antes do aceite, a linha não mostra forma de chegada.
- **CA-11** · Dado a aba Conexões, quando escolhe uma situação (Todas, Aguardando resposta, Aceita, Recusada, Prazo vencido, Devolvida) ou busca por razão social ou CNPJ de um doador ou de uma instituição, então a lista mostra só as conexões que atendem ao filtro e à busca, e os dois ficam na URL e sobrevivem a recarregar e a voltar.
- **CA-12** · Dado um filtro ou uma busca sem resultado, quando a lista carrega, então aparece "Nenhuma conexão encontrada com esses filtros." e o botão "Limpar filtros"; sem nenhuma conexão, aparece "Nenhuma conexão feita ainda. Quando uma oferta encontrar uma necessidade, a conexão aparece aqui."
- **CA-13** · Dado uma linha da aba Conexões, quando o admin clica nela, então vai para `/admin/auditoria/conexoes/{id}`, a tela da SPEC-033.

**Acesso, identidade e visual**

- **CA-14** · Dado uma pessoa sem sessão ou com perfil de doador ou instituição, quando chama qualquer rota `/admin/ofertas`, `/admin/necessidades` ou `/admin/conexoes`, então a api responde 401 sem sessão e 403 com outro perfil, sem devolver nenhum dado; no web, `/admin/auditoria` leva a pessoa ao próprio painel, e o item não aparece no menu dela.
- **CA-15** · Dado o admin, quando vê qualquer lista, então aparecem razão social e CNPJ, e nunca endereço, CEP, telefone, contato da entrega ou conversa; nenhuma tela ou rota desta spec é acessível a doador ou instituição.
- **CA-16** · Dado a tela em 360, 768 e 1440 px, quando o admin a usa, então não há rolagem lateral; os filtros e a busca quebram em coluna no celular; cada situação usa `Situacao` (texto e cor iguais em todas as telas), cada categoria usa `IconeDaCategoria`, carregando, vazio e erro usam `Carregando`, `Vazio` e `Recusa`, os controles têm 44 px de altura no celular, há um único `h1`, tudo funciona por teclado com foco visível e as cores saem dos tokens do tema (sem `#hex` ou cor da paleta do Tailwind). A revisão de acessibilidade e acabamento (#288) vale para estas telas: o título da aba, os alvos de toque e o restante do padrão dela são aplicados aqui, sem um padrão próprio.
- **CA-17** · Dado que a tela precisa de um padrão novo (por exemplo, uma barra de filtros ou um mapa de rótulos), quando ele é criado, então fica em `compartilhado/` e é aplicado também às telas de admin existentes (Aprovações, Administradores, Pontuação e Denúncias) no mesmo PR, para não haver dois padrões visuais no projeto.
- **CA-18** · Dado a lista carregando ou uma falha da api, quando a tela abre, então aparece `Carregando` ou a `Recusa` com a mensagem da api e o botão "Tentar de novo", que refaz a consulta (#287).

## Fora de escopo

- Editar, cancelar ou trocar a instituição de uma oferta, necessidade ou conexão.
- Ranking ou comparação entre organizações (ADR-028).
- Endereços, contatos, telefone e valor da entrega (ADR-018).
- Exportar as listas e registrar quais telas cada admin consultou.
- Paginação: o volume do MVP não pede; se a lista passar de 200 itens, vira uma issue própria.

## Riscos e perguntas

- **Volume:** sem paginação, a lista pode ficar longa; se passar de 200 itens, avaliar paginação (não bloqueia o CA-1).
- **Rótulos de entrega e retirada:** a lista reutiliza os rótulos das telas das partes; se faltar um estado, ele entra no mapa compartilhado e é aplicado também nas telas das partes, não só no admin (CA-17).
- **Situação da oferta e da proposta:** a aba Ofertas mostra a situação da oferta; a aba Conexões, a da proposta. Uma oferta `conectada` tem proposta `aceita`; a divergência é só de vocabulário e deve ser explicada no rótulo.
- **Tela estreita:** a conferência em 360 px é manual; o jsdom não mede layout. Quando o comando de captura de telas da #278 existir, ele deve incluir `/admin/auditoria` e a tela de detalhe.
- **SPEC-031 em paralelo:** a spec da quantidade da doação (#290, PR #292) muda a proposta da instituição; esta spec não altera aquele contrato e não mostra a quantidade por item nas listas.

---

Conferência antes de aprovar (ou rode a skill `revisar-spec`):

- [x] O campo **HU** aponta para a issue da história, e todo critério de aceite da HU está coberto por um `CA-N` (ou em "Fora de escopo", com o motivo)
- [x] Todo critério vira um teste automático sem interpretação
- [x] Há pelo menos um caso de erro (sem permissão, falha da api) e um de borda (lista vazia, filtro sem resultado, tela estreita)
- [x] Todo endpoint ou integração citado existe no contrato, ou está em "Pendências de outros times"
- [x] "Fora de escopo" tem pelo menos um item
- [x] Nenhuma pergunta aberta bloqueia o `CA-1`
