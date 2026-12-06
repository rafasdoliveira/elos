# ADR-025 · Implantar no k3s, com GitOps pelo Argo CD e o PostgreSQL pelo CloudNativePG

- **Situação:** aceita; substituição proposta no ADR-032
- **Data:** 2026-12-05
- **Decisores:** dono do projeto
- **Relacionadas:** #37, ADR-010, ADR-011, ADR-014, ADR-017, ADR-018, ADR-022, ADR-023, ADR-024

## Contexto

O ADR-010 decidiu implantar com containers Docker gerenciados pelo Terraform, pelo socket do servidor, com nginx e certbot na borda e um runner self-hosted aplicando o Terraform. Ele descartou o Kubernetes por ser "muita peça para três containers num servidor só". Desde então o sistema cresceu:

- três serviços Node: api, `apps/entregas` (ADR-018) e simulador de entregas (ADR-022);
- três databases por ambiente;
- logs e métricas (ADR-014, ADR-024);
- backup (ADR-017).

Com o modelo do ADR-010, rollout sem queda, health check, reinício, limites de recursos e isolamento de rede teriam de ser montados à mão. O runner self-hosted também tem acesso de root ao Docker do servidor.

O dono decidiu adotar o Kubernetes na distribuição k3s, porque o projeto é de DevOps e o Kubernetes é a plataforma de mercado. Ele escolheu o deploy por GitOps no Argo CD e o PostgreSQL gerenciado pelo operador CloudNativePG.

## Decisão

**Cluster**

- **k3s:**
  - um nó, no mesmo servidor próprio do ADR-010;
  - versão fixada, instalada pelo script oficial com `INSTALL_K3S_VERSION`, com o passo a passo em `docs/agentes/infra.md`;
  - o upgrade é manual, sempre de uma versão menor por vez.
- **Rede do servidor:**
  - só as portas 80 e 443 ficam abertas para fora;
  - a API do Kubernetes (6443) fica restrita ao próprio servidor;
  - o acesso de administração é pelo `kubectl` no servidor.
- **Namespaces:**

  | Namespace         | O que roda                                      |
  | ----------------- | ----------------------------------------------- |
  | `homologacao`     | os quatro apps e o PostgreSQL de homologação    |
  | `producao`        | os quatro apps e o PostgreSQL de produção       |
  | `observabilidade` | Alloy, Loki, Prometheus e Grafana               |
  | `argocd`          | Argo CD                                         |
  | `cnpg-system`     | operador CloudNativePG                          |
  | `cert-manager`    | cert-manager                                    |
  | `sealed-secrets`  | controlador do Sealed Secrets                   |

- **Rede entre os pods:**
  - NetworkPolicy com bloqueio por padrão em cada namespace, aplicada pelo controlador embutido do k3s;
  - liberado só o que os diagramas mostram:
    - borda → web, api, painel do simulador, Grafana e Argo CD;
    - api → entregas;
    - entregas ↔ simulador;
    - cada app → o seu banco;
    - apps → Alloy;
    - Alloy → Loki e Prometheus;
    - Grafana → Loki e Prometheus.

**Borda e certificados**

- O Traefik que vem com o k3s é o controlador de Ingress e substitui o nginx de borda do ADR-010. O ingress-nginx foi descontinuado pela comunidade do Kubernetes, por isso não entra.
- O cert-manager emite e renova os certificados do Let's Encrypt pelo desafio HTTP, no lugar do certbot. HTTP é redirecionado para HTTPS.
- Endereços (`<dominio>` é variável):
  - `<dominio>` e `homolog.<dominio>`: o web, e `/api` vai para a api sem o prefixo, como no ADR-010;
  - `simulador.<dominio>` e `simulador.homolog.<dominio>`: o painel do simulador (ADR-022);
  - `grafana.<dominio>`: o Grafana;
  - `argocd.<dominio>`: o Argo CD.
- O Argo CD e o Grafana exigem login e não têm acesso anônimo. O Argo CD tem limite de tentativas no login.

**Aplicação**

- **Chart Helm:** um chart em `infra/helm/prato-cheio`, com:
  - Deployment e Service do web, da api, do `apps/entregas` e do simulador;
  - o Ingress e as NetworkPolicies;
  - o `Cluster` e os `Database` do CloudNativePG.

  Valores por ambiente em `values-homologacao.yaml` e `values-producao.yaml`.
- **Deployments:**
  - pelo menos uma réplica;
  - rollout sem queda (`maxUnavailable: 0`);
  - readiness em `/api/saude` (ou na rota de saúde do serviço) e liveness separada;
  - requests e limits de CPU e memória;
  - usuário sem root e sistema de arquivos só de leitura onde der.
- **Migrations:** cada serviço com Prisma roda as migrations num Job de hook `PreSync` do Argo CD, antes do rollout, e não mais ao subir o container (ADR-010). Duas réplicas não disputam a mesma migration, e uma migration com falha para o deploy.
- **Imagens:** continuam as do ADR-010, no GHCR, com as tags `sha-*`, `develop` e `X.Y.Z`, e mais as do `apps/entregas` e do simulador.

