export const REPOSITORIO = 'https://github.com/rafasdoliveira/elos'

// Os endereços das seções no menu do topo e no rodapé
export const SECOES = [
  { id: 'doar', rotulo: 'Para quem doa' },
  { id: 'receber', rotulo: 'Para instituições' },
  { id: 'duvidas', rotulo: 'Dúvidas' },
] as const

export const CADASTROS = {
  doador: { rotulo: 'Quero doar', caminho: '/cadastro?tipo=doador' },
  instituicao: { rotulo: 'Sou uma instituição', caminho: '/cadastro?tipo=instituicao' },
} as const

// A altura mínima é a do alvo de toque
export const FOCO =
  'inline-flex min-h-11 items-center rounded-sm outline-offset-4 outline-current focus-visible:outline-2 hover:underline underline-offset-4'
