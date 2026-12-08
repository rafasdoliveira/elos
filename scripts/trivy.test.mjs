import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  achadosDoRelatorio,
  hojeEmFortaleza,
  novosAchados,
  relatorioEmMarkdown,
  validarIgnore,
} from './trivy.mjs'

const HOJE = '2026-12-07'

describe('validarIgnore', () => {
  it('aceita o .trivyignore do repositório', () => {
    // Arrange
    const texto = readFileSync(new URL('../.trivyignore', import.meta.url), 'utf8')

    // Act
    const erros = validarIgnore(texto, HOJE)

    // Assert
    assert.deepEqual(erros, [])
  })

  it('aceita exceção com motivo e data de revisão futura, e ignora comentários', () => {
    // Arrange
    const texto = [
      '# exceções do Trivy',
      '',
      'CVE-2026-0001 # sem caminho de exploração na api; rever em 2027-03-01',
    ].join('\n')

    // Act
    const erros = validarIgnore(texto, HOJE)

    // Assert
    assert.deepEqual(erros, [])
  })

  it('aceita a revisão marcada para hoje', () => {
    // Act
    const erros = validarIgnore('CVE-2026-0001 # motivo; rever em 2026-12-07', HOJE)

    // Assert
    assert.deepEqual(erros, [])
  })

  it('recusa exceção sem comentário', () => {
    // Act
    const erros = validarIgnore('CVE-2026-0001', HOJE)

    // Assert
    assert.equal(erros.length, 1)
    assert.match(erros[0], /^Linha 1: use/)
  })

  it('recusa exceção sem data de revisão', () => {
    // Act
    const erros = validarIgnore('CVE-2026-0001 # sem caminho de exploração', HOJE)

    // Assert
    assert.deepEqual(erros, [
      'Linha 1: use "<identificador> # <motivo>; rever em AAAA-MM-DD" (ADR-023)',
    ])
  })

  it('recusa exceção sem motivo', () => {
    // Act
    const erros = validarIgnore('CVE-2026-0001 # ; rever em 2027-03-01', HOJE)

    // Assert
    assert.deepEqual(erros, ['Linha 1: CVE-2026-0001 sem motivo'])
  })

  it('recusa data de revisão vencida', () => {
    // Act
    const erros = validarIgnore('CVE-2026-0001 # motivo; rever em 2026-12-06', HOJE)

    // Assert
    assert.deepEqual(erros, [
      'Linha 1: CVE-2026-0001 com a revisão vencida em 2026-12-06: reveja ou retire',
    ])
  })

  it('recusa data que não existe', () => {
    // Act
    const erros = validarIgnore('CVE-2026-0001 # motivo; rever em 2027-02-30', HOJE)

    // Assert
    assert.deepEqual(erros, ['Linha 1: CVE-2026-0001 com data inválida (2027-02-30)'])
  })
})

const RELATORIO = {
  Results: [
    {
      Target: 'app/node_modules/.pnpm/lock',
      Vulnerabilities: [
        {
          VulnerabilityID: 'CVE-2026-12',
          Severity: 'HIGH',
          PkgName: 'pacote-ficticio',
          InstalledVersion: '1.0.0',
          FixedVersion: '1.0.1',
        },
      ],
    },
    {
      Target: 'usr/lib/outro',
      Vulnerabilities: [
        {
          VulnerabilityID: 'CVE-2026-12',
          Severity: 'HIGH',
          PkgName: 'pacote-ficticio',
          InstalledVersion: '1.0.0',
          FixedVersion: '1.0.1',
        },
      ],
      Secrets: [{ RuleID: 'github-pat', Severity: 'CRITICAL' }],
    },
    { Target: 'sem-achados' },
  ],
}

describe('achadosDoRelatorio', () => {
  it('junta vulnerabilidades e segredos de todos os alvos', () => {
    // Act
    const achados = achadosDoRelatorio(RELATORIO)

    // Assert
    assert.deepEqual(
      achados.map(({ id, alvo }) => `${id} em ${alvo}`),
      [
        'CVE-2026-12 em app/node_modules/.pnpm/lock',
        'CVE-2026-12 em usr/lib/outro',
        'github-pat em usr/lib/outro',
      ],
    )
  })

  it('devolve lista vazia quando o relatório não tem resultados', () => {
    // Act
    const achados = achadosDoRelatorio({})

    // Assert
    assert.deepEqual(achados, [])
  })
})

