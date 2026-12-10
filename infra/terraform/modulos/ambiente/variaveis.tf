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

variable "imagem_das_entregas" {
  description = "Imagem completa do serviço de entregas, com a tag (ADR-018)"
  type        = string
}

variable "imagem_do_simulador" {
  description = "Imagem completa do simulador de entregas, com a tag (ADR-022)"
  type        = string
}

variable "chave_do_resend" {
  description = "Chave da api no Resend, do secret <AMBIENTE>_RESEND_CHAVE (ADR-015). Vazia, a api só registra o e-mail no log"
  type        = string
  sensitive   = true
  default     = ""
}

variable "remetente_dos_emails" {
  description = "Remetente, num domínio verificado no Resend (ADR-015): o amorlin.dev, já verificado na conta do dono"
  type        = string
  default     = "Elos <nao-responda@amorlin.dev>"
}

variable "destinos_permitidos" {
  description = "Só homologação: quem pode receber e-mail, separado por vírgula ou ponto e vírgula (ADR-015). Vazio, nenhum e-mail sai"
  type        = string
  sensitive   = true
  default     = ""
}

variable "senha_do_postgres" {
  description = "Senha do superusuário do PostgreSQL, do secret <AMBIENTE>_POSTGRES_PASSWORD"
  type        = string
  sensitive   = true
}

variable "rede_de_telemetria" {
  description = "Rede do estado observabilidade em que a api acha o Alloy para mandar as métricas (ADR-024). Vazia, a api não manda nada"
  type        = string
  default     = "elos-telemetria"
}

variable "rede_de_monitoracao" {
  description = "Rede do estado observabilidade só entre o banco deste ambiente e o Alloy, que coleta as métricas do PostgreSQL (ADR-024). Vazia, o banco fica só na rede interna"
  type        = string
  default     = ""
}

variable "senha_de_monitoracao" {
  description = "Senha do usuário monitoracao do PostgreSQL, gerada pelo estado observabilidade (ADR-024). Vazia, o usuário não é criado"
  type        = string
  sensitive   = true
  default     = ""
}
