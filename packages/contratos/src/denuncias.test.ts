import { describe, expect, it } from 'vitest'

import { encerramentoDaDenuncia, novaDenuncia } from './denuncias.js'

function mensagens(schema: typeof novaDenuncia | typeof encerramentoDaDenuncia, dados: unknown) {
  return schema.safeParse(dados).error?.issues.map((issue) => issue.message) ?? []
}

describe('novaDenuncia', () => {
  it('CA-1 · aceita o motivo com o comentário', () => {
    // Act
    const resultado = novaDenuncia.parse({ motivo: 'identificacao', comentario: ' Disse o nome. ' })

    // Assert
    expect(resultado).toEqual({ motivo: 'identificacao', comentario: 'Disse o nome.' })
  })

  it('CA-1 · o comentário vazio fica sem comentário', () => {
    // Act
    const resultado = novaDenuncia.parse({ motivo: 'outro', comentario: '   ' })

    // Assert
    expect(resultado).toEqual({ motivo: 'outro' })
  })

  it.each([undefined, '', 'spam'])(
    'CA-3 · recusa o motivo %j com "Escolha o motivo."',
    (motivo) => {
      // Act
      const resultado = mensagens(novaDenuncia, { motivo })

      // Assert
      expect(resultado).toEqual(['Escolha o motivo.'])
    },
  )

  it('CA-3 · recusa o comentário com mais de 500 caracteres', () => {
    // Act
    const resultado = mensagens(novaDenuncia, { motivo: 'outro', comentario: 'a'.repeat(501) })

    // Assert
    expect(resultado).toEqual(['Escreva o comentário com até 500 caracteres.'])
  })
})

describe('encerramentoDaDenuncia', () => {
  it('CA-9 · aceita o resultado com a observação', () => {
    // Act
    const resultado = encerramentoDaDenuncia.parse({
      resultado: 'procedente',
      observacao: ' Disse o nome da organização. ',
    })

    // Assert
    expect(resultado).toEqual({
      resultado: 'procedente',
      observacao: 'Disse o nome da organização.',
    })
  })

  it.each([undefined, '', 'talvez'])('CA-12 · recusa o resultado %j', (resultado) => {
    // Act
    const erros = mensagens(encerramentoDaDenuncia, { resultado, observacao: 'Conferido.' })

    // Assert
    expect(erros).toEqual(['Escolha o resultado.'])
  })

  it.each([undefined, '', '   ', 'a'.repeat(501)])(
    'CA-12 · recusa a observação %j',
    (observacao) => {
      // Act
      const erros = mensagens(encerramentoDaDenuncia, { resultado: 'improcedente', observacao })

      // Assert
      expect(erros).toEqual(['Escreva a observação, com até 500 caracteres.'])
    },
  )
})
