import { z } from 'zod'

// API do provedor simulado (SPEC-017, ADR-022): quem chama é o serviço de entregas, pela rede
// interna. Os schemas são estritos para nome, razão social ou CNPJ não entrarem nem por engano
// (ADR-008)

export const MENSAGEM_DE_COTACAO_INVALIDA = 'Dados da cotação inválidos.'
export const MENSAGEM_DE_COTACAO_NAO_ENCONTRADA = 'Cotação não encontrada.'
export const MENSAGEM_DE_COTACAO_VENCIDA = 'Cotação vencida. Peça uma nova cotação.'
export const MENSAGEM_DE_CEP_FORA_DA_COTACAO = 'Os CEPs não são os da cotação.'
export const MENSAGEM_DE_PEDIDO_INVALIDO = 'Dados do pedido inválidos.'
export const MENSAGEM_DE_PEDIDO_NAO_ENCONTRADO = 'Pedido não encontrado.'
export const MENSAGEM_DE_PEDIDO_NAO_CANCELAVEL = 'Este pedido não pode mais ser cancelado.'
export const MENSAGEM_DE_CHAVE_INVALIDA = 'Chave de API inválida.'

export const veiculoDaEntrega = z.enum(['moto', 'carro'])

const cepDoPonto = z
  .string()
  .regex(/^\d{5}-?\d{3}$/)
  .transform((cep) => cep.replace('-', ''))

export const pedidoDeCotacao = z.strictObject({
  veiculo: veiculoDaEntrega,
  coleta: z.strictObject({ cep: cepDoPonto }),
  entrega: z.strictObject({ cep: cepDoPonto }),
})

export const respostaDaCotacao = z.object({
  id: z.uuid(),
  veiculo: veiculoDaEntrega,
  distanciaEmKm: z.number().positive(),
  valorEmCentavos: z.number().int().positive(),
  prazoEmMinutos: z.number().int().positive(),
  validaAte: z.iso.datetime(),
})

// De 10 a 13 dígitos: um CNPJ, com 14, não passa por telefone
const telefone = z
  .string()
  .trim()
  .regex(/^\+?[\d\s()-]+$/)
  .refine((valor) => {
    const digitos = valor.replace(/\D/g, '').length
    return digitos >= 10 && digitos <= 13
  })

const pontoDoPedido = z.strictObject({
  endereco: z.string().trim().min(1).max(300),
  cep: cepDoPonto,
  contato: telefone,
})

export const novoPedidoDeEntrega = z.strictObject({
  cotacao: z.uuid(),
  referencia: z.string().trim().min(1).max(64),
  coleta: pontoDoPedido,
  entrega: pontoDoPedido,
  itens: z.strictObject({
    volumes: z.number().int().positive().max(100_000),
    pesoEmKg: z.number().positive(),
    volumeEmM3: z.number().positive(),
  }),
})

export const situacaoDoPedidoDeEntrega = z.enum([
  'recebido',
  'entregador-designado',
  'coletado',
  'a-caminho-da-entrega',
  'entregue',
  'sem-entregador',
  'cancelado',
])

export const motivoDoCancelamentoDaEntrega = z.enum(['cliente', 'entregador'])

// Sem endereço nem contato: quem os tem é o serviço de entregas
export const respostaDoPedidoDeEntrega = z.strictObject({
  id: z.string().regex(/^ENT-[A-Z2-9]{4}$/),
  referencia: z.string(),
  veiculo: veiculoDaEntrega,
  distanciaEmKm: z.number().positive(),
  valorEmCentavos: z.number().int().positive(),
  situacao: situacaoDoPedidoDeEntrega,
  motivoDoCancelamento: motivoDoCancelamentoDaEntrega.optional(),
  // Só em entregador-designado (SPEC-028): a hora da designação mais o tempo até a coleta
  coletaPrevistaEm: z.iso.datetime().optional(),
  historico: z.array(z.object({ situacao: situacaoDoPedidoDeEntrega, em: z.iso.datetime() })),
})

// Webhook da mudança de situação (SPEC-023, ADR-022). A assinatura é o HMAC-SHA256, em
// hexadecimal, de "<X-Timestamp>.<corpo>" com o segredo do ambiente, precedido de "sha256="
export const CABECALHO_DA_ASSINATURA = 'x-assinatura'
export const CABECALHO_DO_TIMESTAMP = 'x-timestamp'
export const PREFIXO_DA_ASSINATURA = 'sha256='
// Mais velho ou mais adiantado que isso, o evento é recusado: limita a repetição de um evento capturado
export const JANELA_DO_EVENTO_EM_SEGUNDOS = 5 * 60
export const TAMANHO_MINIMO_DO_SEGREDO_DO_WEBHOOK = 32
export const MENSAGEM_DO_SEGREDO_DO_WEBHOOK = `SIMULADOR_SEGREDO_DO_WEBHOOK precisa de ${TAMANHO_MINIMO_DO_SEGREDO_DO_WEBHOOK} caracteres ou mais.`
export const MENSAGEM_DE_ASSINATURA_INVALIDA = 'Assinatura inválida.'
export const MENSAGEM_DE_EVENTO_FORA_DO_PRAZO = 'Evento fora do prazo.'
export const MENSAGEM_DE_EVENTO_INVALIDO = 'Evento inválido.'

