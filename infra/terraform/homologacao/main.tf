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

variable "senha_do_postgres" {
  description = "Do secret HOMOLOGACAO_POSTGRES_PASSWORD, como TF_VAR_senha_do_postgres"
  type        = string
  sensitive   = true
}

module "ambiente" {
  source = "../modulos/ambiente"

  nome              = "homologacao"
  dominio           = "elos-homolog.amorlin.dev"
  imagem_da_api     = var.imagem_da_api
  imagem_do_web     = var.imagem_do_web
  senha_do_postgres = var.senha_do_postgres
}

output "containers" {
  value = module.ambiente.containers
}
