import { useState } from 'react'
import { useNavigate } from 'react-router'

import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { Destaque } from '@/compartilhado/paginas/Pagina'
import { Button } from '@/components/ui/button'

import { useOfertas } from './consultas'
import { DialogoDaRetirada } from './DialogoDaRetirada'
import { AVISO_DA_RETIRADA, dataDaValidade, itensPorExtenso } from './formato'

// Qual doação está sendo combinada e o botão do código, para a conversa não ficar sem contexto
export function RetiradaDaOferta({ id }: { id: string }) {
  const navegar = useNavigate()
  const ofertas = useOfertas()
  const [confirmando, setConfirmando] = useState(false)
  const oferta = ofertas.data?.find((candidata) => candidata.id === id)
  if (!oferta) return null
  return (
    <Destaque className="sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="text-lg leading-snug font-semibold break-words">{oferta.produto}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
          <span>{ROTULOS_DAS_CATEGORIAS[oferta.categoria]}</span>
          <span>{itensPorExtenso(oferta.itens)}</span>
          <span>Validade {dataDaValidade(oferta.validade)}</span>
        </div>
      </div>
      {oferta.situacao === 'conectada' && !oferta.codigoDaEntrega && (
        <Button
          variant="destaque"
          className="w-full sm:w-auto"
          onClick={() => setConfirmando(true)}
        >
          Confirmar retirada
        </Button>
      )}
      {confirmando && (
        <DialogoDaRetirada
          oferta={oferta}
          aoFechar={() => setConfirmando(false)}
          aoConfirmar={() => void navegar('/doador', { state: { aviso: AVISO_DA_RETIRADA } })}
        />
      )}
    </Destaque>
  )
}
