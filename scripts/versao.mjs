import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { partesDoCommit } from './convencoes-git.mjs'

// Versão do produto pelos Conventional Commits desde a última tag v* (ADR-011).
//   node scripts/versao.mjs proxima          próxima versão e os commits que a justificam
//   node scripts/versao.mjs aplicar X.Y.Z    grava a versão em todos os package.json

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
const TIPOS_SEM_VERSAO = new Set(['docs', 'test', 'ci', 'chore'])
const QUEBRA_NO_RODAPE = /^BREAKING[ -]CHANGE: /m
const PASTAS_DE_PACOTES = ['apps', 'packages']
const ORDEM = { patch: 1, minor: 2, major: 3 }

function aumentoDoCommit(mensagem) {
  const partes = partesDoCommit(mensagem)
  if (!partes) return null
  if (partes.quebra || QUEBRA_NO_RODAPE.test(mensagem)) return { ...partes, aumento: 'major' }
  if (partes.tipo === 'feat') return { ...partes, aumento: 'minor' }
  if (TIPOS_SEM_VERSAO.has(partes.tipo)) return null
  return { ...partes, aumento: 'patch' }
}

// O maior aumento entre os commits e os cabeçalhos dos commits que o pedem
export function aumentoDosCommits(mensagens) {
  const comAumento = mensagens.map(aumentoDoCommit).filter(Boolean)
  if (comAumento.length === 0) return { aumento: null, motivos: [] }
  const aumento = comAumento.reduce((maior, commit) =>
    ORDEM[commit.aumento] > ORDEM[maior.aumento] ? commit : maior,
  ).aumento
  const motivos = comAumento.filter((commit) => commit.aumento === aumento)
  return { aumento, motivos: motivos.map((commit) => commit.cabecalho) }
}

function partesDaVersao(versao) {
  const partes = SEMVER.exec(versao)
  if (!partes) throw new Error(`Versão "${versao}" fora do SemVer (X.Y.Z).`)
  return partes.slice(1).map(Number)
}

// Enquanto a versão for 0.x, quebra de compatibilidade sobe o minor (ADR-011)
export function proximaVersao(atual, aumento) {
  const [major, minor, patch] = partesDaVersao(atual)
  if (!aumento) return null
  if (aumento === 'major' && major > 0) return `${major + 1}.0.0`
  if (aumento === 'major' || aumento === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

function arquivosDePacote(raiz) {
  const arquivos = [join(raiz, 'package.json')]
  for (const pasta of PASTAS_DE_PACOTES) {
    if (!existsSync(join(raiz, pasta))) continue
    for (const pacote of readdirSync(join(raiz, pasta))) {
      const arquivo = join(raiz, pasta, pacote, 'package.json')
      if (existsSync(arquivo)) arquivos.push(arquivo)
    }
  }
  return arquivos
}

// Troca só a linha da versão, para não reformatar o resto do arquivo
export function aplicarVersao(versao, raiz = process.cwd()) {
  partesDaVersao(versao)
  const arquivos = arquivosDePacote(raiz)
  for (const arquivo of arquivos) {
    const texto = readFileSync(arquivo, 'utf8')
    writeFileSync(arquivo, texto.replace(/("version"\s*:\s*")[^"]*(")/, `$1${versao}$2`))
  }
  return arquivos
}

function git(...argumentos) {
  return execFileSync('git', argumentos, { encoding: 'utf8' }).trim()
}

// A maior tag vX.Y.Z pela versão, e não pela ordem do texto (v0.10.0 vem depois de v0.9.0)
export function maiorTag(tags) {
  const versoes = tags.filter((tag) => SEMVER.test(tag.slice(1)) && tag.startsWith('v'))
  if (versoes.length === 0) return null
  return versoes.reduce((maior, tag) => {
    const [a, b] = [partesDaVersao(maior.slice(1)), partesDaVersao(tag.slice(1))]
    const diferenca = b.map((parte, i) => parte - a[i]).find((d) => d !== 0) ?? 0
    return diferenca > 0 ? tag : maior
  })
}

// Todas as tags, e não só as da história de HEAD: a tag da release fica no merge da develop na
// main, que não é ancestral da develop, e o git describe não a acharia (#114). O intervalo
// tag..HEAD continua certo, porque o que a tag alcança já está na release
function ultimaTag() {
  return maiorTag(git('tag', '--list', 'v*').split('\n').filter(Boolean))
}

function mensagensDesde(tag) {
  const intervalo = tag ? [`${tag}..HEAD`] : ['HEAD']
  return git('log', ...intervalo, '--format=%B%x1e')
    .split('\x1e')
    .map((mensagem) => mensagem.trim())
    .filter(Boolean)
}

function mostrarProxima() {
  const tag = ultimaTag()
  // Sem nenhuma tag, a primeira versão é a que já está no package.json da raiz
  if (!tag) {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    console.log(version)
    console.log(`Nenhuma tag v* ainda: a primeira versão é a do package.json (${version}).`)
    return
  }
  const { aumento, motivos } = aumentoDosCommits(mensagensDesde(tag))
  const versao = proximaVersao(tag.slice(1), aumento)
  if (!versao) {
    console.log('nenhuma')
    console.log(`Desde ${tag} só há docs, test, ci ou chore: não há versão nova.`)
    return
  }
  console.log(versao)
  console.log(`Desde ${tag}, ${aumento} por:`)
  for (const motivo of motivos) console.log(`  ${motivo}`)
}

function principal([comando, versao]) {
  if (comando === 'proxima') return mostrarProxima()
  if (comando === 'aplicar' && versao) {
    for (const arquivo of aplicarVersao(versao)) console.log(`${arquivo}: ${versao}`)
    return
  }
  console.error('Uso: node scripts/versao.mjs proxima | aplicar <X.Y.Z>')
  process.exitCode = 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    principal(process.argv.slice(2))
  } catch (erro) {
    console.error(erro.message)
    process.exitCode = 1
  }
}
