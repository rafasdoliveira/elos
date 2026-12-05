# ADR-013 · Usar React Router, Axios, TanStack Query e react-hook-form no web

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #15, ADR-009, ADR-012

## Contexto

O web (ADR-009) só tem uma página e um `fetch` direto. Antes das primeiras telas, roteamento, chamadas à api, cache de dados e formulários precisam de um jeito único de fazer, ou cada tarefa escolhe o seu.

## Decisão

- **Rotas:** React Router 7 no modo data (`createBrowserRouter`), com as rotas de cada módulo declaradas no próprio módulo (`modulos/<modulo>/rotas.tsx`) e juntadas em `src/rotas.tsx`. Rotas protegidas por perfil num layout que consulta a sessão; a autorização de verdade é da api (ADR-012).
- **Cliente HTTP:** uma instância do Axios em `src/compartilhado/api.ts`, com `baseURL: '/api'` e `withCredentials`; ela valida toda resposta com o schema zod do contrato e, num 401, tenta renovar a sessão uma vez antes de mandar para o login. Só o `api.ts` de cada módulo usa essa instância.
- **Dados da api:** TanStack Query. Cada módulo expõe os hooks em `modulos/<modulo>/consultas.ts` (`useNecessidades`, `useCriarOferta`), com as chaves de cache do módulo; componente usa o hook, nunca o `api.ts` direto.
- **Formulários:** react-hook-form com `@hookform/resolvers/zod`, usando o mesmo schema de `@prato-cheio/contratos` que a api valida, e os componentes `Form` do shadcn/ui.
- **Api:** continua validando a entrada com zod (`StandardSchemaValidationPipe`, ADR-009).

## Alternativas consideradas

- **TanStack Router:** rotas com tipos melhores, mas o React Router é o mais conhecido pela equipe e tem a mesma capacidade para o tamanho do projeto.
- **`fetch` puro:** sem dependência, mas interceptores (renovação de sessão, trace id) e cancelamento teriam de ser escritos à mão.
- **Estado global (Redux, Zustand) para dados da api:** o TanStack Query já cuida de cache, recarga e estado de carregamento; estado global fica para o que não vem da api, se aparecer.

## Consequências

- **Ganhamos:** o mesmo schema valida o formulário no navegador e a requisição na api; cache e carregamento sem código repetido; um ponto só para cookies, renovação e trace id.
- **Pagamos:** quatro dependências a mais no web; testes de componente precisam do `QueryClientProvider` e do router (helper de teste).
- **Regra no código:** "Stack", "Estrutura" e "Convenções de código" no `AGENTS.md`; `src/compartilhado/api.ts`.
