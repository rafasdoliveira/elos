import { z } from 'zod'

import { categoriaDaNecessidade, unidadeDaNecessidade } from './necessidades.js'
import { telefoneComDdd } from './ofertas.js'
import { situacaoDoPedidoDeEntrega, veiculoDaEntrega } from './simulador-entregas.js'

// Propostas da instituição (SPEC-011). Nada do doador: nem nome, CNPJ, endereço, CEP, e-mail,
// condições da oferta nem o id dele (ADR-008, CA-6)

export const MENSAGEM_DE_PROPOSTA_NAO_ENCONTRADA = 'Proposta não encontrada.'
export const MENSAGEM_DE_PROPOSTA_RESPONDIDA = 'Esta proposta não está mais aguardando resposta.'

export const situacaoDaProposta = z.enum([
  'pendente',
  'aceita',
  'recusada',
  'expirada',
  // Aceita que passou adiante sem chegar (SPEC-026)
  'devolvida',
])

export const motivoDaDevolucao = z.enum(['prazo', 'validade', 'desistencia'])

export const formaDeChegada = z.enum(['entrega', 'retirada'])
// refrigerado e limite vêm da oferta (só retirada); dados, do CEP ou do telefone que faltam
export const motivoSemEntrega = z.enum(['refrigerado', 'limite', 'dados'])

export const propostaNaLista = z.object({
  id: z.uuid(),
  produto: z.string(),
  categoria: categoriaDaNecessidade,
  situacao: situacaoDaProposta,
  prazo: z.iso.datetime(),
  // Só depois da retirada confirmada pelo doador (SPEC-012, CA-10 e CA-11)
  retiradaEm: z.iso.datetime().optional(),
  // Só depois da entrega concluída (SPEC-019, CA-14)
  entregueEm: z.iso.datetime().optional(),
  // A entrega ficou mais cara e espera a decisão da instituição (SPEC-026, CA-7)
  aguardaValor: z.boolean().optional(),
  motivoDaDevolucao: motivoDaDevolucao.optional(),
})

export const propostasDaInstituicao = z.array(propostaNaLista)

export const componenteDaPontuacao = z.object({
  nome: z.string(),
  nota: z.number().int(),
  frase: z.string(),
})