describe('novosAchados', () => {
  const achados = achadosDoRelatorio(RELATORIO)
  const publicado = relatorioEmMarkdown('imagem', achados)

  it('tira os achados já publicados na issue aberta', () => {
    // Act
    const novos = novosAchados(achados, publicado)

    // Assert
    assert.deepEqual(novos, [])
  })

  it('trata como novo o mesmo segredo num arquivo novo', () => {
    // Arrange
    const outro = { ...achados[2], alvo: 'etc/outro-arquivo' }

    // Act
    const novos = novosAchados([...achados, outro], publicado)

    // Assert
    assert.deepEqual(novos, [outro])
  })

  it('trata como nova a mesma CVE num pacote novo', () => {
    // Arrange
    const outro = { ...achados[0], pacote: 'outro-pacote' }

    // Act
    const novos = novosAchados([outro], publicado)

    // Assert
    assert.deepEqual(novos, [outro])
  })

  it('não confunde um identificador com outro que começa igual', () => {
    // Arrange
    const parecido = publicado.replaceAll('CVE-2026-12', 'CVE-2026-123')

    // Act
    const novos = novosAchados(achados, parecido)

    // Assert
    assert.equal(novos.filter(({ id }) => id === 'CVE-2026-12').length, 2)
  })

  it('reconhece a célula com barra vertical escapada', () => {
    // Arrange
    const comBarra = [{ ...achados[0], pacote: 'a|b' }]

    // Act
    const novos = novosAchados(comBarra, relatorioEmMarkdown('imagem', comBarra))

    // Assert
    assert.deepEqual(novos, [])
  })
})

describe('hojeEmFortaleza', () => {
  it('usa a data de Fortaleza, e não a de UTC, à noite', () => {
    // Arrange
    const noiteEmFortaleza = new Date('2026-12-08T01:30:00Z')

    // Act
    const hoje = hojeEmFortaleza(noiteEmFortaleza)

    // Assert
    assert.equal(hoje, '2026-12-07')
  })
})

