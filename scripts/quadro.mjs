import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Põe uma issue no quadro do GitHub Projects, troca a coluna e preenche os campos dela
// (AGENTS.md, "Quadro"). O projeto, as colunas e os campos ficam em .github/quadro.json, com
// chaves estáveis (a-fazer, prioridade, tamanho...) apontando para os nomes no quadro. Os ids e
// os tipos dos campos são lidos do GitHub a cada chamada: renomear algo no quadro só muda o JSON.
// Usa o gh, que precisa do escopo "project" (gh auth refresh -s project).
export const ARQUIVO_DE_CONFIGURACAO = '.github/quadro.json'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const LIMPAR = 'limpar'

const naoVazio = (valor) => typeof valor === 'string' && valor !== ''

export function lerConfiguracao(texto) {
  const configuracao = JSON.parse(texto)
  const { dono, numero, campo, colunas, campos = {} } = configuracao
  if (!naoVazio(dono)) throw new Error('"dono" precisa ser o usuário ou a organização.')
  if (!Number.isInteger(numero) || numero <= 0) {
    throw new Error('"numero" precisa ser o número do projeto.')
  }
  if (!naoVazio(campo)) throw new Error('"campo" precisa ser o nome do campo de coluna.')
  const nomesDasColunas = Object.values(colunas ?? {})
  if (nomesDasColunas.length === 0 || !nomesDasColunas.every(naoVazio)) {
    throw new Error('"colunas" precisa ligar cada chave ao nome de uma opção do campo.')
  }
  if (!Object.values(campos).every(naoVazio)) {
    throw new Error('"campos" precisa ligar cada chave ao nome de um campo do quadro.')
  }
  return { ...configuracao, campos }
}

export function nomeDaColuna(configuracao, chave) {
  const nome = configuracao.colunas[chave]
  if (nome === undefined) {
    const chaves = Object.keys(configuracao.colunas).join(', ')
    throw new Error(`Coluna "${chave}" desconhecida. Use uma destas: ${chaves}.`)
  }
  return nome
}

// "--prioridade P1 --tamanho M" vira [{ chave: 'prioridade', valor: 'P1' }, ...]
export function lerValores(argumentos, configuracao) {
  const valores = []
  for (let i = 0; i < argumentos.length; i += 2) {
    const chave = argumentos[i].replace(/^--/, '')
    const valor = argumentos[i + 1]
    if (!argumentos[i].startsWith('--') || configuracao.campos[chave] === undefined) {
      const chaves = Object.keys(configuracao.campos).map((nome) => `--${nome}`).join(', ')
      throw new Error(`Campo "${argumentos[i]}" desconhecido. Use um destes: ${chaves}.`)
    }
    if (valor === undefined || valor.startsWith('--')) {
      throw new Error(`Falta o valor de --${chave}.`)
    }
    valores.push({ chave, valor })
  }
  return valores
}

// nos: os campos do projeto como a consulta GraphQL de lerQuadro os devolve
export function normalizarCampos(nos) {
  return nos
    .filter((no) => naoVazio(no?.id) && naoVazio(no?.name))
    .map((no) => ({
      id: no.id,
      nome: no.name,
      tipo: no.dataType,
      opcoes: no.options ?? [],
      iteracoes: no.configuration?.iterations ?? [],
    }))
}

export function campoDoQuadro(campos, nome) {
  const campo = campos.find((candidato) => candidato.nome === nome)
  if (!campo) throw new Error(`O quadro não tem o campo "${nome}".`)
  return campo
}

function somarDias(data, dias) {
  const resultado = new Date(`${data}T00:00:00Z`)
  resultado.setUTCDate(resultado.getUTCDate() + dias)
  return resultado.toISOString().slice(0, 10)
}

