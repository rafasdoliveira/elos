import * as React from 'react'

const MOBILE_BREAKPOINT = 768
const CONSULTA = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

// Lido do matchMedia pelo useSyncExternalStore: o gerado pelo shadcn chamava setState num efeito
function assinar(aoMudar: () => void) {
  const lista = window.matchMedia(CONSULTA)
  lista.addEventListener('change', aoMudar)
  return () => lista.removeEventListener('change', aoMudar)
}

export function useIsMobile() {
  return React.useSyncExternalStore(
    assinar,
    () => window.matchMedia(CONSULTA).matches,
    () => false,
  )
}
