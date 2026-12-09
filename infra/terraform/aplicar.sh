#!/bin/sh
# terraform init e apply de um estado (base, observabilidade, homologacao ou producao) no servidor,
# num container, pelo socket do Docker. Usado pelo workflow implantar.yml; à mão, rode como o
# usuário do runner. As variáveis vêm do ambiente como TF_VAR_* (docs/agentes/infra.md).
set -eu

estado="${1:?Informe o estado: base, observabilidade, homologacao ou producao}"
raiz="$(cd "$(dirname "$0")" && pwd)"
# A pasta infra inteira: o estado observabilidade lê os arquivos de infra/observabilidade
infra="$(cd "$raiz/.." && pwd)"
pasta_do_projeto=/srv/elos
mkdir -p "$pasta_do_projeto/terraform/plugins"

terraform() {
  # O usuário do runner e o grupo do socket: o container fala com o Docker sem ser root
  docker run --rm \
    --user "$(id -u):$(stat -c %g /var/run/docker.sock)" \
    -e HOME=/tmp -e TF_IN_AUTOMATION=1 \
    -e TF_PLUGIN_CACHE_DIR="$pasta_do_projeto/terraform/plugins" \
    -e TF_VAR_cloudflare_tunnel_token -e TF_VAR_imagem_da_api -e TF_VAR_imagem_do_web \
    -e TF_VAR_imagem_das_entregas -e TF_VAR_imagem_do_simulador \
    -e TF_VAR_senha_do_postgres \
    -e TF_VAR_senha_do_grafana -e TF_VAR_chave_do_resend -e TF_VAR_email_dos_alertas \
    -e TF_VAR_destinos_permitidos \
    -e TF_VAR_repositorio_do_backup -e TF_VAR_chave_id_do_backup -e TF_VAR_chave_secreta_do_backup \
    -e TF_VAR_senha_do_restic -e TF_VAR_grupo_do_estado="$(stat -c %g "$pasta_do_projeto/terraform")" \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$pasta_do_projeto:$pasta_do_projeto" \
    -v "$infra:$infra" -w "$raiz/$estado" \
    hashicorp/terraform:1.17.3 "$@"
}

terraform init -input=false -no-color
# O lock-timeout espera o outro deploy que estiver aplicando o mesmo estado (o base é de todos)
terraform apply -input=false -auto-approve -no-color -lock-timeout=10m
