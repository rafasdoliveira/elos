import { useEffect, useState } from 'react'

import { buscarSaude } from './api'

type Situacao = 'verificando' | 'no-ar' | 'banco-fora' | 'fora'

const TEXTOS: Record<Situacao, string> = {
  verificando: 'Verificando o serviço...',
  'no-ar': 'Serviço no ar',
  'banco-fora': 'Serviço no ar, sem acesso ao banco de dados',
  fora: 'Serviço fora do ar',
}

export function SituacaoDaApi() {
  const [situacao, setSituacao] = useState<Situacao>('verificando')

  useEffect(() => {
    let ativo = true
    buscarSaude()
      .then((resposta) => ativo && setSituacao(resposta.banco === 'ok' ? 'no-ar' : 'banco-fora'))
      .catch(() => ativo && setSituacao('fora'))
    return () => {
      ativo = false
    }
  }, [])

  return (
    <p role="status" className="text-sm text-muted-foreground">
      {TEXTOS[situacao]}
    </p>
  )
}
