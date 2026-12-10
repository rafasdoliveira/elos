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
  em: z.iso.datetime(),
})

// Configuração da simulação, trocada inteira pelo operador (SPEC-027)
export const MENSAGEM_DE_CONFIGURACAO_INVALIDA = 'Configuração inválida. Confira os valores.'

const minutos = z.number().int().min(0).max(1440)
const porcentagem = z.number().int().min(0).max(100)
const tarifaDoVeiculo = z.strictObject({
  // Nunca zero: o valor da cotação é sempre positivo
  baseEmCentavos: z.number().int().min(1).max(100_000),
  porKmEmCentavos: z.number().int().min(0).max(10_000),
  prazoEmMinutos: z.number().int().min(1).max(1440),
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
export type MotivoDoCancelamentoDaEntrega = z.infer<typeof motivoDoCancelamentoDaEntrega>
export type RespostaDoPedidoDeEntrega = z.infer<typeof respostaDoPedidoDeEntrega>
export type EventoDoPedidoDeEntrega = z.infer<typeof eventoDoPedidoDeEntrega>