// Sem endereço nem contato: o serviço de entregas já os tem (ADR-008)
export const eventoDoPedidoDeEntrega = z.strictObject({
  id: z.uuid(),
  pedido: z.string().regex(/^ENT-[A-Z2-9]{4}$/),
  referencia: z.string(),
  situacao: situacaoDoPedidoDeEntrega,
  motivoDoCancelamento: motivoDoCancelamentoDaEntrega.optional(),
  // Só no evento de entregador-designado (SPEC-028); opcional para o evento de antes continuar válido
  coletaPrevistaEm: z.iso.datetime().optional(),
  em: z.iso.datetime(),
})

// Configuração da simulação, trocada inteira pelo operador (SPEC-027)
export const MENSAGEM_DE_CONFIGURACAO_INVALIDA = 'Configuração inválida. Confira os valores.'
export const MENSAGEM_DA_CONFIGURACAO_SALVA = 'Configuração salva.'
export const MENSAGEM_DA_CONFIGURACAO_NAO_SALVA = 'Não foi possível salvar. Tente de novo.'

// Os mesmos limites no servidor e no formulário da tela 6.4 (CA-6, CA-11)
export const LIMITES_DA_CONFIGURACAO = {
  minutos: { min: 0, max: 1440 },
  porcentagem: { min: 0, max: 100 },
  // Nunca zero: o valor da cotação é sempre positivo
  baseEmCentavos: { min: 1, max: 100_000 },
  porKmEmCentavos: { min: 0, max: 10_000 },
  prazoEmMinutos: { min: 1, max: 1440 },
} as const

function inteiro({ min, max }: { min: number; max: number }) {
  return z.number().int().min(min).max(max)
}

const minutos = inteiro(LIMITES_DA_CONFIGURACAO.minutos)
const porcentagem = inteiro(LIMITES_DA_CONFIGURACAO.porcentagem)
const tarifaDoVeiculo = z.strictObject({
  baseEmCentavos: inteiro(LIMITES_DA_CONFIGURACAO.baseEmCentavos),
  porKmEmCentavos: inteiro(LIMITES_DA_CONFIGURACAO.porKmEmCentavos),
  prazoEmMinutos: inteiro(LIMITES_DA_CONFIGURACAO.prazoEmMinutos),
})

export const configuracaoDaSimulacao = z.strictObject({
  modoManual: z.boolean(),
  minutosAteDesignar: minutos,
  minutosAteColeta: minutos,
  minutosAteEntrega: minutos,
  falhaSemEntregador: porcentagem,
  falhaCancelamento: porcentagem,
  tarifas: z.strictObject({ moto: tarifaDoVeiculo, carro: tarifaDoVeiculo }),
})

// O segredo da assinatura nunca sai do servidor
export const respostaDaConfiguracao = configuracaoDaSimulacao.extend({ urlDoWebhook: z.url() })

export type ConfiguracaoDaSimulacao = z.infer<typeof configuracaoDaSimulacao>
export type RespostaDaConfiguracao = z.infer<typeof respostaDaConfiguracao>
export type VeiculoDaEntrega = z.infer<typeof veiculoDaEntrega>
export type PedidoDeCotacao = z.infer<typeof pedidoDeCotacao>
export type RespostaDaCotacao = z.infer<typeof respostaDaCotacao>
export type NovoPedidoDeEntrega = z.infer<typeof novoPedidoDeEntrega>
export type SituacaoDoPedidoDeEntrega = z.infer<typeof situacaoDoPedidoDeEntrega>

// Situações de onde o pedido não sai mais (SPEC-017): sem controles no painel (SPEC-024)
export const SITUACOES_FINAIS_DO_PEDIDO: readonly SituacaoDoPedidoDeEntrega[] = [
  'entregue',
  'sem-entregador',
  'cancelado',
]
export type MotivoDoCancelamentoDaEntrega = z.infer<typeof motivoDoCancelamentoDaEntrega>
export type RespostaDoPedidoDeEntrega = z.infer<typeof respostaDoPedidoDeEntrega>
export type EventoDoPedidoDeEntrega = z.infer<typeof eventoDoPedidoDeEntrega>

