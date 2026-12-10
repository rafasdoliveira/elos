import { existsSync } from 'node:fs'
import { join } from 'node:path'

import type { NestExpressApplication } from '@nestjs/platform-express'
import type { Express, Request, Response } from 'express'

// O build do painel (apps/simulador-entregas/painel), copiado ao lado do dist na imagem
export const PASTA_DO_PAINEL = join(import.meta.dirname, '..', '..', '..', 'painel', 'dist')

// O servidor do simulador entrega o painel do operador em /painel (ADR-022, SPEC-024). Os arquivos
// saem antes das rotas do Nest, sem passar pelos guards: são públicos, e os dados ficam nas rotas
// /operador, que pedem a sessão. Os outros caminhos de /painel sem extensão são telas do React
// Router; um arquivo que não existe cai no 404 do Nest
export function servirPainel(app: NestExpressApplication, pasta = PASTA_DO_PAINEL): boolean {
  const pagina = join(pasta, 'index.html')
  if (!existsSync(pagina)) return false
  app.useStaticAssets(pasta, { prefix: '/painel', index: false })
  const express = app.getHttpAdapter().getInstance() as Express
  express.get(/^\/painel(\/[^.]*)?$/, (_requisicao: Request, resposta: Response) =>
    resposta.sendFile(pagina),
  )
  express.get('/', (_requisicao: Request, resposta: Response) => resposta.redirect('/painel/'))
  return true
}