export const propostaDaInstituicao = propostaNaLista.extend({
  itens: z.number().int().positive(),
  validade: z.iso.date(),
  // A frase da proximidade, no lugar da distância em km (SPEC-011, "Contratos e integrações")
  distancia: z.string(),
  necessidade: z.object({
    descricao: z.string(),
    falta: z.number().int().nonnegative(),
    unidade: unidadeDaNecessidade,
  }),
  pontuacao: z.number().int(),
  componentes: z.array(componenteDaPontuacao),
  // Só na aceita e ainda não retirada: o endereço do doador, sem mais nada dele (ADR-018, SPEC-012)
  enderecoDeRetirada: z.string().optional(),
  codigoDeRetirada: z.string().optional(),
  // Quanto desta doação atende a necessidade; falta nos aceites antigos (SPEC-026)
  quantidadeAceita: z.number().int().positive().optional(),
  // Como a doação chega (SPEC-019). Sem ela, na aceita, a instituição ainda escolhe
  chegada: formaDeChegada.optional(),
  // Por que a entrega não é oferecida, quando só a retirada vale (CA-2 e CA-3)
  semEntrega: motivoSemEntrega.optional(),
  entrega: z
    .object({
      codigo: z.string(),
      situacao: situacaoDoPedidoDeEntrega,
      valorEmCentavos: z.number().int().positive(),
      // As situações com a hora, da mais antiga à mais nova; sem ele, a entrega é de antes da SPEC-025
      historico: z
        .array(z.object({ situacao: situacaoDoPedidoDeEntrega, em: z.iso.datetime() }))
        .optional(),
      // Só na entrega sem entregador ou cancelada (SPEC-025)
      falha: z
        .object({
          validadeVencida: z.boolean(),
          podeTrocar: z.boolean(),
          // Até quando a entrega pode sair antes de a doação passar adiante (SPEC-026)
          esperaAte: z.iso.datetime().optional(),
          proximaTentativaEm: z.iso.datetime().optional(),
          // A cotação que passou do valor que a instituição confirmou (ADR-027)
          novaCotacao: z
            .object({
              valorEmCentavos: z.number().int().positive(),
              confirmadoEmCentavos: z.number().int().positive(),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
})

// Escolha entre entrega e retirada (SPEC-019, ADR-018)
export const MENSAGEM_DE_CHEGADA_ESCOLHIDA = 'A forma de chegada já foi escolhida.'
export const MENSAGEM_DE_TROCA_INDISPONIVEL =
  'A entrega não pode mais ser trocada. Atualize a página.'
export const MENSAGEM_DE_VALOR_MUDADO = 'O valor da entrega mudou. Confira o novo valor.'
export const MENSAGEM_SEM_DECISAO_A_TOMAR =
  'Esta entrega não está aguardando a sua decisão. Atualize a página.'
export const MENSAGEM_DE_SO_RETIRADA = 'Esta doação não tem os dados para a entrega: só a retirada.'
export const MENSAGEM_DE_PROPOSTA_NAO_ACEITA =
  'Aceite a proposta antes de escolher como a doação chega.'
export const MENSAGEM_DE_COTACAO_INDISPONIVEL =
  'Não foi possível cotar a entrega agora. Tente de novo ou escolha a retirada.'
export const MENSAGEM_DE_COTACAO_VENCIDA_NA_PROPOSTA =
  'A cotação venceu. Confira o novo valor e confirme de novo.'

// A cotação que a tela mostra, ou o motivo de só haver a retirada
export const cotacaoDaProposta = z.discriminatedUnion('disponivel', [
  z.object({
    disponivel: z.literal(true),
    cotacao: z.uuid(),
    veiculo: veiculoDaEntrega,
    valorEmCentavos: z.number().int().positive(),
    prazoEmMinutos: z.number().int().positive(),
  }),
  z.object({ disponivel: z.literal(false), motivo: motivoSemEntrega }),
])

export const pedidoDeEntregaDaProposta = z.object({
  cotacao: z.uuid(),
  telefone: telefoneComDdd,
})

// O valor que a instituição viu na tela: se mudou depois, a api recusa (SPEC-026, CA-3)
export const confirmacaoDoValor = z.object({ valorEmCentavos: z.number().int().positive() })

export function mensagemDoAceite(falta: number): string {
  return `Informe um número de 1 a ${falta}.`
}

// O teto é o que falta na necessidade: o web monta o schema com ele, e a api confere com o do banco
export function aceiteDaProposta(falta: number) {
  const mensagem = mensagemDoAceite(falta)
  return z.object({
    atendido: z.coerce
      .number({ error: mensagem })
      .int({ error: mensagem })
      .min(1, { error: mensagem })
      .max(falta, { error: mensagem }),
  })
}

// A api só sabe quanto falta depois de ler a necessidade: o service confere o valor e responde com a
// mesma mensagem do web também para vazio ou texto (CA-9)
export const corpoDoAceite = z.object({ atendido: z.unknown() })

export type SituacaoDaProposta = z.infer<typeof situacaoDaProposta>
export type MotivoDaDevolucao = z.infer<typeof motivoDaDevolucao>
export type ConfirmacaoDoValor = z.infer<typeof confirmacaoDoValor>
export type PropostaNaLista = z.infer<typeof propostaNaLista>
export type PropostaDaInstituicao = z.infer<typeof propostaDaInstituicao>
export type ComponenteDaPontuacao = z.infer<typeof componenteDaPontuacao>
export type CorpoDoAceite = z.infer<typeof corpoDoAceite>
export type FormaDeChegada = z.infer<typeof formaDeChegada>
export type MotivoSemEntrega = z.infer<typeof motivoSemEntrega>
export type CotacaoDaProposta = z.infer<typeof cotacaoDaProposta>
export type PedidoDeEntregaDaProposta = z.infer<typeof pedidoDeEntregaDaProposta>
