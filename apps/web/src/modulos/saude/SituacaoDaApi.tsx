import { ErroDaApi } from '@/compartilhado/api'

import { useSaude } from './consultas'

type Situacao = 'verificando' | 'no-ar' | 'banco-fora' | 'fora'

const TEXTOS: Record<Situacao, string> = {
  verificando: 'Verificando o serviço...',
  'no-ar': 'Serviço no ar',
  'banco-fora': 'Serviço no ar, sem acesso ao banco de dados',
  fora: 'Serviço fora do ar',
}

export function SituacaoDaApi() {
  const { data, error, isPending, isError } = useSaude()

  // O erro vem antes do dado: numa nova consulta que falha, o TanStack Query guarda a resposta
  // anterior, e a tela diria que o serviço está no ar
  let situacao: Situacao
  if (isPending) situacao = 'verificando'
  else if (isError) situacao = 'fora'
  else situacao = data.banco === 'ok' ? 'no-ar' : 'banco-fora'

  const codigoParaOSuporte = error instanceof ErroDaApi ? error.traceId : undefined

  return (
    <div role="status" className="text-sm text-muted-foreground">
      <p>{TEXTOS[situacao]}</p>
      {codigoParaOSuporte && <p>Código para o suporte: {codigoParaOSuporte}</p>}
    </div>
  )
}
