# Estado atual

O que está em transição, pendente ou diferente do combinado, por assunto. Leia o item do assunto antes de começar uma tarefa nele (AGENTS.md, "Referências").

Regras deste arquivo:

- Curto: uma a três linhas por item, apontando para a spec, o ADR ou a issue em vez de repetir o conteúdo
- Só o que o código não mostra sozinho: mock no lugar de endpoint que ainda não existe, regra que difere da especificação, migração pela metade
- Item resolvido sai daqui no mesmo PR que o resolve

## Projeto

- Só o esqueleto do monorepo existe (#7, ADR-009): o módulo `saude` na api e no web, sem nenhum módulo de domínio nem model no `schema.prisma`. Os módulos nascem das HUs e specs.
- Sem autenticação: decidida no ADR-012 (perfis `admin`, `instituicao`, `empresa`; JWT em cookie httpOnly), implementada com a primeira HU de cadastro e login. Até lá, nenhuma rota expõe dado de doador ou instituição.
- Bibliotecas do web (ADR-013), logs com trace id (ADR-014), e-mail pelo Resend (ADR-015) e cobertura com SonarQube Cloud (ADR-016) decididos e ainda não instalados; issues #16 (web), #17 (cobertura e SonarQube), #18 (logs), #19 (Loki e Grafana) e #20 (e-mail). Os testes atuais ainda não seguem o padrão AAA.
- Backup do banco decidido (ADR-017: pg_dump diário com restic no Cloudflare R2) e ainda não implementado: #21, depois do #12.
- Sem deploy nem ambiente compartilhado: só desenvolvimento local (`pnpm dev` + `pnpm banco`) e o CI.

## Implantação

- Definida e ainda não implementada: servidor próprio com Docker, Terraform, nginx (proxy reverso, com certbot) e runner self-hosted (ADR-010), versão pelos commits com tag na `main` (ADR-011). Desenho em `docs/arquitetura/implantacao.md`; implementação nas issues #10 (Docker), #11 (versão), #12 (Terraform) e #13 (pipeline), nessa ordem.
- Depende do dono: o servidor (Linux com Docker, portas 80 e 443 abertas), o domínio com os registros DNS de `<dominio>` e `homolog.<dominio>` apontando para ele, o runner instalado com o rótulo `prato-cheio` e os secrets `HOMOLOGACAO_*` e `PRODUCAO_*`.
- Também do dono: conta no Resend com o subdomínio `mail.<dominio>` verificado (SPF, DKIM, DMARC); organização no SonarQube Cloud ligada ao repositório e o secret `SONAR_TOKEN`; registro DNS de `grafana.<dominio>`; bucket no Cloudflare R2 com chave de acesso para o backup e a senha do restic guardada fora do GitHub (ADR-017).

## Medicamentos

- As regras de validade, armazenamento, procedência e categorias permitidas não foram definidas. A categoria medicamentos fica bloqueada até uma spec que cite a norma sanitária (ex.: RDC da Anvisa) ser aprovada; HU de medicamentos pode ser escrita, mas a spec dela leva essa pendência em "Riscos e perguntas".

## Conexão entre ofertas e necessidades

- O critério de "distribuição justa e eficiente" não foi definido (prioridade da necessidade, distância, validade, rodízio entre instituições...). Vira spec própria; até lá, nenhuma conexão automática é implementada.

## Anonimato

- Como a doação chega à instituição sem revelar as identidades (entrega intermediada, ponto de coleta, revelação mínima após a conexão) está em aberto no ADR-008.
