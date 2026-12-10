variable "cloudflare_tunnel_token" {
  description = "Token do túnel, do secret CLOUDFLARE_TUNNEL_TOKEN (ADR-034)"
  type        = string
  sensitive   = true

  # Obrigatório: sem ele o apply para antes de mexer no cloudflared, em vez de recriá-lo sem token
  validation {
    condition     = length(var.cloudflare_tunnel_token) > 0
    error_message = "Informe o token do túnel (secret CLOUDFLARE_TUNNEL_TOKEN)."
  }
}

variable "ambientes" {
  description = "Ambientes atrás do nginx de borda, o domínio de cada um e o do painel do simulador (ADR-034, SPEC-024)"
  type = list(object({
    nome                 = string
    dominio              = string
    dominio_do_simulador = string
  }))
  default = [
    { nome = "producao", dominio = "elos.amorlin.dev", dominio_do_simulador = "elos-simulador.amorlin.dev" },
    { nome = "homologacao", dominio = "elos-homolog.amorlin.dev", dominio_do_simulador = "elos-simulador-homolog.amorlin.dev" },
  ]
}

variable "dominio_do_grafana" {
  description = "Domínio do Grafana, atrás do mesmo nginx de borda (ADR-014, #19)"
  type        = string
  default     = "elos-grafana.amorlin.dev"
}
