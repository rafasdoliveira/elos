import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { Aviso, Moldura } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { BotaoSair } from '@/modulos/auth'

// O aviso da oferta publicada chega no state da navegação
export type EstadoDoPainel = { aviso?: string } | null

// PENDENTE: o resto do painel do doador vem das HUs #51 e #64
export function PainelDoDoador() {
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico: senão volta ao recarregar a página ou voltar e avançar
  const [estado] = useState(() => location.state as EstadoDoPainel)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])

  return (
    <Moldura titulo="Painel do doador">
      {estado?.aviso && <Aviso>{estado.aviso}</Aviso>}
      <Button asChild>
        <Link to="/doador/ofertas/nova">Nova oferta</Link>
      </Button>
      <BotaoSair />
    </Moldura>
  )
}