describe('relatorioEmMarkdown', () => {
  it('mostra cada achado uma vez, com todos os lugares onde aparece', () => {
    // Arrange
    const achados = achadosDoRelatorio(RELATORIO)

    // Act
    const texto = relatorioEmMarkdown('ghcr.io/dono/elos-api:latest', achados)

    // Assert
    assert.match(texto, /^### Trivy: `ghcr\.io\/dono\/elos-api:latest`/)
    assert.ok(
      texto.includes(
        '| CVE-2026-12 | HIGH | pacote-ficticio | 1.0.0 | 1.0.1 | app/node_modules/.pnpm/lock, usr/lib/outro |',
      ),
    )
    assert.ok(texto.includes('| github-pat | CRITICAL | segredo | — | — | usr/lib/outro |'))
  })

  it('escapa a barra vertical para não quebrar a tabela', () => {
    // Arrange
    const achados = [
      {
        id: 'CVE-2026-1',
        severidade: 'HIGH',
        pacote: 'a|b',
        instalada: '1',
        corrigida: '2',
        alvo: 'x',
      },
    ]

    // Act
    const texto = relatorioEmMarkdown('imagem', achados)

    // Assert
    assert.ok(texto.includes('a\\|b'))
  })
})

const SCRIPT = fileURLToPath(new URL('./trivy.mjs', import.meta.url))
const pasta = mkdtempSync(join(tmpdir(), 'trivy-test-'))
after(() => rmSync(pasta, { recursive: true, force: true }))

function rodar(...args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' })
}

function arquivo(nome, conteudo) {
  const caminho = join(pasta, nome)
  writeFileSync(caminho, conteudo)
  return caminho
}

describe('linha de comando', () => {
  it('validar sai com erro quando há exceção vencida', () => {
    // Arrange
    const ignore = arquivo('vencida', 'CVE-2026-0001 # motivo; rever em 2026-01-01\n')

    // Act
    const resultado = rodar('validar', ignore, '--hoje', HOJE)

    // Assert
    assert.equal(resultado.status, 1)
    assert.match(resultado.stderr, /vencida em 2026-01-01/)
  })

  it('validar recusa --hoje sem valor', () => {
    // Arrange
    const ignore = arquivo('vazia', '')

    // Act
    const resultado = rodar('validar', ignore, '--hoje')

    // Assert
    assert.equal(resultado.status, 1)
    assert.match(resultado.stderr, /--hoje sem valor/)
  })

  it('relatorio não escreve nada quando não há achados', () => {
    // Arrange
    const relatorio = arquivo('vazio.json', JSON.stringify({ Results: [{ Target: 'x' }] }))

    // Act
    const resultado = rodar('relatorio', relatorio, '--imagem', 'imagem')

    // Assert
    assert.equal(resultado.status, 0)
    assert.equal(resultado.stdout, '')
  })

  it('relatorio junta os achados de vários relatórios', () => {
    // Arrange
    const [comVulnerabilidade, comSegredo] = RELATORIO.Results.slice(0, 2)
    const primeiro = arquivo('a.json', JSON.stringify({ Results: [comVulnerabilidade] }))
    const segundo = arquivo('b.json', JSON.stringify({ Results: [comSegredo] }))

    // Act
    const resultado = rodar('relatorio', primeiro, segundo, '--imagem', 'imagem')

    // Assert
    assert.equal(resultado.status, 0)
    assert.match(resultado.stdout, /\| CVE-2026-12 \|/)
    assert.match(resultado.stdout, /\| github-pat \|/)
  })

  it('relatorio com --existente escreve só as falhas novas', () => {
    // Arrange
    const relatorio = arquivo('r.json', JSON.stringify(RELATORIO))
    const semSegredo = { Results: RELATORIO.Results.map(({ Secrets, ...resto }) => resto) }
    const existente = arquivo(
      'issue.md',
      relatorioEmMarkdown('imagem', achadosDoRelatorio(semSegredo)),
    )

    // Act
    const resultado = rodar('relatorio', relatorio, '--imagem', 'imagem', '--existente', existente)

    // Assert
    assert.match(resultado.stdout, /\| github-pat \|/)
    assert.doesNotMatch(resultado.stdout, /CVE-2026-12/)
  })
})

// A análise semanal precisa olhar as imagens que o servidor usa de verdade: se o Terraform trocar
// uma versão e o seguranca.yml não, este teste falha
describe('imagens da análise semanal', () => {
  function arquivosTf(pastaTf) {
    return readdirSync(pastaTf, { recursive: true })
      .filter((nome) => nome.endsWith('.tf'))
      .map((nome) => readFileSync(join(pastaTf, nome), 'utf8'))
  }

  it('são as mesmas imagens de fora que o Terraform usa', () => {
    // Arrange
    const raiz = fileURLToPath(new URL('..', import.meta.url))
    const doTerraform = arquivosTf(join(raiz, 'infra/terraform')).flatMap((texto) =>
      [...texto.matchAll(/resource\s+"docker_image"\s+"[^"]+"\s*\{[^}]*?\bname\s*=\s*"([^"]+)"/g)]
        .map(([, imagem]) => imagem)
        // As elos-* são nossas: a api e o web vêm de variável, com a tag do deploy, e o backup é
        // construído no servidor a partir da postgres:17-alpine, que já está na matriz
        .filter((imagem) => !imagem.includes('${') && !imagem.startsWith('elos-')),
    )
    const workflow = readFileSync(join(raiz, '.github/workflows/seguranca.yml'), 'utf8')
    const daMatriz = [...workflow.matchAll(/^ {10}- (\S+)$/gm)]
      .map(([, imagem]) => imagem)
      .filter((imagem) => !imagem.startsWith('elos-'))

    // Act
    const faltando = doTerraform.filter((imagem) => !daMatriz.includes(imagem))
    const sobrando = daMatriz.filter((imagem) => !doTerraform.includes(imagem))

    // Assert
    assert.ok(doTerraform.length > 0)
    assert.deepEqual({ faltando, sobrando }, { faltando: [], sobrando: [] })
  })
})
