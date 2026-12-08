import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common'
import type { Perfil } from '@elos/contratos'

import type { RequisicaoComSessao, Sessao } from './guarda-de-sessao.js'

export const CHAVE_DE_ROTA_PUBLICA = 'rotaPublica'
export const CHAVE_DOS_PERFIS = 'perfisExigidos'

// Toda rota declara quem a usa (AGENTS.md, "Autorização"): pública, perfis exigidos ou, sem
// nenhum dos dois, qualquer conta com sessão
export const Publica = () => SetMetadata(CHAVE_DE_ROTA_PUBLICA, true)

export const Perfis = (...perfis: Perfil[]) => SetMetadata(CHAVE_DOS_PERFIS, perfis)

export const SessaoAtual = createParamDecorator(
  (_dado: unknown, ctx: ExecutionContext): Sessao | undefined =>
    ctx.switchToHttp().getRequest<RequisicaoComSessao>().sessao,
)
