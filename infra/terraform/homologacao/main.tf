# Estado do ambiente de homologacao (ADR-010, ADR-032). Depende do estado base (rede de borda).

terraform {
  required_version = "~> 1.17"

  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 4.7"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }

  # No servidor; nunca no repositório (docs/agentes/infra.md)
  backend "local" {
    path = "/srv/elos/terraform/homologacao.tfstate"
  }
}

provider "docker" {}

variable "imagem_da_api" {
  description = "Imagem da api com a tag, escolhida pelo workflow de deploy (#13)"
  type        = string
}

variable "imagem_do_web" {
  description = "Imagem do web com a tag, escolhida pelo workflow de deploy (#13)"
  type        = string
}

variable "imagem_das_entregas" {
  description = "Imagem do serviço de entregas com a tag, escolhida pelo workflow de deploy"
  type        = string
}

variable "imagem_do_simulador" {
  description = "Imagem do simulador de entregas com a tag, escolhida pelo workflow de deploy"
  type        = string
}

variable "senha_do_postgres" {
  description = "Do secret HOMOLOGACAO_POSTGRES_PASSWORD, como TF_VAR_senha_do_postgres"
  type        = string
  sensitive   = true
}

variable "chave_do_resend" {
  description = "Do secret HOMOLOGACAO_RESEND_CHAVE, como TF_VAR_chave_do_resend. Vazia, a api só registra o e-mail no log"
  type        = string
  sensitive   = true
  default     = ""
}

variable "destinos_permitidos" {
  description = "Do secret HOMOLOGACAO_EMAIL_DESTINOS_PERMITIDOS, como TF_VAR_destinos_permitidos"
  type        = string
  sensitive   = true
  default     = ""
}

# A rede e a senha do usuário de monitoração do PostgreSQL vêm do estado observabilidade, no mesmo
# servidor: nenhuma senha passa pelo GitHub nem pelo repositório (#175)
data "terraform_remote_state" "observabilidade" {
  backend = "local"

  config = {
    path = "/srv/elos/terraform/observabilidade.tfstate"
  }
}

module "ambiente" {
  source = "../modulos/ambiente"

  nome                = "homologacao"
  dominio             = "elos-homolog.amorlin.dev"
  imagem_da_api       = var.imagem_da_api
  imagem_do_web       = var.imagem_do_web
  imagem_das_entregas = var.imagem_das_entregas
  imagem_do_simulador = var.imagem_do_simulador
  senha_do_postgres   = var.senha_do_postgres
  chave_do_resend     = var.chave_do_resend
  destinos_permitidos = var.destinos_permitidos

  # Do estado observabilidade, aplicado antes deste em todo deploy (ADR-024)
  # Sem as saídas (servidor novo, estado antigo), o ambiente sobe sem a monitoração
  rede_de_monitoracao  = try(data.terraform_remote_state.observabilidade.outputs.redes_de_monitoracao["homologacao"], "")
  senha_de_monitoracao = try(data.terraform_remote_state.observabilidade.outputs.senhas_de_monitoracao["homologacao"], "")
}

output "containers" {
  value = module.ambiente.containers
}

# Lida no servidor com infra/terraform/saida.sh (docs/agentes/infra.md)
output "senha_do_operador_do_simulador" {
  value     = module.ambiente.senha_do_operador_do_simulador
  sensitive = true
}
