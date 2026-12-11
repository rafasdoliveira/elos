import { z } from 'zod'

import { componenteDaPontuacao, formaDeChegada, situacaoDaProposta } from './conexoes.js'
import { autorDaMensagem } from './mensagens.js'
import {
  categoriaDaNecessidade,
  prioridadeDaNecessidade,
  situacaoDaNecessidade,
  unidadeDaNecessidade,
} from './necessidades.js'
import { categoriaDaOferta, situacaoDaOferta } from './ofertas.js'
import { pesosDaPontuacao } from './pontuacao.js'
import { situacaoDoPedidoDeEntrega } from './simulador-entregas.js'

// A visão do admin sobre ofertas, necessidades e conexões (SPEC-032 e SPEC-033). O admin vê
// razão social e CNPJ; nada disso chega a doador ou instituição (ADR-008)

const busca = z.string().trim().max(120).optional()

export const MENSAGEM_DE_CONEXAO_NAO_ENCONTRADA = 'Conexão não encontrada.'

export const filtroDeOfertasDaAuditoria = z.object({
  situacao: situacaoDaOferta.optional(),
  categoria: categoriaDaOferta.optional(),
  busca,
})

export const filtroDeNecessidadesDaAuditoria = z.object({
  situacao: situacaoDaNecessidade.optional(),
  categoria: categoriaDaNecessidade.optional(),
  busca,
})

export const filtroDeConexoesDaAuditoria = z.object({
  situacao: situacaoDaProposta.optional(),
  busca,
})

const identificacao = z.object({ razaoSocial: z.string(), cnpj: z.string() })

export const ofertaNaAuditoria = z.object({
  id: z.uuid(),
  doador: identificacao,
  produto: z.string(),
  categoria: categoriaDaOferta,
  situacao: situacaoDaOferta,
  validade: z.iso.date(),
  criadaEm: z.iso.datetime(),
})

export const ofertasNaAuditoria = z.array(ofertaNaAuditoria)

export const necessidadeNaAuditoria = z.object({
  id: z.uuid(),
  instituicao: identificacao,
  descricao: z.string(),
  categoria: categoriaDaNecessidade,
  prioridade: prioridadeDaNecessidade,
  quantidade: z.number().int().positive(),
  atendido: z.number().int().nonnegative(),
  unidade: unidadeDaNecessidade,
  situacao: situacaoDaNecessidade,
  criadaEm: z.iso.datetime(),
})

export const necessidadesNaAuditoria = z.array(necessidadeNaAuditoria)

export const conexaoNaAuditoria = z.object({
  id: z.uuid(),
  doador: z.object({ razaoSocial: z.string() }),
  produto: z.string(),
  instituicao: z.object({ razaoSocial: z.string() }),
  necessidade: z.object({ descricao: z.string() }),
  situacao: situacaoDaProposta,
  prazo: z.iso.datetime(),
  criadaEm: z.iso.datetime(),
  chegada: formaDeChegada.optional(),
  situacaoDaEntrega: situacaoDoPedidoDeEntrega.optional(),
  retiradaEm: z.iso.datetime().optional(),
  entregueEm: z.iso.datetime().optional(),
})

export const conexoesNaAuditoria = z.array(conexaoNaAuditoria)

export const detalheDaAuditoria = z.object({
  conexao: conexaoNaAuditoria.extend({
    oferta: z.object({
      id: z.uuid(),
      produto: z.string(),
      categoria: categoriaDaOferta,
      validade: z.iso.date(),
    }),
    necessidade: z.object({
      id: z.uuid(),
      descricao: z.string(),
      categoria: categoriaDaNecessidade,
      prioridade: prioridadeDaNecessidade,
      quantidade: z.number().int().positive(),
      atendido: z.number().int().nonnegative(),
      unidade: unidadeDaNecessidade,
    }),
    doador: identificacao,
    instituicao: identificacao,
    respondidaEm: z.iso.datetime().nullable(),
    devolvidaEm: z.iso.datetime().nullable(),
  }),
  pontuacao: z.object({
    total: z.number().int(),
    componentes: z.array(componenteDaPontuacao),
    pesos: pesosDaPontuacao.nullable(),
  }),
  anteriores: z.array(
    z.object({
      instituicao: z.string(),
      situacao: z.enum(['recusada', 'expirada']),
      em: z.iso.datetime(),
    }),
  ),
  linhaDoTempo: z.array(z.object({ em: z.iso.datetime(), texto: z.string() })),
  conversa: z.array(
    z.object({
      id: z.uuid(),
      autor: autorDaMensagem,
      texto: z.string(),
      enviadaEm: z.iso.datetime(),
      removida: z.boolean(),
    }),
  ),
})

export type FiltroDeOfertasDaAuditoria = z.infer<typeof filtroDeOfertasDaAuditoria>
export type FiltroDeNecessidadesDaAuditoria = z.infer<typeof filtroDeNecessidadesDaAuditoria>
export type FiltroDeConexoesDaAuditoria = z.infer<typeof filtroDeConexoesDaAuditoria>
export type OfertaNaAuditoria = z.infer<typeof ofertaNaAuditoria>
export type NecessidadeNaAuditoria = z.infer<typeof necessidadeNaAuditoria>
export type ConexaoNaAuditoria = z.infer<typeof conexaoNaAuditoria>
export type DetalheDaAuditoria = z.infer<typeof detalheDaAuditoria>
