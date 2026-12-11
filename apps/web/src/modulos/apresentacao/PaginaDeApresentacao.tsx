import { Utensils } from 'lucide-react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

import { NossoImpacto } from './NossoImpacto'
import { RetratoDaConexao } from './RetratoDaConexao'
import { Secao } from './Secao'

const REPOSITORIO = 'https://github.com/rafasdoliveira/elos'

const PASSOS = [
  {
    titulo: 'A instituição diz do que precisa',
    texto: 'Ela cadastra as necessidades, com a quantidade e a prioridade.',
  },
  {
    titulo: 'O doador informa o que tem',
    texto: 'Ele publica a oferta, com a quantidade, a validade e o estado do produto.',
  },
  {
    titulo: 'O Elos conecta',
    texto: 'A plataforma propõe a doação à instituição, que aceita ou recusa dentro do prazo.',
  },
  {
    titulo: 'A doação chega',
    texto: 'Por entrega ou por retirada combinada. Nesta versão, a entrega é simulada.',
  },
]

const DIFERENCIAIS = [
  {
    titulo: 'Anonimato',
    texto: 'Doador e instituição não conhecem a identidade um do outro.',
  },
  {
    titulo: 'Distribuição justa',
    texto: 'A plataforma conecta por prioridade, urgência, proximidade e equidade.',
  },
]

const ENGENHARIA = [
  {
    titulo: 'Serviços independentes',
    texto: 'Cada serviço tem o próprio banco e conversa com os outros só por HTTP.',
  },
  {
    titulo: 'Entrega contínua',
    texto: 'Toda mudança passa por testes antes de ser publicada.',
  },
  {
    titulo: 'Infraestrutura como código',
    texto: 'O servidor e os ambientes são descritos em Ansible e Terraform.',
  },
  {
    titulo: 'Segurança no caminho',
    texto: 'O Trivy procura vulnerabilidades no código e nas imagens.',
  },
  {
    titulo: 'Observabilidade',
    texto: 'Logs e métricas mostram o que acontece em cada requisição.',
  },
]

// Página inicial de quem ainda não entrou (SPEC-029). Exportação padrão por causa do lazy
export default function PaginaDeApresentacao() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
        <Link to="/" className="text-primary flex items-center gap-2 text-xl font-semibold">
          <Utensils className="size-6" aria-hidden />
          Elos
        </Link>
        <Button asChild variant="ghost" className="-mr-4">
          <Link to="/entrar">Entrar</Link>
        </Button>
      </header>

      <main className="flex-1">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-6 pb-16 lg:grid-cols-[1.15fr_1fr] lg:pt-16 lg:pb-28">
          <div className="space-y-6">
            <h1 className="max-w-[12ch] text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
              Conectamos quem tem a quem precisa.
            </h1>
            <p className="text-muted-foreground max-w-[46ch] text-lg leading-relaxed">
              Doações de estabelecimentos para instituições sociais, com distribuição justa e
              anonimato entre as partes.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link to="/cadastro?tipo=doador">Quero doar</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/cadastro?tipo=instituicao">Sou uma instituição</Link>
              </Button>
            </div>
          </div>
          <RetratoDaConexao />
        </div>

        <Secao titulo="O problema" faixa="bg-sidebar-accent">
          <p className="max-w-[60ch] text-lg leading-relaxed">
            <strong className="text-sidebar-accent-foreground block pb-2 text-xl font-semibold">
              Sobra de um lado, falta do outro.
            </strong>{' '}
            Comércios descartam produtos bons enquanto instituições precisam deles, e as doações
            costumam ir para as organizações mais conhecidas.
          </p>
        </Secao>

        <Secao titulo="Como funciona">
          <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {PASSOS.map(({ titulo, texto }, indice) => (
              <li key={titulo} className="border-primary space-y-2 border-t-2 pt-4">
                <span className="text-primary block text-2xl font-semibold tabular-nums">
                  {indice + 1}
                </span>
                <h3 className="text-lg leading-snug font-semibold">{titulo}</h3>
                <p className="text-muted-foreground leading-relaxed">{texto}</p>
              </li>
            ))}
          </ol>
        </Secao>

        <Secao titulo="O que nos diferencia" faixa="border-t">
          <div className="grid gap-10 sm:grid-cols-2">
            {DIFERENCIAIS.map(({ titulo, texto }) => (
              <div key={titulo} className="space-y-3">
                <h3 className="text-xl font-semibold">{titulo}</h3>
                <p className="text-muted-foreground max-w-[42ch] text-lg leading-relaxed">
                  {texto}
                </p>
              </div>
            ))}
          </div>
        </Secao>

        <NossoImpacto />

        <Secao titulo="Por trás do Elos" faixa="bg-green-950 text-white">
          <ul className="divide-y divide-white/15 border-y border-white/15">
            {ENGENHARIA.map(({ titulo, texto }) => (
              <li key={titulo} className="grid gap-1 py-5 sm:grid-cols-[1fr_1.5fr] sm:gap-8">
                <h3 className="text-lg font-semibold">{titulo}</h3>
                <p className="leading-relaxed text-green-100">{texto}</p>
              </li>
            ))}
          </ul>
        </Secao>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground max-w-[60ch]">
          Projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor.
        </p>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Link to="/termos" className="underline underline-offset-4">
            Termos de uso e privacidade
          </Link>
          <a
            href={REPOSITORIO}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Código no GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}
