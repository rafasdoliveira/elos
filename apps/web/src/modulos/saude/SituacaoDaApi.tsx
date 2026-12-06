import { useEffect, useState } from 'react'

import { ErroDaApi } from '@/compartilhado/api'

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
  const [codigoParaOSuporte, setCodigoParaOSuporte] = useState<string>()

  useEffect(() => {
    let ativo = true
    buscarSaude()
      .then((resposta) => ativo && setSituacao(resposta.banco === 'ok' ? 'no-ar' : 'banco-fora'))
      .catch((erro: unknown) => {
        if (!ativo) return
        setSituacao('fora')
        if (erro instanceof ErroDaApi) setCodigoParaOSuporte(erro.traceId)
      })
    return () => {
      ativo = false
    }
  }, [])

  return (
    <div role="status" className="text-sm text-muted-foreground">
      <p>{TEXTOS[situacao]}</p>
      {codigoParaOSuporte && <p>Código para o suporte: {codigoParaOSuporte}</p>}
    </div>
  )
}
