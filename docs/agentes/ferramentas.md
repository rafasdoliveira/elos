# Ferramentas de IA

Como cada ferramenta encontra as regras, as skills e as permissões deste repositório. As regras são uma só, no `AGENTS.md` (ADR-002); o que muda entre as ferramentas é só onde cada uma procura.

## O que cada ferramenta lê

| Ferramenta     | Regras                                        | Skills                                          | Subagentes                  | Permissões                                                                 |
| -------------- | --------------------------------------------- | ----------------------------------------------- | --------------------------- | -------------------------------------------------------------------------- |
| Claude Code    | `CLAUDE.md` → `@AGENTS.md`                    | `.claude/skills` (link para `.agents/skills`)   | `.claude/agents/`           | `.claude/settings.json`                                                    |
| Codex          | `AGENTS.md`                                   | `.agents/skills/`                               | arquivo do agente como checklist | `.codex/config.toml`, `.codex/rules/default.rules` (projeto confiável)  |
| Gemini CLI     | `GEMINI.md` → `@AGENTS.md`                    | `SKILL.md` lido como roteiro                    | arquivo do agente como checklist | `.gemini/settings.json`, `.gemini/policies/project.toml`, `.geminiignore` |
| Cursor         | `AGENTS.md`                                   | `SKILL.md` lido como roteiro                    | arquivo do agente como checklist | configuração do usuário                                               |
| GitHub Copilot | `AGENTS.md`                                   | `SKILL.md` lido como roteiro                    | arquivo do agente como checklist | configuração do usuário                                               |

Ferramenta nova que não lê o `AGENTS.md`: crie o arquivo que ela lê contendo só a importação ou uma linha mandando ler o `AGENTS.md`, nunca uma cópia das regras.

## Permissões

As três configurações versionadas são equivalentes. O que elas fazem:

| Ação                                                                 | Decisão                |
| -------------------------------------------------------------------- | ---------------------- |
| Ler ou editar `.env*` (exceto `.env.example`), chaves e `logs/`      | bloqueado              |
| Push na `main`, force push, remoção de branch remota                 | bloqueado (também no hook `pre-push`) |
| `git reset --hard`, `git clean`, remoção recursiva                   | bloqueado              |
| `git add`, `commit`, `push`, `fetch`, `pull`, `switch`               | liberado (ADR-007)     |
| `gh issue create`, `develop`, `comment`, `edit`; `gh pr create`, `edit`, `comment`, `ready` | liberado (ADR-007) |
| Quadro: `gh project view`, `field-list`, `item-list`, `item-add`, `item-edit`; `node scripts/quadro.mjs` | liberado (ADR-007) |
| `node scripts/versao.mjs` (próxima versão e bump) | liberado (ADR-011) |
| `gh pr merge`/`close`, `gh issue close`, label, release, repo, workflow | pede confirmação    |
| Editar `.github/`, `.githooks/` e as configurações das ferramentas   | pede confirmação       |
| `git status`, `diff`, `log`, `show`; `gh issue`/`pr` `list`, `view`, `diff`, `checks` | liberado |
| `node --test` (testes dos scripts)                                   | liberado               |
| Ler ou editar `*.tfstate`, `*.tfvars`, senha do Ansible (`.vault_pass*`) e `~/.ssh/` | bloqueado |
| `terraform fmt`, `validate`, `plan`, `init -backend=false`; `ansible-playbook --syntax-check`, `ansible-lint`, `ansible-inventory --list` | liberado |
| `terraform apply`, `destroy`, `import`; `ansible-playbook` sem `--syntax-check`; `ansible` avulso; `ssh` e `scp` | pede confirmação (o servidor muda pelo deploy, #13) |

Ao mudar uma permissão, mude nas três: `.claude/settings.json`, `.codex/rules/default.rules` (e `.codex/config.toml`, se for leitura de arquivo) e `.gemini/policies/project.toml` (e `.gemini/settings.json` ou `.geminiignore`).

Particularidades:

- **Codex:** só carrega `.codex/` quando o projeto está marcado como confiável. O modo de aprovação fica no `~/.codex/config.toml` de cada pessoa; se ele definir `sandbox_mode`, remova-o para o perfil `projeto` valer.
- **Gemini CLI:** a pasta `.gemini/policies/` do projeto ainda não é carregada (google-gemini/gemini-cli#18186). Até isso mudar, link o arquivo no tier do usuário: `mkdir -p ~/.gemini/policies && ln -s "$PWD/.gemini/policies/project.toml" ~/.gemini/policies/<projeto>.toml`. O `settings.json` e o `.geminiignore` já cobrem parte das regras.
- **Claude Code:** `attribution` vazio tira a coautoria dos commits e PRs (ADR-003). As regras de push são por padrão de texto: `deny` (force, `main`) vale sobre o `allow` de `git push *`.
- **Codex e Gemini:** as regras de push conferem o comando como foi escrito; push sem argumentos estando na `main` só é barrado pelo hook `pre-push`, por isso o `node scripts/configurar.mjs` é obrigatório em todo clone.
- **Terraform e Ansible:** escreva o `--syntax-check` logo depois de `ansible-playbook`, que é a forma que as três reconhecem. No Codex, `terraform -chdir=<pasta>` não casa com as regras (sem curinga no token): rode de dentro da pasta. O Codex só bloqueia a leitura de `~/.ssh` pelos nomes de chave padrão (`id_ed25519`, `id_rsa`, `id_ecdsa`), porque a pasta fica fora do workspace.
- **Quadro:** o `gh` precisa do escopo `project` (`gh auth refresh -s project`). O projeto e as colunas ficam em `.github/quadro.json`.

## Skills no Windows

O `.claude/skills` é um link simbólico. Sem o Modo de Desenvolvedor (Configurações → Sistema → Para desenvolvedores), o git o traz como um arquivo de texto com o caminho, e o Claude Code fica sem as skills, sem erro nenhum. Ligue o modo e rode `node scripts/configurar.mjs`, que recria o link e liga `core.symlinks`.

## Hooks com outro gerenciador

O `configurar.mjs` não sobrescreve um `core.hooksPath` existente (ex.: Husky). Nesse caso, chame os scripts do gerenciador do projeto:

| Hook         | Comando                                          |
| ------------ | ------------------------------------------------ |
| `commit-msg` | `node scripts/convencoes-git.mjs commit "$1"`    |
| `pre-commit` | `node scripts/bloquear-segredos.mjs --git`       |
| `pre-push`   | `node scripts/convencoes-git.mjs branch`         |
