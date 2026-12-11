import { useSyncExternalStore } from 'react'

// O beforeinstallprompt não está nos tipos do DOM: só o Chrome e o Edge o disparam
export type EventoDeInstalacao = Event & { prompt: () => Promise<unknown> }

// O navegador dispara o convite uma vez, muitas vezes antes da tela de entrada montar: ele fica
// guardado aqui até alguém usá-lo ou dispensá-lo (SPEC-018, CA-2)
let convite: EventoDeInstalacao | null = null
const ouvintes = new Set<() => void>()

function avisar() {
  for (const ouvinte of ouvintes) ouvinte()
}

export function guardarConvite(evento: Event): void {
  evento.preventDefault()
  convite = evento as EventoDeInstalacao
  avisar()
}

export function dispensarConvite(): void {
  convite = null
  avisar()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', guardarConvite)
  window.addEventListener('appinstalled', dispensarConvite)
}

export function useConviteDeInstalacao(): EventoDeInstalacao | null {
  return useSyncExternalStore(
    (aoMudar) => {
      ouvintes.add(aoMudar)
      return () => ouvintes.delete(aoMudar)
    },
    () => convite,
    () => null,
  )
}

// O app aberto pela tela inicial. O Safari do iPhone responde pelo navigator.standalone, que não
// está nos tipos do DOM
export function estaInstalado(): boolean {
  if (window.matchMedia('(display-mode: standalone)').matches) return true
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
}

// Só no build: no `pnpm dev` o service worker guardaria os arquivos do Vite e esconderia as mudanças
export function registrarServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // sem service worker, o app só não abre sem conexão
    })
  })
}
