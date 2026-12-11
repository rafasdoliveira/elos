import { useEffect, type ReactNode } from 'react'

import '@fontsource-variable/schibsted-grotesk'

// Base das páginas de apresentação, com a letra delas (SPEC-030). Ao sair, a página seguinte abre do
// começo: o link do rodapé a deixaria rolada até o meio
export function Folha({ children }: { children: ReactNode }) {
  useEffect(() => () => window.scrollTo(0, 0), [])
  return (
    <div className="font-apresentacao flex min-h-svh flex-col text-lg leading-relaxed">
      {children}
    </div>
  )
}