**Deploy por GitOps (Argo CD)**

- O Argo CD é instalado no bootstrap. A partir daí, tudo no cluster vem de `infra/argocd/` pelo padrão "app of apps", inclusive o próprio Argo CD, o cert-manager, o CloudNativePG, o Sealed Secrets, a observabilidade e os dois ambientes.
- **Homologação:**
  - segue a branch `develop` com sincronização automática, `prune` e `selfHeal`;
  - a imagem nova entra pelo Argo CD Image Updater, que acompanha o digest da tag `develop` no GHCR e grava o resultado no próprio Application, sem commit no repositório.
- **Produção:**
  - segue a branch `main` com sincronização automática;
  - a versão da imagem fica em `values-producao.yaml` e muda no PR de release (`chore(release): vX.Y.Z`, ADR-011), no mesmo commit que sobe o `package.json`;
  - o portão de produção continua sendo o merge do PR de release, que é do dono;
  - entre o merge e a publicação da imagem `X.Y.Z`, os pods novos esperam a imagem existir, e os antigos seguem atendendo, porque o rollout só troca quando o pod novo fica pronto.
- **Verificação:**
  - depois do build, o workflow espera a versão nova aparecer em `GET /api/saude` do ambiente;
  - se ela não aparecer em 10 minutos, o workflow falha;
  - a saúde passa a responder a versão.
- **Rollback:**
  - em produção, um PR `hotfix/*` que volta a versão em `values-producao.yaml`;
  - na emergência, o rollback do Argo CD pela interface, que suspende a sincronização automática até o PR entrar;
  - em homologação, o Image Updater ou o rollback do Argo CD.
- **Runner self-hosted:** sai. Os workflows só testam, analisam e publicam imagens nos runners do GitHub, e nada de fora do servidor tem acesso ao cluster.

**Segredos**

- Os segredos de cada ambiente ficam no repositório como `SealedSecret`, cifrados com a chave pública do controlador do Sealed Secrets, em `infra/segredos/<namespace>/`. Só o controlador, dentro do cluster, decifra.
- Isso substitui os secrets `HOMOLOGACAO_*` e `PRODUCAO_*` do GitHub passados como `TF_VAR_*`.
- A chave privada do controlador é guardada pelo dono fora do servidor e do GitHub, como a senha do restic (ADR-017). Sem ela, o cluster recriado não decifra os segredos.
- Segredo em texto aberto continua proibido no repositório. O hook `pre-commit` e o Trivy (ADR-023) aceitam `SealedSecret`, porque ele é cifrado.

**PostgreSQL (CloudNativePG)**

- Cada ambiente tem um `Cluster` do CloudNativePG com PostgreSQL 17, uma instância e volume `local-path` do k3s.
- Os databases `prato_cheio`, `entregas` e `simulador_entregas` são recursos `Database`, cada um com o seu usuário (`managed.roles`). A senha de cada usuário fica num `SealedSecret`. Um app não lê o database de outro.
- **Backup de produção:**
  - pelo plugin Barman Cloud, com WAL contínuo e um backup base diário no bucket do Cloudflare R2 (ADR-017);
  - retenção de 30 dias;
  - restauração em qualquer instante dentro da janela, com perda de no máximo 5 minutos (`archive_timeout`).
- **Teste semanal de restauração (ADR-017):** um `Cluster` temporário, recuperado do backup no namespace `restauracao`, é conferido e apagado.
- **Cópia independente:** o dump lógico diário cifrado pelo restic (ADR-017) continua, como CronJob. Ele protege contra falha do operador e mantém a cifragem feita no servidor, que o Barman Cloud não faz (no R2 a cifragem é a do provedor).
- Homologação continua sem backup.

**Terraform**

- O Terraform fica com o bootstrap, em `infra/terraform/cluster`, aplicado pelo dono no servidor com o kubeconfig local:
  - o Argo CD e o Sealed Secrets, pelo provider `helm`;
  - o Application raiz do "app of apps".
- O Terraform também cria os recursos fora do cluster, em `infra/terraform/externos`: o bucket do R2 e as credenciais dele.
- O estado fica em `/srv/prato-cheio/terraform/`, como no ADR-010.
- Os estados `base`, `homologacao`, `producao` e o módulo `ambiente` do ADR-010 deixam de existir, porque o Argo CD passa a gerenciar o que eles gerenciariam.

**Efeito nos outros ADRs**

- **ADR-010:** fica valendo para as imagens, o GHCR, as tags, o `/api` no mesmo domínio e o servidor próprio. Este ADR substitui o Terraform pelo socket do Docker, o nginx e o certbot, o runner self-hosted e o deploy por `terraform apply`. O ADR-010 ganha a nota.
- **ADR-014:**
  - quem gera o trace id passa a ser a api, quando a requisição não traz `X-Trace-Id`, porque o Traefik não gera o id como o `$request_id` do nginx;
  - os logs de acesso do Traefik saem em JSON;
  - o Alloy roda como DaemonSet e lê os logs dos pods, com as labels `ambiente` (namespace), `servico` e `pod`.
