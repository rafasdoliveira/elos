import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import { aplicarVersao, aumentoDosCommits, maiorTag, proximaVersao } from './versao.mjs'

describe('aumentoDosCommits', () => {
  it('feat sobe o minor e aponta o commit que justifica', () => {
    // Arrange
    const commits = ['fix(#2): corrige a busca', 'feat(#3): exporta em csv', 'docs(#4): ajusta o readme']

    // Act
    const resultado = aumentoDosCommits(commits)

    // Assert
    assert.equal(resultado.aumento, 'minor')
    assert.deepEqual(resultado.motivos, ['feat(#3): exporta em csv'])
  })

  it('fix sem feat sobe o patch', () => {
    // Act
    const resultado = aumentoDosCommits(['fix(#2): corrige a busca', 'test(#2): cobre a busca'])

    // Assert
    assert.equal(resultado.aumento, 'patch')
    assert.deepEqual(resultado.motivos, ['fix(#2): corrige a busca'])
  })

  it('perf, refactor e build também sobem o patch', () => {
    // Act
    const resultado = aumentoDosCommits(['build(#12): prepara o servidor'])

    // Assert
    assert.equal(resultado.aumento, 'patch')
  })

  it('"!" no cabeçalho sobe o major', () => {
    // Act
    const resultado = aumentoDosCommits(['feat(#5)!: troca o formato da resposta', 'feat(#6): nova tela'])

    // Assert
    assert.equal(resultado.aumento, 'major')
    assert.deepEqual(resultado.motivos, ['feat(#5)!: troca o formato da resposta'])
  })

  it('BREAKING CHANGE no rodapé sobe o major', () => {
    // Act
    const resultado = aumentoDosCommits([
      'fix(#7): muda o campo\n\nBREAKING CHANGE: o campo nome virou razaoSocial',
    ])

    // Assert
    assert.equal(resultado.aumento, 'major')
    assert.deepEqual(resultado.motivos, ['fix(#7): muda o campo'])
  })

  it('só docs, test, ci e chore não geram versão', () => {
    // Act
    const resultado = aumentoDosCommits([
      'docs(#1): adr novo',
      'test(#1): mais casos',
      'ci(#1): cache',
      'chore(#1): dependências',
    ])

    // Assert
    assert.equal(resultado.aumento, null)
    assert.deepEqual(resultado.motivos, [])
  })

  it('ignora merges e commits fora do padrão', () => {
    // Act
    const resultado = aumentoDosCommits([
      'Merge pull request #95 from rafasdoliveira/12-x\n\nfeat(#12): algo',
      'mensagem solta',
    ])

    // Assert
    assert.equal(resultado.aumento, null)
  })
})

describe('proximaVersao', () => {
  it('sobe major, minor e patch a partir da 1.x', () => {
    // Act
    const versoes = ['major', 'minor', 'patch'].map((aumento) => proximaVersao('1.4.2', aumento))

    // Assert
    assert.deepEqual(versoes, ['2.0.0', '1.5.0', '1.4.3'])
  })

  it('na 0.x, quebra de compatibilidade sobe o minor', () => {
    // Act
    const versao = proximaVersao('0.3.1', 'major')

    // Assert
    assert.equal(versao, '0.4.0')
  })

  it('sem aumento, não há próxima versão', () => {
    // Act
    const versao = proximaVersao('0.3.1', null)

    // Assert
    assert.equal(versao, null)
  })

  it('recusa versão fora do SemVer', () => {
    // Act
    const chamar = () => proximaVersao('v1.0', 'patch')

    // Assert
    assert.throws(chamar, /SemVer/)
  })
})

describe('aplicarVersao', () => {
  function monorepoFalso() {
    const raiz = mkdtempSync(join(tmpdir(), 'versao-'))
    const pacotes = ['.', 'apps/api', 'apps/web', 'packages/contratos']
    for (const pasta of pacotes) {
      mkdirSync(join(raiz, pasta), { recursive: true })
      writeFileSync(
        join(raiz, pasta, 'package.json'),
        `{\n  "name": "x",\n  "version": "0.1.0",\n  "private": true\n}\n`,
      )
    }
    return { raiz, pacotes }
  }

  it('atualiza a versão de todos os package.json e mantém o resto do arquivo', () => {
    // Arrange
    const { raiz, pacotes } = monorepoFalso()

    // Act
    const alterados = aplicarVersao('0.2.0', raiz)

    // Assert
    assert.equal(alterados.length, 4)
    for (const pasta of pacotes) {
      const texto = readFileSync(join(raiz, pasta, 'package.json'), 'utf8')
      assert.equal(texto, `{\n  "name": "x",\n  "version": "0.2.0",\n  "private": true\n}\n`)
    }
  })

  it('acha a versão também com o JSON numa linha só', () => {
    // Arrange
    const raiz = mkdtempSync(join(tmpdir(), 'versao-'))
    writeFileSync(join(raiz, 'package.json'), '{"name": "x", "version": "0.1.0"}')

    // Act
    aplicarVersao('0.2.0', raiz)

    // Assert
    assert.equal(readFileSync(join(raiz, 'package.json'), 'utf8'), '{"name": "x", "version": "0.2.0"}')
  })

  it('recusa versão fora do SemVer', () => {
    // Arrange
    const { raiz } = monorepoFalso()

    // Act
    const chamar = () => aplicarVersao('2.0', raiz)

    // Assert
    assert.throws(chamar, /SemVer/)
  })
})

describe('maiorTag', () => {
  it('escolhe a maior versão, e não a última criada nem a da ordem alfabética', () => {
    // Arrange: a tag da release fica na main, fora da história da develop (#114)
    const tags = ['v0.9.0', 'v0.10.0', 'v0.2.0']

    // Act
    const tag = maiorTag(tags)

    // Assert
    assert.equal(tag, 'v0.10.0')
  })

  it('ignora tags fora do padrão vX.Y.Z', () => {
    // Act
    const tag = maiorTag(['v1.0.0-rc.1', 'vteste', 'v0.3.0'])

    // Assert
    assert.equal(tag, 'v0.3.0')
  })

  it('sem nenhuma tag de versão, devolve null', () => {
    // Act
    const tag = maiorTag([])

    // Assert
    assert.equal(tag, null)
  })
})
