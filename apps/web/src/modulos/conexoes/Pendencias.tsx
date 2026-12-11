import type { PropostaNaLista } from '@elos/contratos'
import { Clock } from 'lucide-react'
import { Link } from 'react-router'

import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { dataEHoraEmFortaleza, tempoQueFalta } from '@/compartilhado/horario'
import { IconeDaCategoria } from '@/compartilhado/paginas/Icones'
import { Destaque } from '@/compartilhado/paginas/Pagina'
import { Situacao } from '@/compartilhado/paginas/Situacao'
import { Button } from '@/components/ui/button'

function oQueFazer(proposta: PropostaNaLista): string {
  if (proposta.aguardaValor) return 'Confirme o novo valor da entrega'
  return `Responda até ${dataEHoraEmFortaleza(proposta.prazo)}`
}

function Falta({ proposta }: { proposta: PropostaNaLista }) {
  const resta = proposta.aguardaValor ? undefined : tempoQueFalta(proposta.prazo)
  if (!resta) return null
  return (
    <Situacao tom="alerta" icone={Clock}>
      {resta}
    </Situacao>
  )
}

// O que espera resposta, já na ordem do prazo: a primeira em destaque e as outras em cartões
export function Pendencias({ propostas }: { propostas: PropostaNaLista[] }) {
  return (
    <ul className="space-y-3">
      {propostas.map((proposta, posicao) => (
        <li key={proposta.id}>
          {posicao === 0 ? <Primeira proposta={proposta} /> : <Outra proposta={proposta} />}
        </li>
      ))}
    </ul>
  )
}

function Primeira({ proposta }: { proposta: PropostaNaLista }) {
  return (
    <Destaque className="sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1.5">
        <p className="text-lg leading-snug font-semibold break-words">{proposta.produto}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-90">
          <span>{ROTULOS_DAS_CATEGORIAS[proposta.categoria]}</span>
          <span>{oQueFazer(proposta)}</span>
        </div>
        <Falta proposta={proposta} />
      </div>
      <Button asChild variant="destaque" className="w-full sm:w-auto">
        <Link to={`/instituicao/propostas/${proposta.id}`}>Ver proposta</Link>
      </Button>
    </Destaque>
  )
}

function Outra({ proposta }: { proposta: PropostaNaLista }) {
  return (
    <div className="bg-card flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 gap-3">
        <IconeDaCategoria categoria={proposta.categoria} />
        <div className="min-w-0 space-y-1.5">
          <p className="font-medium break-words">{proposta.produto}</p>
          <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span>{ROTULOS_DAS_CATEGORIAS[proposta.categoria]}</span>
            <span>{oQueFazer(proposta)}</span>
          </div>
          <Falta proposta={proposta} />
        </div>
      </div>
      <Button asChild variant="outline" className="w-full sm:w-auto">
        <Link to={`/instituicao/propostas/${proposta.id}`}>Ver proposta</Link>
      </Button>
    </div>
  )
}
