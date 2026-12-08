variable "senha_do_grafana" {
  description = "Senha do admin do Grafana, do secret OBSERVABILIDADE_GRAFANA_SENHA"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.senha_do_grafana) >= 12
    error_message = "Informe a senha do admin do Grafana (secret OBSERVABILIDADE_GRAFANA_SENHA), com pelo menos 12 caracteres."
  }
}

variable "chave_do_resend" {
  description = "Chave do Resend para o SMTP dos alertas, do secret OBSERVABILIDADE_RESEND_CHAVE (ADR-015); vazia, sem e-mail"
  type        = string
  sensitive   = true
  default     = ""
}

variable "email_dos_alertas" {
  description = "Quem recebe os alertas, do secret OBSERVABILIDADE_EMAIL_DOS_ALERTAS (separe vários por ponto e vírgula)"
  type        = string
  sensitive   = true
  default     = ""
}

variable "remetente_dos_alertas" {
  description = "Remetente, num domínio verificado no Resend (ADR-015): o amorlin.dev, já verificado na conta do dono"
  type        = string
  default     = "nao-responda@amorlin.dev"
}

variable "dominio_do_grafana" {
  description = "O mesmo dominio_do_grafana do estado base"
  type        = string
  default     = "elos-grafana.amorlin.dev"
}

variable "rede_de_borda" {
  description = "Rede do estado base"
  type        = string
  default     = "elos-borda"
}
