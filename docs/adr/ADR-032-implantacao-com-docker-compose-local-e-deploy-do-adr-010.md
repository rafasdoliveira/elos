# ADR-032 · Implantar sem Kubernetes: Docker Compose na máquina local e, no servidor, o deploy do ADR-010

- **Situação:** aceita
- **Data:** 2026-12-05
- **Decisores:** equipe do projeto
- **Proposta por:** @daniazevedo7
- **Aceita por:** @daniazevedo7, 2026-12-05
- **Relacionadas:** #78, ADR-010, ADR-011, ADR-014, ADR-017, ADR-022, ADR-023, ADR-024, ADR-025

## Contexto

O ADR-025 trocou o deploy do ADR-010 por um k3s de um nó, com GitOps no Argo CD, o PostgreSQL pelo CloudNativePG, Sealed Secrets e cert-manager. Nada disso foi implementado: hoje só existem o desenvolvimento local (`pnpm dev` com `pnpm banco`) e o CI.

O volume esperado é de poucas doações por dia, com quatro apps num servidor só. O próprio ADR-025 registra que, com um nó, réplicas não protegem da queda do servidor, e que ele traz seis componentes novos para operar e pede um servidor de pelo menos 8 GB. O ADR-010 já tinha recusado o Kubernetes por ser "muita peça para três containers num servidor só".

A equipe decidiu não usar Kubernetes: o Docker Compose basta para o que o software precisa. Ela também quer testar tudo nas próprias máquinas antes de ir para um servidor ou para a nuvem. E quer manter a infraestrutura como código, com Terraform e Ansible, e o deploy automático.

## Decisão

**Fase 1: máquina local**

