import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

export type ResultadoDaConsulta =
  | {
      tipo: 'encontrado'
      razaoSocial: string
      // Como a Receita escreve: "ATIVA", "BAIXADA", "SUSPENSA", "INAPTA", "NULA"
      situacao: string
      codigoNaturezaJuridica: string
      endereco: string
      cep: string
    }
  | { tipo: 'inexistente' }
  | { tipo: 'indisponivel' }

// Só os campos que a plataforma usa. Sócios (qsa), telefones e e-mail da Receita nunca são lidos
interface RespostaDaBrasilApi {
  razao_social: string
  descricao_situacao_cadastral: string
  codigo_natureza_juridica: number | string
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
}

const LIMITE_DA_CONSULTA_MS = 5000
const URL_PADRAO = 'https://brasilapi.com.br'
// A BrasilAPI responde 429 ao User-Agent padrão do fetch do Node ("node"), o que deixava toda
// consulta indisponível (#257)
const USER_AGENT = 'Elos (+https://elos.amorlin.dev)'

function montarEndereco(dados: RespostaDaBrasilApi): string {
  const rua = [dados.logradouro, dados.numero, dados.complemento].filter(Boolean).join(', ')
  const cidade = [dados.municipio, dados.uf].filter(Boolean).join('/')
  return [rua, dados.bairro, cidade].filter(Boolean).join(' · ')
}

// Consulta pública do CNPJ (ADR-021). Qualquer falha que não seja "não existe" vira indisponível,
// e o cadastro segue com a consulta pendente (SPEC-001, CA-6)
@Injectable()
export class ConsultaDeCnpj {
  constructor(private readonly config: ConfigService) {}

  async consultar(cnpj: string): Promise<ResultadoDaConsulta> {
    const base = this.config.get<string>('BRASILAPI_URL') || URL_PADRAO
    let resposta: Response
    try {
      resposta = await fetch(`${base}/api/cnpj/v1/${cnpj}`, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(LIMITE_DA_CONSULTA_MS),
      })
    } catch {
      return { tipo: 'indisponivel' }
    }

    if (resposta.status === 404) return { tipo: 'inexistente' }
    if (!resposta.ok) return { tipo: 'indisponivel' }

    try {
      const dados = (await resposta.json()) as RespostaDaBrasilApi
      return {
        tipo: 'encontrado',
        razaoSocial: dados.razao_social,
        situacao: dados.descricao_situacao_cadastral,
        codigoNaturezaJuridica: String(dados.codigo_natureza_juridica),
        endereco: montarEndereco(dados),
        cep: dados.cep ?? '',
      }
    } catch {
      return { tipo: 'indisponivel' }
    }
  }
}
