// Desenho da abertura: uma oferta e uma necessidade ligadas, com os nomes cobertos. É o anonimato
// entre as partes (ADR-008) e só ilustra o texto, por isso fica fora do leitor de tela
export function RetratoDaConexao() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md select-none">
      <Ficha parte="Doador" tem="Tem" produto="Pão francês" quantidade="12 kg" />
      <svg viewBox="0 0 96 128" className="text-primary relative z-10 mx-auto -my-5 h-24">
        <g fill="none" stroke="white" strokeWidth="18">
          <rect x="30" y="8" width="36" height="66" rx="18" />
          <rect x="30" y="54" width="36" height="66" rx="18" />
        </g>
        <g fill="none" stroke="currentColor" strokeWidth="9">
          <rect x="30" y="8" width="36" height="66" rx="18" />
          <rect x="30" y="54" width="36" height="66" rx="18" />
        </g>
      </svg>
      <Ficha parte="Instituição" tem="Precisa" produto="Alimentos" quantidade="10 kg" />
    </div>
  )
}

function Ficha({
  parte,
  tem,
  produto,
  quantidade,
}: {
  parte: string
  tem: string
  produto: string
  quantidade: string
}) {
  return (
    <div className="bg-card rounded-xl border p-5">
      <div className="flex items-center justify-between gap-4 border-b pb-3">
        <span className="text-muted-foreground text-sm">{parte}</span>
        <span className="bg-foreground h-4 w-36 rounded-sm" />
      </div>
      <div className="flex items-baseline justify-between gap-4 pt-3">
        <span className="text-lg font-semibold">
          {tem}: {produto.toLowerCase()}
        </span>
        <span className="text-primary text-lg font-semibold tabular-nums">{quantidade}</span>
      </div>
    </div>
  )
}
