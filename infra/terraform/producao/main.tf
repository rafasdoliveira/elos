# Estado do ambiente de producao (ADR-010, ADR-032). Depende do estado base (rede de borda).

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
    path = "/srv/elos/terraform/producao.tfstate"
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

variable "senha_do_postgres" {
  description = "Do secret PRODUCAO_POSTGRES_PASSWORD, como TF_VAR_senha_do_postgres"
  type        = string
  sensitive   = true
}

variable "chave_do_resend" {
  description = "Do secret PRODUCAO_RESEND_CHAVE, como TF_VAR_chave_do_resend. Vazia, a api só registra o e-mail no log"
  type        = string
  sensitive   = true
  default     = ""
}

module "ambiente" {
  source = "../modulos/ambiente"

  nome              = "producao"
  dominio           = "elos.amorlin.dev"
  imagem_da_api     = var.imagem_da_api
  imagem_do_web     = var.imagem_do_web
  senha_do_postgres = var.senha_do_postgres
  chave_do_resend   = var.chave_do_resend
}

output "containers" {
  value = module.ambiente.containers
}