// Painel do operador (SPEC-024, ADR-022)
export const MENSAGEM_DE_ENTRADA_DO_OPERADOR_RECUSADA = 'Usuário ou senha incorretos.'
export const MENSAGEM_DA_CONFIGURACAO_DO_OPERADOR =
  'Configure SIMULADOR_OPERADOR_USUARIO e SIMULADOR_OPERADOR_SENHA_HASH (argon2id).'
export const MENSAGEM_DA_SITUACAO_QUE_MUDOU = 'A situação do pedido mudou. Atualize a página.'
export const MENSAGEM_DE_AVISO_NAO_REENVIAVEL = 'Só o aviso esgotado pode ser reenviado.'
export const MENSAGEM_DE_AVISO_NAO_ENCONTRADO = 'Aviso não encontrado.'
export const MENSAGEM_DO_PEDIDO_TERMINADO = 'Este pedido já terminou.'
export const MENSAGEM_DO_PONTO_APAGADO = 'Apagado 30 dias depois do fim do pedido.'
export const TAMANHO_DA_PAGINA_DE_PEDIDOS = 50

export const ROTULOS_DAS_SITUACOES_DO_PEDIDO: Record<SituacaoDoPedidoDeEntrega, string> = {
  recebido: 'Recebido',
  'entregador-designado': 'Entregador designado',
  coletado: 'Coletado',
  'a-caminho-da-entrega': 'A caminho da entrega',
  entregue: 'Entregue',
  'sem-entregador': 'Sem entregador',
  cancelado: 'Cancelado',
}

export const envioDoAviso = z.enum(['pendente', 'entregue', 'esgotado'])

export const ROTULOS_DO_ENVIO_DO_AVISO: Record<EnvioDoAviso, string> = {
  pendente: 'Pendente',
  entregue: 'Entregue',
  esgotado: 'Esgotado',
}

export const entradaDoOperador = z.strictObject({
  usuario: z.string().trim().min(1).max(200),
  senha: z.string().min(1).max(200),
})

export const sessaoDoOperador = z.strictObject({ usuario: z.string() })

export const pedidoNaListaDoOperador = z.strictObject({
  id: z.string(),
  situacao: situacaoDoPedidoDeEntrega,
  veiculo: veiculoDaEntrega,
  valorEmCentavos: z.number().int(),
  recebidoEm: z.iso.datetime(),
  situacaoDesde: z.iso.datetime(),
})

export const pedidosDoOperador = z.strictObject({
  metricas: z.strictObject({
    emAndamento: z.number().int(),
    entregues: z.number().int(),
    comFalha: z.number().int(),
    avisosEsgotados: z.number().int(),
  }),
  pedidos: z.array(pedidoNaListaDoOperador),
  temMais: z.boolean(),
})

// Endereço e contato só para o operador; sem nome nem CNPJ (ADR-022). Vazio depois da limpeza de 30 dias
const pontoNoPainel = z
  .strictObject({ endereco: z.string(), cep: z.string(), contato: z.string() })
  .nullable()

export const avisoDoPedido = z.strictObject({
  id: z.uuid(),
  situacao: situacaoDoPedidoDeEntrega,
  em: z.iso.datetime(),
  envio: envioDoAviso,
  proximaEm: z.iso.datetime().nullable(),
  tentativas: z.array(
    z.strictObject({
      numero: z.number().int().positive(),
      em: z.iso.datetime(),
      status: z.number().int().nullable(),
    }),
  ),
})

export const detalheDoPedidoDoOperador = z.strictObject({
  id: z.string(),
  situacao: situacaoDoPedidoDeEntrega,
  motivoDoCancelamento: motivoDoCancelamentoDaEntrega.optional(),
  veiculo: veiculoDaEntrega,
  distanciaEmKm: z.number(),
  valorEmCentavos: z.number().int(),
  itens: z.strictObject({
    volumes: z.number().int(),
    pesoEmKg: z.number(),
    volumeEmM3: z.number(),
  }),
  coleta: pontoNoPainel,
  entrega: pontoNoPainel,
  historico: z.array(z.strictObject({ situacao: situacaoDoPedidoDeEntrega, em: z.iso.datetime() })),
  avisos: z.array(avisoDoPedido),
})

export type EnvioDoAviso = z.infer<typeof envioDoAviso>
export type EntradaDoOperador = z.infer<typeof entradaDoOperador>
export type SessaoDoOperador = z.infer<typeof sessaoDoOperador>
export type PedidoNaListaDoOperador = z.infer<typeof pedidoNaListaDoOperador>
export type PedidosDoOperador = z.infer<typeof pedidosDoOperador>
export type AvisoDoPedido = z.infer<typeof avisoDoPedido>
export type DetalheDoPedidoDoOperador = z.infer<typeof detalheDoPedidoDoOperador>
