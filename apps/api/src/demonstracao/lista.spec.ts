import { listaDasContas } from './lista.js'

describe('listaDasContas', () => {
  it('lista as 11 contas com o e-mail completo, o perfil e o que mostram', () => {
    // Act
    const lista = listaDasContas()

    // Assert
    expect(lista.match(/@demonstracao\.elos\.test/g)).toHaveLength(11)
    expect(lista).toMatch(/admin@demonstracao\.elos\.test\s+Admin\s+fila de aprovação/)
    expect(lista).toMatch(/projeto-semear@demonstracao\.elos\.test\s+Instituição\s+proposta aceita/)
    expect(lista).toMatch(/mercadinho@demonstracao\.elos\.test\s+Doador\s+aguardando aprovação/)
  })
})
