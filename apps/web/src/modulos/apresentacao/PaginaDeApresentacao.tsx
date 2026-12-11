import { Minus, Plus } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { BotaoDoCadastro } from './BotaoDoCadastro'
import { Folha } from './Folha'
import { DoacaoDosDoisLados, OfertaNova, PontuacaoDaProposta } from './Ilustracoes'
import { FOCO, SECOES } from './links'
import { NossoImpacto } from './NossoImpacto'
import { Rodape } from './Rodape'
import { LARGURA, Secao, Titulo } from './Secao'

type Passo = { titulo: string; texto: string }

const PARA_DOAR: Passo[] = [
  { titulo: 'Publique o que tem', texto: 'Produto, quantidade, validade e condições.' },
  {
    titulo: 'O Elos procura a instituição',
    texto: 'Você não precisa escolher, ligar nem negociar.',
  },
  {
    titulo: 'Entregue com um código',
    texto: 'A instituição busca no seu endereço ou recebe por entrega.',
  },
]

const PARA_RECEBER: Passo[] = [
  { titulo: 'Diga do que precisa', texto: 'Com a quantidade e a prioridade de cada item.' },
  {
    titulo: 'Receba propostas',
    texto: 'Aceite ou recuse dentro do prazo. Recusar não reduz sua pontuação.',
  },
  { titulo: 'Combine como chega', texto: 'Busque no local ou peça a entrega.' },
]

const DUVIDAS = [
  {
    pergunta: 'Quem pode participar?',
    resposta:
      'Estabelecimentos e instituições sociais sem fins lucrativos, com CNPJ ativo. A equipe do Elos aprova cada cadastro antes do primeiro uso.',
  },
  {
    pergunta: 'Posso escolher para quem doar?',
    resposta:
      'Não. A plataforma conecta por prioridade, urgência, proximidade e equidade, para a doação não depender de quem é mais conhecido.',
  },
  {
    pergunta: 'Quem paga a entrega?',
    resposta:
      'A instituição, que também pode buscar a doação no local. Nesta versão, a entrega é simulada.',
  },
  {
    pergunta: 'E se a instituição recusar?',
    resposta:
      'A doação volta a procurar uma instituição, e quem doou não fica sabendo quem recusou.',
  },
]

// Página inicial de quem ainda não entrou (SPEC-029 e SPEC-030). Exportação padrão por causa do lazy
export default function PaginaDeApresentacao() {
  return (
    <Folha>
      <div className="bg-floresta -mb-px pb-px text-white">
        <Topo />
      </div>
      <main className="flex-1">
        <Abertura />
        <OQueCircula />

        <Secao id="doar">
          {(titulo) => (
            <DoisLados desenho={<OfertaNova />}>
              <Titulo id={titulo}>Doe sem precisar procurar quem recebe</Titulo>
              <p className="mt-4 max-w-[34ch] text-xl">
                Padaria, farmácia, restaurante, mercado ou loja: se tem CNPJ e tem o que doar, o
                Elos procura quem precisa.
              </p>
              <Passos passos={PARA_DOAR} />
              <BotaoDoCadastro tipo="doador" visual="cheio" />
            </DoisLados>
          )}
        </Secao>

        <Secao id="receber" faixa="bg-folha">
          {(titulo) => (
            <DoisLados desenho={<PontuacaoDaProposta />} desenhoAntes>
              <Titulo id={titulo}>Receba pelo que precisa, não por ser conhecida</Titulo>
              <p className="mt-4 max-w-[34ch] text-xl">
                Quem aparece mais costuma receber mais. Aqui, a conta considera a necessidade, e
                cada proposta mostra como foi calculada.
              </p>
              <Passos passos={PARA_RECEBER} />
              <BotaoDoCadastro tipo="instituicao" visual="cheio" />
            </DoisLados>
          )}
        </Secao>

        <Secao faixa="bg-pessego">
          {(titulo) => (
            <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-end lg:gap-16">
              <Titulo
                id={titulo}
                className="text-4xl leading-none font-extrabold text-balance sm:text-5xl lg:text-6xl"
              >
                Ninguém fica devendo favor a ninguém.
              </Titulo>
              <div className="space-y-4 text-xl">
                <p>
                  Doador e instituição não conhecem a identidade um do outro. As mensagens entre
                  eles passam pelo Elos, que bloqueia telefone, e-mail, CNPJ e links.
                </p>
                <p>
                  Na retirada, a instituição vê só o endereço de busca, até a retirada terminar.
                </p>
              </div>
            </div>
          )}
        </Secao>

        <NossoImpacto />

        <Secao id="duvidas" faixa="bg-folha">
          {(titulo) => (
            <div className="grid gap-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
              <Titulo id={titulo}>Antes de se cadastrar</Titulo>
              <div>
                {DUVIDAS.map(({ pergunta, resposta }, indice) => (
                  <details
                    key={pergunta}
                    open={indice === 0}
                    className="group border-foreground/20 border-b"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-4 text-xl font-semibold outline-offset-2 outline-current focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
                      {pergunta}
                      <Plus aria-hidden className="size-6 shrink-0 group-open:hidden" />
                      <Minus aria-hidden className="hidden size-6 shrink-0 group-open:block" />
                    </summary>
                    <p className="max-w-[60ch] pb-5">{resposta}</p>
                  </details>
                ))}
              </div>
            </div>
          )}
        </Secao>

        <Secao faixa="bg-floresta pb-16 text-white lg:pb-8">
          {(titulo) => (
            <div className="flex flex-wrap items-end justify-between gap-6">
              <Titulo id={titulo} className="max-w-[14em]">
                Tem algo para doar, ou precisa de algo?
              </Titulo>
              <Cadastros />
            </div>
          )}
        </Secao>
      </main>
      <Rodape />
    </Folha>
  )
}

