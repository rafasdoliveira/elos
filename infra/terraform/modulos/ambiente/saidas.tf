output "rede_interna" {
  description = "Rede interna do ambiente, onde o banco atende por \"banco\" (o backup de produção entra nela)"
  value       = docker_network.interna.name
}

output "senha_do_operador_do_simulador" {
  description = "Senha do usuário operador do painel do simulador (SPEC-024)"
  value       = random_password.senha_do_operador.result
  sensitive   = true
}

output "containers" {
  description = "Nomes dos containers do ambiente"
  value = {
    banco     = docker_container.banco.name
    api       = docker_container.api.name
    web       = docker_container.web.name
    entregas  = docker_container.entregas.name
    simulador = docker_container.simulador.name
  }
}