- O `docker-compose.yml` da raiz sobe o sistema inteiro na máquina de cada pessoa:
  - o perfil padrão continua só com o banco, para o `pnpm dev` (`pnpm banco`);
  - o perfil `completo` (#10) sobe web, api, `apps/entregas`, simulador e PostgreSQL a partir das imagens, com os databases `prato_cheio`, `entregas` e `simulador_entregas`, cada um com o seu usuário (ADR-018, ADR-022);
  - o perfil `observabilidade` sobe Alloy, Loki, Prometheus e Grafana com a mesma configuração do servidor (ADR-014, ADR-024).
- As imagens são as mesmas do servidor: construídas na máquina ou baixadas do GHCR.
- Terraform e Ansible não entram nesta fase: não há máquina para criar nem configurar.

**Fase 2: servidor**

- O servidor é um Linux com Docker: o servidor próprio do ADR-010 ou uma VM na nuvem. Escolher um provedor de nuvem é outro ADR, e nele o Terraform passa a criar também a VM.
- Volta a valer a parte de implantação do ADR-010:
  - o Terraform com o provider Docker, pelo socket local, em `infra/terraform/` (estados `base`, `observabilidade`, `homologacao` e `producao`, com o módulo `ambiente`);
  - o nginx e o certbot na borda;
  - o runner self-hosted, que roda só os jobs de deploy;
  - os secrets `HOMOLOGACAO_*` e `PRODUCAO_*` passados como `TF_VAR_*`;
  - o deploy automático: merge na `develop` vai para homologação com a tag `sha-*`, e o merge do PR de release na `main` vai para produção com a tag `X.Y.Z` (ADR-011);
  - o rollback pelo workflow manual com a tag anterior.
- O módulo `ambiente` ganha o que surgiu depois do ADR-010: os containers do `apps/entregas` e do simulador, os três databases com um usuário cada, e o painel do simulador no subdomínio próprio (ADR-022). O `apps/entregas` não fica exposto pelo nginx (ADR-018).
- Depois do `terraform apply`, o workflow espera a versão nova em `/api/saude` do ambiente por até 10 minutos; se ela não aparecer, o job falha.
- O **Ansible** prepara o servidor, em `infra/ansible/`:
  - Docker Engine, o runner self-hosted (só deste repositório) e as pastas de `/srv/prato-cheio/`;
  - firewall com só 80 e 443 abertos para fora, e SSH só por chave para quem administra;
  - usuário sem senha para o runner, com acesso ao Docker, e atualizações de segurança automáticas.

  O dono roda o playbook ao preparar ou mudar o servidor, não a cada deploy. Ele substitui o passo a passo manual previsto no `docs/agentes/infra.md`.

**Efeito nos outros ADRs**

- **ADR-025:** substituído por inteiro.
- **ADR-010:** volta a valer a parte de implantação que o ADR-025 tinha substituído, com os acréscimos acima.
- **ADR-014, ADR-017, ADR-022, ADR-023 e ADR-024:** valem como foram escritos, sem as mudanças da seção "Efeito nos outros ADRs" do ADR-025:
  - o nginx gera o trace id (ADR-014);
  - o dump com restic volta a ser o backup principal, com perda de até 24 horas (ADR-017);
  - o painel do simulador passa pelo nginx (ADR-022);
  - o `trivy config` analisa os Dockerfiles, o `docker-compose.yml` e o `infra/terraform` (ADR-023);
  - o Alloy coleta as métricas do servidor, dos containers e do PostgreSQL pelos próprios exportadores (ADR-024).

## Alternativas consideradas

- **Manter o ADR-025 (k3s com Argo CD):** dá atualização sem queda, reinício por health check, GitOps e isolamento de rede, mas com seis componentes a mais para operar, servidor maior e nenhuma alta disponibilidade num nó só. O volume do Prato Cheio não pede isso.
- **Docker Compose também no servidor, sem Terraform:** seria igual ao ambiente local e mais simples, mas o ADR-010 já recusou essa opção, porque o dono quer infraestrutura como código com plano revisável e estado.
- **Kubernetes só na máquina local (kind), para aprender:** ensina orquestração, mas é uma camada a mais que não iria para o servidor e não testaria o deploy real.
- **Ansible implantando a cada deploy, por SSH a partir dos runners do GitHub:** dispensaria o runner self-hosted, mas exige a porta SSH aberta para a internet e a chave privada guardada no GitHub, o que o ADR-010 recusou.

## Consequências

- **Ganhamos:**
  - menos peças para instalar, atualizar e aprender;
  - o sistema inteiro testável na máquina de cada pessoa, sem depender de servidor;
  - um deploy automático já desenhado no ADR-010, com a mesma imagem em homologação e em produção;
  - cada camada de infraestrutura como código com a sua ferramenta: Ansible para a máquina e Terraform para os containers.
- **Pagamos:**
  - **sem atualização sem queda:** o container é recriado no deploy, e o ambiente fica alguns segundos fora do ar;
  - **sem reinício por health check nem escala automática:** o Docker só reinicia o container que para (`restart`), não o que trava;
  - **duas descrições do mesmo sistema:** o Compose da máquina local e o Terraform do servidor podem divergir, e toda mudança de container precisa ir aos dois;
  - **o runner self-hosted** tem acesso ao Docker do servidor, o que equivale a root (ADR-010);
  - **backup com perda de até 24 horas**, em vez dos 5 minutos do CloudNativePG;
  - **a orquestração de containers** (disciplina Z256) deixa de ser praticada no projeto.
- **Rever quando:**
  - atualização sem queda ou mais de um servidor virar requisito;
  - o Compose e o Terraform divergirem com frequência;
  - o repositório ficar público, porque o runner self-hosted não pode rodar código de forks (ADR-010).
- **Regra no código:**
  - `docker-compose.yml`;
  - `infra/terraform/` e `infra/ansible/`;
  - `.github/workflows/publicar.yml` e `release.yml`;
  - `docs/agentes/infra.md`;
  - `docs/arquitetura/implantacao.md`;
  - "Stack" no `AGENTS.md`;
  - permissões de `terraform` e `ansible` nas três ferramentas de IA.

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (teste, lint, hook, AGENTS.md)
