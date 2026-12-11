import { Carregando } from '@/compartilhado/paginas/Moldura'

export function Espera() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Carregando />
    </div>
  )
}