export function escolherIteracao(iteracoes, valor, hoje) {
  const ordenadas = [...iteracoes].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const termino = (iteracao) => somarDias(iteracao.startDate, iteracao.duration)
  const escolhida =
    valor === 'atual'
      ? ordenadas.find((iteracao) => iteracao.startDate <= hoje && hoje < termino(iteracao))
      : valor === 'proxima'
        ? ordenadas.find((iteracao) => iteracao.startDate > hoje)
        : ordenadas.find((iteracao) => iteracao.title.toLowerCase() === valor.toLowerCase())
  if (!escolhida) {
    const titulos = ordenadas.map((iteracao) => iteracao.title).join(', ') || 'nenhuma'
    throw new Error(`Nenhuma iteração "${valor}". Use atual, proxima ou um título: ${titulos}.`)
  }
  return escolhida
}

function dataValida(texto) {
  return DATA.test(texto) && new Date(`${texto}T00:00:00Z`).toISOString().startsWith(texto)
}

// Os argumentos do gh project item-edit que gravam o valor no campo, conforme o tipo dele
export function argumentosDoValor(campo, valor, hoje) {
  if (valor === LIMPAR) return ['--field-id', campo.id, '--clear']

  switch (campo.tipo) {
    case 'SINGLE_SELECT': {
      const opcao = campo.opcoes.find(({ name }) => name.toLowerCase() === valor.toLowerCase())
      if (!opcao) {
        const nomes = campo.opcoes.map(({ name }) => name).join(', ')
        throw new Error(`O campo "${campo.nome}" não tem a opção "${valor}". Opções: ${nomes}.`)
      }
      return ['--field-id', campo.id, '--single-select-option-id', opcao.id]
    }
    case 'NUMBER': {
      if (!/^-?\d+([.,]\d+)?$/.test(valor)) {
        throw new Error(`O campo "${campo.nome}" é numérico, e "${valor}" não é um número.`)
      }
      return ['--field-id', campo.id, '--number', valor.replace(',', '.')]
    }
    case 'DATE': {
      const data = valor === 'hoje' ? hoje : valor
      if (!dataValida(data)) {
        throw new Error(`O campo "${campo.nome}" é data: use AAAA-MM-DD ou hoje, não "${valor}".`)
      }
      return ['--field-id', campo.id, '--date', data]
    }
    case 'ITERATION':
      return ['--field-id', campo.id, '--iteration-id', escolherIteracao(campo.iteracoes, valor, hoje).id]
    case 'TEXT':
      return ['--field-id', campo.id, '--text', valor]
    default:
      throw new Error(`O campo "${campo.nome}" (${campo.tipo}) não é preenchido por este script.`)
  }
}