function Topo() {
  return (
    <header className={cn(LARGURA, 'flex items-center gap-8 py-5 text-base')}>
      <Link to="/" className={cn(FOCO, 'mr-auto text-3xl font-extrabold tracking-tighter')}>
        Elos
      </Link>
      <nav aria-label="Seções" className="hidden gap-8 md:flex">
        {SECOES.map(({ id, rotulo }) => (
          <a key={id} href={`#${id}`} className={FOCO}>
            {rotulo}
          </a>
        ))}
      </nav>
      <Link to="/entrar" className={FOCO}>
        Entrar
      </Link>
      <Button
        asChild
        className="bg-sol text-mata hidden h-11 rounded-lg px-5 text-base font-bold outline-offset-4 hover:bg-white focus-visible:outline-2 focus-visible:outline-current md:inline-flex"
      >
        <Link to="/cadastro">Cadastrar</Link>
      </Button>
    </header>
  )
}

function Abertura() {
  const titulo = useId()
  return (
    <section aria-labelledby={titulo} className="bg-floresta text-white">
      <div
        className={cn(
          LARGURA,
          'grid items-center gap-10 pt-2 pb-14 lg:grid-cols-2 lg:gap-12 lg:pt-8 lg:pb-20',
        )}
      >
        <div>
          <h1
            id={titulo}
            className="text-[2.6rem] leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl"
          >
            O que sobra aí faz falta em outro lugar.
          </h1>
          <p className="mt-4 max-w-[48ch] lg:mt-5 lg:text-xl lg:leading-relaxed">
            O Elos conecta estabelecimentos que têm o que doar a instituições sociais que precisam,
            com distribuição justa e sem que um saiba quem é o outro.
          </p>
          <div className="mt-5 lg:mt-8">
            <Cadastros />
          </div>
        </div>
        <DoacaoDosDoisLados />
      </div>
    </section>
  )
}

function Cadastros() {
  return (
    <div className="flex flex-wrap gap-3 max-sm:w-full">
      <BotaoDoCadastro tipo="doador" visual="destaque" />
      <BotaoDoCadastro tipo="instituicao" visual="contorno" />
    </div>
  )
}

function OQueCircula() {
  const titulo = useId()
  return (
    <div className="border-b">
      <div className={cn(LARGURA, 'flex flex-wrap gap-x-10 gap-y-2 py-8 text-xl')}>
        <p id={titulo} className="font-bold">
          O que circula no Elos
        </p>
        <ul aria-labelledby={titulo} className="flex flex-wrap gap-x-8 gap-y-1">
          <li>Alimentos</li>
          <li>Produtos de higiene</li>
          <li>Materiais de limpeza</li>
          <li>Outros</li>
        </ul>
      </div>
    </div>
  )
}

function DoisLados({
  desenho,
  desenhoAntes,
  children,
}: {
  desenho: ReactNode
  desenhoAntes?: boolean
  children: ReactNode
}) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
      <div>{children}</div>
      <div className={cn(desenhoAntes && 'lg:order-first')}>{desenho}</div>
    </div>
  )
}

function Passos({ passos }: { passos: Passo[] }) {
  return (
    <ol className="mt-6 mb-8">
      {passos.map(({ titulo, texto }) => (
        <li key={titulo} className="border-foreground/15 border-b py-3.5">
          <h3 className="font-bold">{titulo}</h3>
          <p>{texto}</p>
        </li>
      ))}
    </ol>
  )
}
