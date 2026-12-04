import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Põe uma issue no quadro do GitHub Projects e troca a coluna dela (AGENTS.md, "Quadro").
// O projeto e as colunas ficam em .github/quadro.json, com chaves estáveis (a-fazer,
// em-andamento, concluido) apontando para o nome da opção no quadro. Os ids do campo e das
// opções são lidos do GitHub a cada chamada: renomear uma coluna no quadro só muda o JSON.
// Usa o gh, que precisa do escopo "project" (gh auth refresh -s project).
export const ARQUIVO_DE_CONFIGURACAO = '.github/quadro.json'

export function lerConfiguracao(texto) {
  const configuracao = JSON.parse(texto)
  const { dono, numero, campo, colunas } = configuracao
  if (typeof dono !== 'string' || dono === '') throw new Error('"dono" precisa ser o usuário ou a organização.')
  if (!Number.isInteger(numero) || numero <= 0) throw new Error('"numero" precisa ser o número do projeto.')
  if (typeof campo !== 'string' || campo === '') throw new Error('"campo" precisa ser o nome do campo de coluna.')
  const valores = Object.values(colunas ?? {})
  if (valores.length === 0 || valores.some((valor) => typeof valor !== 'string' || valor === '')) {
    throw new Error('"colunas" precisa ligar cada chave ao nome de uma opção do campo.')
  }
  return configuracao
}

export function nomeDaColuna(configuracao, chave) {
  const nome = configuracao.colunas[chave]
  if (nome === undefined) {
    const chaves = Object.keys(configuracao.colunas).join(', ')
    throw new Error(`Coluna "${chave}" desconhecida. Use uma destas: ${chaves}.`)
  }
  return nome
}

// campos: a lista "fields" do gh project field-list --format json
export function idsDaColuna(campos, nomeDoCampo, nomeDaOpcao) {
  const campo = campos.find(({ name }) => name === nomeDoCampo)
  if (!campo?.options) {
    throw new Error(`O quadro não tem o campo de seleção "${nomeDoCampo}".`)
  }
  const opcao = campo.options.find(({ name }) => name === nomeDaOpcao)
  if (!opcao) {
    const opcoes = campo.options.map(({ name }) => name).join(', ')
    throw new Error(`O campo "${nomeDoCampo}" não tem a opção "${nomeDaOpcao}". Opções: ${opcoes}.`)
  }
  return { campo: campo.id, opcao: opcao.id }
}

function gh(argumentos) {
  return execFileSync('gh', argumentos, { encoding: 'utf8' }).trim()
}

function ghJson(argumentos) {
  return JSON.parse(gh([...argumentos, '--format', 'json']))
}

function mover(configuracao, issue, chave) {
  const nomeDaOpcao = nomeDaColuna(configuracao, chave)
  const projeto = [String(configuracao.numero), '--owner', configuracao.dono]

  const endereco = gh(['issue', 'view', issue, '--json', 'url', '--jq', '.url'])
  // item-add devolve o item que já existe quando a issue já está no quadro
  const item = ghJson(['project', 'item-add', ...projeto, '--url', endereco]).id
  const idDoProjeto = ghJson(['project', 'view', ...projeto]).id
  const { fields: campos } = ghJson(['project', 'field-list', ...projeto])
  const ids = idsDaColuna(campos, configuracao.campo, nomeDaOpcao)

  gh([
    'project',
    'item-edit',
    '--project-id',
    idDoProjeto,
    '--id',
    item,
    '--field-id',
    ids.campo,
    '--single-select-option-id',
    ids.opcao,
  ])
  return nomeDaOpcao
}

function principal() {
  const [comando, ...argumentos] = process.argv.slice(2)
  const configuracao = lerConfiguracao(readFileSync(ARQUIVO_DE_CONFIGURACAO, 'utf8'))

  if (comando === 'mover' && argumentos.length === 2 && /^\d+$/.test(argumentos[0])) {
    const [issue, chave] = argumentos
    const coluna = mover(configuracao, issue, chave)
    process.stdout.write(`Issue #${issue} em "${coluna}" no quadro.\n`)
    return
  }
  if (comando === 'colunas' && argumentos.length === 0) {
    for (const [chave, nome] of Object.entries(configuracao.colunas)) {
      process.stdout.write(`${chave}: ${nome}\n`)
    }
    return
  }

  process.stderr.write(
    'Uso:\n' +
      '  node scripts/quadro.mjs mover <número da issue> <coluna>\n' +
      '  node scripts/quadro.mjs colunas\n',
  )
  process.exit(2)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    principal()
  } catch (erro) {
    process.stderr.write(`${erro.message}\n`)
    process.exit(1)
  }
}