function hojeLocal() {
  const agora = new Date()
  const doisDigitos = (numero) => String(numero).padStart(2, '0')
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`
}

function gh(argumentos) {
  return execFileSync('gh', argumentos, { encoding: 'utf8' }).trim()
}

const CONSULTA_DO_QUADRO = `
query($dono: String!, $numero: Int!) {
  repositoryOwner(login: $dono) {
    ... on ProjectV2Owner {
      projectV2(number: $numero) {
        id
        fields(first: 50) {
          nodes {
            ... on ProjectV2FieldCommon { id name dataType }
            ... on ProjectV2SingleSelectField { options { id name } }
            ... on ProjectV2IterationField {
              configuration { iterations { id title startDate duration } }
            }
          }
        }
      }
    }
  }
}`

function lerQuadro(configuracao) {
  const resposta = JSON.parse(
    gh([
      'api',
      'graphql',
      '-f',
      `query=${CONSULTA_DO_QUADRO}`,
      '-f',
      `dono=${configuracao.dono}`,
      '-F',
      `numero=${configuracao.numero}`,
    ]),
  )
  const projeto = resposta.data?.repositoryOwner?.projectV2
  if (!projeto) {
    throw new Error(`Projeto ${configuracao.numero} de "${configuracao.dono}" não encontrado.`)
  }
  return { id: projeto.id, campos: normalizarCampos(projeto.fields.nodes) }
}

function atualizar(configuracao, issue, coluna, valores) {
  const quadro = lerQuadro(configuracao)
  const hoje = hojeLocal()
  const edicoes = []
  if (coluna !== null) {
    const campo = campoDoQuadro(quadro.campos, configuracao.campo)
    edicoes.push([coluna, argumentosDoValor(campo, nomeDaColuna(configuracao, coluna), hoje)])
  }
  for (const { chave, valor } of valores) {
    const campo = campoDoQuadro(quadro.campos, configuracao.campos[chave])
    edicoes.push([`${chave}=${valor}`, argumentosDoValor(campo, valor, hoje)])
  }

  // Tudo conferido antes de mexer no quadro: valor inválido não deixa a issue pela metade.
  // item-add devolve o item que já existe quando a issue já está no quadro.
  const endereco = gh(['issue', 'view', issue, '--json', 'url', '--jq', '.url'])
  const projeto = [String(configuracao.numero), '--owner', configuracao.dono]
  const item = JSON.parse(gh(['project', 'item-add', ...projeto, '--url', endereco, '--format', 'json'])).id
  for (const [, argumentos] of edicoes) {
    gh(['project', 'item-edit', '--project-id', quadro.id, '--id', item, ...argumentos])
  }
  return edicoes.map(([descricao]) => descricao)
}

function listarCampos(configuracao) {
  const quadro = lerQuadro(configuracao)
  const linhas = [`Colunas (${configuracao.campo}):`]
  for (const [chave, nome] of Object.entries(configuracao.colunas)) linhas.push(`  ${chave}: ${nome}`)
  linhas.push('Campos:')
  for (const [chave, nome] of Object.entries(configuracao.campos)) {
    const campo = quadro.campos.find((candidato) => candidato.nome === nome)
    const valores =
      campo === undefined
        ? 'não existe no quadro'
        : campo.tipo === 'SINGLE_SELECT'
          ? campo.opcoes.map(({ name }) => name).join(', ')
          : campo.tipo === 'ITERATION'
            ? `atual, proxima, ${campo.iteracoes.map(({ title }) => title).join(', ')}`
            : campo.tipo === 'DATE'
              ? 'AAAA-MM-DD ou hoje'
              : campo.tipo === 'NUMBER'
                ? 'número'
                : 'texto'
    linhas.push(`  --${chave} (${nome}): ${valores}`)
  }
  linhas.push(`Qualquer campo aceita "${LIMPAR}" para apagar o valor.`)
  return linhas.join('\n')
}

const USO =
  'Uso:\n' +
  '  node scripts/quadro.mjs mover <issue> <coluna> [--<campo> <valor>]...\n' +
  '  node scripts/quadro.mjs definir <issue> --<campo> <valor> [--<campo> <valor>]...\n' +
  '  node scripts/quadro.mjs campos\n'

function principal() {
  const [comando, issue, ...resto] = process.argv.slice(2)
  const configuracao = lerConfiguracao(readFileSync(ARQUIVO_DE_CONFIGURACAO, 'utf8'))
  const ehIssue = /^\d+$/.test(issue ?? '')

  if (comando === 'mover' && ehIssue && resto.length >= 1) {
    const [coluna, ...opcoes] = resto
    nomeDaColuna(configuracao, coluna)
    const feito = atualizar(configuracao, issue, coluna, lerValores(opcoes, configuracao))
    process.stdout.write(`Issue #${issue} no quadro: ${feito.join(', ')}.\n`)
    return
  }
  if (comando === 'definir' && ehIssue && resto.length >= 2) {
    const feito = atualizar(configuracao, issue, null, lerValores(resto, configuracao))
    process.stdout.write(`Issue #${issue} no quadro: ${feito.join(', ')}.\n`)
    return
  }
  if (comando === 'campos' && issue === undefined) {
    process.stdout.write(`${listarCampos(configuracao)}\n`)
    return
  }

  process.stderr.write(USO)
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
