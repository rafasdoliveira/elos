# ADR-034 · Implantar na nuvem privada de um integrante da equipe, com entrada pelo Cloudflare Tunnel

- **Situação:** aceita
- **Data:** 2026-12-07
- **Decisores:** equipe (ADR-031)
- **Proposta por:** @AMorlin
- **Aceita por:** @AMorlin, 2026-12-07
- **Relacionadas:** #88, ADR-010, ADR-014, ADR-017, ADR-022, ADR-032

## Contexto

O ADR-032 deixou a escolha do servidor para o dono: o servidor próprio do ADR-010 ou uma VM numa nuvem pública, com nginx e certbot na borda e só as portas 80 e 443 abertas para a internet. O projeto não tem servidor, domínio nem orçamento. Uma VM numa nuvem pública que comporte os dois ambientes e a observabilidade (pelo menos 4 vCPUs e 8 GB de memória) é um custo mensal recorrente, em dólar, durante todo o projeto, além de pedir outro ADR para escolher o provedor. Um integrante, o @AMorlin, mantém uma nuvem privada: um cluster de virtualização com Docker, armazenamento e backup próprios, e um domínio na Cloudflare, onde os serviços já são publicados pelo Cloudflare Tunnel, sem porta exposta. Abrir 80 e 443 a partir de uma rede própria revela o endereço de origem e depende de o provedor de acesso não usar CGNAT.

## Decisão

**Servidor**

- O servidor do ADR-032 (fase 2) é uma máquina Linux com Docker na nuvem privada do @AMorlin, sem custo para o projeto. Qual máquina (um servidor de aplicações existente ou um container LXC ou VM só do projeto) é decidido na #12. Nada da nuvem privada além do domínio público vai para o repositório: nem IP, nem nome de máquina, nem rede interna.

**Entrada pelo Cloudflare Tunnel**

- O estado `base` do Terraform sobe o container `cloudflared`, que abre a conexão de saída com a Cloudflare. **Nenhuma porta fica aberta para a internet.**
- O HTTPS termina na Cloudflare, com o certificado dela. O `cloudflared` entrega o tráfego ao nginx de borda do projeto pela rede Docker, em HTTP.
- O nginx de borda continua: roteia por domínio e caminho (`/api` para a api, o resto para o web), gera o trace id (ADR-014) e repassa o IP de quem usa a partir do cabeçalho `CF-Connecting-IP`, aceito só quando vem do `cloudflared`. O **certbot sai**.
- O token do túnel é o secret `CLOUDFLARE_TUNNEL_TOKEN`, passado ao Terraform como `TF_VAR_*` (ADR-010). As rotas do túnel (domínio → nginx) e os registros DNS ficam na conta Cloudflare do dono do domínio.

**Domínios**

O certificado gratuito da Cloudflare cobre um nível abaixo de `amorlin.dev`, então os ambientes ficam lado a lado, com hífen:

| Uso                       | Endereço                             |
| ------------------------- | ------------------------------------ |
| Produção                  | `elos.amorlin.dev`                   |
| Homologação               | `elos-homolog.amorlin.dev`           |
| Simulador (produção)      | `elos-simulador.amorlin.dev`         |
| Simulador (homologação)   | `elos-simulador-homolog.amorlin.dev` |
| Grafana                   | `elos-grafana.amorlin.dev`           |

**O que muda no ADR-032**

- "O nginx e o certbot na borda" passa a ser "o `cloudflared` e o nginx na borda, sem certbot".
- "Firewall com só 80 e 443 abertos para fora" passa a ser "nenhuma porta aberta para fora". O SSH continua só por chave, para quem administra, e só pela rede interna da nuvem privada.
- Os endereços `<dominio>`, `homolog.<dominio>`, `simulador.*` e `grafana.<dominio>` passam a ser os da tabela acima.
- O resto do ADR-032 continua valendo: Terraform com o provider Docker, runner self-hosted, Ansible, deploy automático e rollback.

## Alternativas consideradas

- **Portas 80 e 443 abertas, com certbot (o ADR-032 como está):** revela o endereço de origem, exige regras de entrada no firewall da rede e não funciona se o provedor de acesso usar CGNAT.
- **Proxy reverso que já existe na nuvem privada:** aproveita o que está pronto, mas deixa a borda do projeto fora do repositório e do Terraform, configurada à mão.
- **VM numa nuvem pública (AWS, Azure, GCP, Magalu Cloud):** disponibilidade garantida por contrato e sem depender da infraestrutura de um integrante, mas é um custo mensal recorrente sem orçamento no projeto e pede outro ADR para o provedor.

## Consequências

- **Ganhamos:** um ambiente público sem custo e sem porta aberta; o certificado é renovado pela Cloudflare; a borda continua no Terraform.
- **Pagamos:**
  - o sistema depende da infraestrutura de um integrante (energia, link e manutenção), sem acordo de disponibilidade, e da conta Cloudflare dele;
  - a Cloudflare vê o tráfego decifrado entre quem usa e o túnel;
  - o IP real de quem usa só chega pelo `CF-Connecting-IP`; se o nginx confiar nesse cabeçalho vindo de outro lugar, o limite de tentativas por IP (ADR-012) pode ser burlado;
  - endereços com hífen em vez de subdomínios de um nível só do projeto.
- **Rever quando:** o @AMorlin sair do projeto, a nuvem privada não comportar a carga, o projeto ganhar orçamento para uma nuvem pública ou um domínio próprio.
- **Regra no código:** `infra/terraform/` (container `cloudflared` no estado `base`, sem certbot); configuração do nginx de borda (`real_ip` só do `cloudflared`); `infra/ansible/` (firewall sem portas abertas para fora); `docs/arquitetura/implantacao.md`.

---

Conferência antes de aceitar:

- [x] O contexto se entende sem ter participado da conversa
- [x] Há pelo menos uma alternativa real, com o motivo da recusa
- [x] Há pelo menos uma consequência negativa
- [x] A decisão diz onde é verificada (teste, lint, hook, AGENTS.md)