- **ADR-017:** o backup principal passa a ser o do CloudNativePG, com perda de até 5 minutos em vez de 24 horas. O dump com restic fica como cópia independente.
- **ADR-022:** o painel do simulador passa pelo Ingress do Traefik em vez do nginx. O resto não muda.
- **ADR-023:** o `trivy config` passa a analisar também o chart Helm e os manifestos do Kubernetes (`infra/helm`, `infra/argocd`). A análise semanal confere as imagens das versões em `values-*.yaml` e a do Image Updater.
- **ADR-024:**
  - as métricas dos containers saem do cAdvisor do kubelet e do kube-state-metrics, coletadas pelo Alloy;
  - as do PostgreSQL saem do exportador que vem no CloudNativePG, sem `prometheus.exporter.postgres`;
  - o Prometheus e o Grafana rodam no namespace `observabilidade`;
  - a regra das labels não muda.

## Alternativas consideradas

- **Manter o ADR-010 (Docker e Terraform):** menos peças, mas rollout sem queda, health check, isolamento de rede e rollback ficam por conta própria, e o runner continua com root no servidor.
- **Kubernetes completo (kubeadm) ou MicroK8s:** o kubeadm exige montar CNI, Ingress e armazenamento à mão e pesa mais num nó só. O MicroK8s depende do snap e é menos usado fora do Ubuntu. O k3s traz tudo num binário, com Traefik, armazenamento local e controlador de NetworkPolicy.
- **Kubernetes gerenciado (EKS, GKE, AKS, DigitalOcean):** sem operar o plano de controle, mas com custo mensal e o servidor próprio de lado (ADR-010).
- **Runner self-hosted aplicando o Helm:** menos uma ferramenta, mas o runner manteria acesso de administrador ao cluster, e o estado do cluster podia divergir do repositório sem ninguém ver.
- **Flux no lugar do Argo CD:** também é GitOps, mas não tem a interface que mostra a saúde e o histórico de cada app, útil para acompanhar e demonstrar o deploy.
- **PostgreSQL num StatefulSet simples ou fora do cluster:** mais simples, mas sem backup contínuo nem restauração por instante, e com os usuários e databases criados à mão. Fora do cluster, ainda misturaria dois modelos de execução.
- **SOPS ou External Secrets no lugar do Sealed Secrets:** o SOPS exige a chave no Argo CD (plugin), e o External Secrets exige um cofre externo. O Sealed Secrets não depende de nada fora do cluster.

## Consequências

- **Ganhamos:**
  - rollout sem queda, health check, reinício automático e limites de recursos sem código nosso;
  - o estado do cluster é o do repositório: toda mudança é um PR, e a diferença aparece no Argo CD;
  - nada de fora do servidor tem acesso de administrador ao cluster, porque o runner self-hosted sai;
  - isolamento de rede entre ambientes e serviços por NetworkPolicy;
  - o banco com backup contínuo e restauração por instante, com perda de minutos em vez de um dia;
  - a experiência com Kubernetes, Helm, GitOps e operadores, que é o objetivo do projeto.
- **Pagamos:**
  - **peças novas para operar e atualizar:** k3s, Argo CD, Image Updater, cert-manager, CloudNativePG e Sealed Secrets, cada um com sua versão;
  - **servidor maior:** o plano de controle, o Argo CD e a observabilidade pedem pelo menos 4 vCPUs e 8 GB de memória;
  - **ponto único de falha:** continua sendo um nó só. O CloudNativePG com uma instância não tem failover, e réplicas só ajudam no rollout, não na queda do servidor;
  - **duas chaves fora do sistema:** a chave privada do Sealed Secrets passa a ser, junto com a senha do restic, um segredo que o dono precisa guardar;
  - **mais uma coisa para conhecer:** o desenvolvimento local continua com Docker Compose (`pnpm banco`), e quem implanta precisa conhecer `kubectl` e Helm.
- **Rever quando:**
  - o tráfego pedir mais de um nó (k3s em cluster, com três instâncias do PostgreSQL);
  - o repositório ficar público (o Image Updater e os `SealedSecret` continuam seguros, mas o bootstrap deve ser revisto);
  - o Traefik não atender alguma regra de borda.
- **Regra no código:**
  - `infra/helm/prato-cheio`;
  - `infra/argocd/`;
  - `infra/segredos/`;
  - `infra/terraform/cluster` e `infra/terraform/externos`;
  - `docs/agentes/infra.md`;
  - `docs/arquitetura/implantacao.md`;
  - "Stack" e "Comandos" no `AGENTS.md`;
  - permissões de `kubectl` e `helm` nas três ferramentas de IA.
