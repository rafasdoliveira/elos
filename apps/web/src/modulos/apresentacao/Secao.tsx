import { useId, type ReactNode } from 'react'

// Faixa da apresentação, nomeada pelo próprio título (SPEC-029, CA-20)
export function Secao({
  titulo,
  faixa,
  children,
}: {
  titulo: string
  faixa?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={faixa}>
      <div className="mx-auto max-w-6xl space-y-8 px-6 py-16 lg:py-20">
        <h2 id={id} className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {titulo}
        </h2>
        {children}
      </div>
    </section>
  )
}
