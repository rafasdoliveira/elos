import { SetMetadata } from '@nestjs/common'

export const SEM_CHAVE_DE_API = 'semChaveDeApi'

// As rotas do painel usam a sessão do operador no lugar da chave de API do provedor (SPEC-024)
export const SemChaveDeApi = () => SetMetadata(SEM_CHAVE_DE_API, true)
