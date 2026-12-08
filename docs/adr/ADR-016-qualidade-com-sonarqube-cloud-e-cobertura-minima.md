# ADR-016 · Medir a qualidade no SonarQube Cloud, com testes AAA e 80% de cobertura

- **Situação:** aceita
- **Data:** 2026-12-04
- **Decisores:** dono do projeto
- **Relacionadas:** #15, ADR-009

## Contexto

O CI já roda lint, tipos e testes (ADR-009), mas não mede cobertura nem acompanha problemas de qualidade e segurança ao longo do tempo. O dono escolheu o SonarQube Cloud, testes no padrão AAA e no mínimo 80% de cobertura, começando pelo que é principal (contratos, services e funções importantes) e deixando a interface por último.

## Decisão

- **Testes:** padrão AAA (`Arrange`, `Act`, `Assert`), como já descrito em "Padrão AAA" do `AGENTS.md`.
- **Cobertura com Vitest (`@vitest/coverage-v8`)**, relatório `lcov` em cada pacote, com mínimo de 80% de linhas e de branches:
  - **contam:** `packages/contratos`; na api, services, guards, pipes, interceptors e funções de `compartilhado/`; no web, `api.ts`, `consultas.ts`, hooks e funções de `lib/` e `compartilhado/`;
  - **ficam de fora:** componentes `.tsx` do web (interface), `components/ui` (shadcn), `main.ts`, `*.module.ts`, controllers (cobertos pelo e2e), `src/generated` e configurações.
  - Componente de interface ganha teste quando tiver regra (formulário, permissão por perfil); a meta de 80% não depende deles.
- **Mínimo local:** os `thresholds` do Vitest fazem o `pnpm test` falhar abaixo de 80%. O CI roda os testes com cobertura.
- **SonarQube Cloud:** o job de qualidade envia os relatórios `lcov` dos três pacotes, com as mesmas exclusões, em PRs e nos pushes da `develop` e da `main`. Quality gate: o padrão "Sonar way" (80% de cobertura e no máximo 3% de duplicação no código novo, nenhum problema novo de segurança ou confiabilidade sem tratar). Gate reprovado falha o PR.
- O token (`SONAR_TOKEN`) é secret do repositório. O plano gratuito aceita repositório privado até 50 mil linhas (conferir na criação da organização).

## Alternativas consideradas

- **Só os thresholds do Vitest:** sem serviço externo, mas sem histórico, duplicação nem análise de segurança.
- **SonarQube Community no servidor próprio:** sem limite de linhas, mas é mais um serviço (e banco) para operar, e a edição gratuita não analisa branches nem PRs.
- **Cobertura de 80% incluindo a interface:** força testes frágeis de tela antes das regras; a interface entra quando tiver regra.

## Consequências

- **Ganhamos:** cobertura conferida em todo PR, onde importa; problemas de segurança e duplicação apontados antes do merge.
- **Pagamos:** testes a mais em cada tarefa; um serviço externo no caminho do PR; o limite de linhas do plano gratuito.
- **Rever quando:** o código passar de 50 mil linhas ou o repositório ficar público (SonarQube Cloud gratuito sem limite para públicos).
- **Regra no código:** `vitest.config.ts` de cada pacote, `sonar-project.properties`, job de qualidade no `ci.yml`, "Testes" no `AGENTS.md`.
