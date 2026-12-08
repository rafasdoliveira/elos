variable "nome" {
  description = "Nome do ambiente: homologacao ou producao. Prefixa containers, redes e volumes"
  type        = string

  validation {
    condition     = contains(["homologacao", "producao"], var.nome)
    error_message = "O ambiente é homologacao ou producao."
  }
}

variable "dominio" {
  description = "Domínio público do ambiente (ADR-034), usado nos links dos e-mails"
  type        = string
}

variable "rede_de_borda" {
  description = "Rede Docker do estado base, onde o nginx de borda alcança a api e o web"
  type        = string
  default     = "elos-borda"
}

variable "imagem_da_api" {
  description = "Imagem completa da api, com a tag (ghcr.io/...:X.Y.Z)"
  type        = string
}

variable "imagem_do_web" {
  description = "Imagem completa do web, com a tag"
  type        = string
}

variable "senha_do_postgres" {
  description = "Senha do superusuário do PostgreSQL, do secret <AMBIENTE>_POSTGRES_PASSWORD"
  type        = string
  sensitive   = true
}
