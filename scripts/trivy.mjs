import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Apoio ao Trivy (ADR-023):
//   node scripts/trivy.mjs validar [arquivo] [--hoje AAAA-MM-DD]
//     confere o .trivyignore: toda exceção com motivo e data de revisão na mesma linha, sem data
//     vencida
//     (hoje: a data em Fortaleza)
//   node scripts/trivy.mjs relatorio <relatorio.json>... --imagem <imagem> [--existente <arquivo>]
//     escreve em Markdown as falhas dos relatórios JSON do Trivy; com --existente (texto da issue
//     aberta e dos comentários), só as que ainda não aparecem nele. Sem falha a mostrar, não
//     escreve nada

const ARQUIVO_PADRAO = '.trivyignore'

// <identificador> # <motivo>; rever em AAAA-MM-DD
const LINHA_DE_EXCECAO = /^(\S+)\s+#\s*(.*?)\s*;\s*rever em (\d{4}-\d{2}-\d{2})\s*$/

function dataValida(texto) {
  const data = new Date(`${texto}T00:00:00Z`)
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto)
}

export function validarIgnore(texto, hoje) {
  const erros = []
  texto.split('\n').forEach((bruta, indice) => {
    const linha = bruta.trim()
    if (linha === '' || linha.startsWith('#')) return
    const numero = indice + 1
    const partes = LINHA_DE_EXCECAO.exec(linha)
    if (!partes) {
      erros.push(
        `Linha ${numero}: use "<identificador> # <motivo>; rever em AAAA-MM-DD" (ADR-023)`,
      )
      return
    }
    const [, id, motivo, revisao] = partes
    if (!motivo) erros.push(`Linha ${numero}: ${id} sem motivo`)
    if (!dataValida(revisao)) erros.push(`Linha ${numero}: ${id} com data inválida (${revisao})`)
    else if (revisao < hoje) {
      erros.push(`Linha ${numero}: ${id} com a revisão vencida em ${revisao}: reveja ou retire`)
    }
  })
  return erros
}

// Vulnerabilidades e segredos do relatório JSON do Trivy, já filtrados pelo próprio Trivy
// (severidade, --ignore-unfixed e .trivyignore)
export function achadosDoRelatorio(relatorio) {
  const achados = []
  for (const resultado of relatorio.Results ?? []) {
    for (const v of resultado.Vulnerabilities ?? []) {
      achados.push({
        id: v.VulnerabilityID,
        severidade: v.Severity,
        pacote: v.PkgName,
        instalada: v.InstalledVersion,
        corrigida: v.FixedVersion || '—',
        alvo: resultado.Target,
      })
    }
    for (const s of resultado.Secrets ?? []) {
      achados.push({
        id: s.RuleID,
        severidade: s.Severity,
        pacote: 'segredo',
        instalada: '—',
        corrigida: '—',
        alvo: resultado.Target,
      })
    }
  }
  return achados
}

// O mesmo achado em dois alvos da imagem aparece uma vez na issue, com os dois alvos
function agrupar(achados) {
  const porChave = new Map()
  for (const achado of achados) {
    const chave = `${achado.id}|${achado.pacote}`
    const existente = porChave.get(chave)
    if (existente) {
      if (!existente.alvos.includes(achado.alvo)) existente.alvos.push(achado.alvo)
    } else {
      porChave.set(chave, { ...achado, alvos: [achado.alvo] })
    }
  }
  return [...porChave.values()].sort((a, b) => a.id.localeCompare(b.id))
}

function celula(texto) {
  return String(texto).replaceAll('|', '\\|').replaceAll('\n', ' ')
}

// Linhas das tabelas já publicadas (relatorioEmMarkdown), com as células sem escape. A barra
// escapada (\|) faz parte da célula, não a divide
function linhasRegistradas(texto) {
  return texto
    .split('\n')
    .filter((linha) => linha.trim().startsWith('|'))
    .map((linha) => linha.trim().split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()))
    .filter((celulas) => celulas.length === 6)
}

// Já registrado é o mesmo identificador, no mesmo pacote e no mesmo lugar: outro segredo com a
// mesma regra, ou a mesma CVE num pacote ou num alvo novo, é falha nova
export function novosAchados(achados, textoExistente) {
  const linhas = linhasRegistradas(textoExistente)
  return achados.filter(
    (achado) =>
      !linhas.some(
        ([id, , pacote, , , alvos]) =>
          id === celula(achado.id) &&
          pacote === celula(achado.pacote) &&
          alvos.split(', ').includes(celula(achado.alvo)),
      ),
  )
}

export function relatorioEmMarkdown(imagem, achados) {
  const linhas = [
    `### Trivy: \`${imagem}\``,
    '',
    '| Identificador | Severidade | Pacote | Instalada | Corrigida em | Onde |',
    '| --- | --- | --- | --- | --- | --- |',
    ...agrupar(achados).map((a) => {
      const celulas = [a.id, a.severidade, a.pacote, a.instalada, a.corrigida, a.alvos.join(', ')]
      return `| ${celulas.map(celula).join(' | ')} |`
    }),
  ]
  return `${linhas.join('\n')}\n`
}

// A data de hoje em Fortaleza: em UTC, das 21h à meia-noite, uma revisão marcada para hoje já
// pareceria vencida
export function hojeEmFortaleza(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(agora)
}

function opcao(args, nome) {
  const indice = args.indexOf(nome)
  if (indice === -1) return undefined
  const valor = args[indice + 1]
  if (valor === undefined || valor.startsWith('--')) throw new Error(`${nome} sem valor`)
  return valor
}

function posicionais(args) {
  return args.filter((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'))
}

function principal(args) {
  const [comando, ...resto] = args

  if (comando === 'validar') {
    const [arquivo] = posicionais(resto)
    const hoje = opcao(resto, '--hoje') ?? hojeEmFortaleza()
    const erros = validarIgnore(readFileSync(arquivo ?? ARQUIVO_PADRAO, 'utf8'), hoje)
    for (const erro of erros) process.stderr.write(`${erro}\n`)
    if (erros.length > 0) process.exit(1)
    process.stdout.write(`${arquivo ?? ARQUIVO_PADRAO} válido.\n`)
    return
  }

  if (comando === 'relatorio') {
    const arquivos = posicionais(resto)
    const imagem = opcao(resto, '--imagem')
    if (arquivos.length === 0 || !imagem) {
      throw new Error('Uso: trivy.mjs relatorio <relatorio.json>... --imagem <imagem>')
    }
    const existente = opcao(resto, '--existente')
    let achados = arquivos.flatMap((arquivo) =>
      achadosDoRelatorio(JSON.parse(readFileSync(arquivo, 'utf8'))),
    )
    if (existente) achados = novosAchados(achados, readFileSync(existente, 'utf8'))
    if (achados.length > 0) process.stdout.write(relatorioEmMarkdown(imagem, achados))
    return
  }

  throw new Error('Uso: trivy.mjs validar [arquivo] | relatorio <relatorio.json> --imagem <imagem>')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    principal(process.argv.slice(2))
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`)
    process.exit(1)
  }
}
