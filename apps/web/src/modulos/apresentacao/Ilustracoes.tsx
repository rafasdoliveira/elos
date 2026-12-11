import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import { Laco } from './Laco'

// Desenhos simplificados das telas do app, com dados fictícios (SPEC-030, CA-2)

export function DoacaoDosDoisLados() {
  return (
    <div
      role="img"
      aria-label="A mesma doação na tela do doador e na tela da instituição, sem o nome de nenhum dos dois"
    >
      <div
        aria-hidden
        className="relative mx-auto grid max-w-sm gap-16 font-sans text-sm leading-normal sm:max-w-xl sm:grid-cols-2"
      >
        <Laco className="text-sol absolute top-[51.6%] left-1/2 h-12 w-28 -translate-x-1/2 -translate-y-1/2 rotate-90 sm:top-[42%] sm:rotate-0" />
        <Celular quem="Quem doa vê" titulo="Minhas ofertas">
          <Cartao>
            <b className="font-semibold">Fralda geriátrica</b>
            <Detalhe>Produtos de higiene · 40 itens</Detalhe>
            <span className="bg-alerta-suave text-alerta justify-self-start rounded-xl px-2 py-0.5 text-[13px] font-medium">
              Aguardando resposta da instituição
            </span>
          </Cartao>
          <Cartao>
            <b className="font-semibold">Arroz 5 kg</b>
            <Detalhe>Alimentos · 12 itens</Detalhe>
            <Detalhe>Destino: Instituição atendida pelo Elos</Detalhe>
          </Cartao>
          <BotaoDesenhado>Nova oferta</BotaoDesenhado>
        </Celular>
        <Celular quem="Quem recebe vê" titulo="Proposta de doação" className="sm:mt-16">
          <Cartao>
            <b className="font-semibold">Fralda geriátrica</b>
            <Detalhe>Produtos de higiene · 40 itens</Detalhe>
            <Detalhe>Muito perto</Detalhe>
          </Cartao>
          <Detalhe>Responda até 18/12/2026, 18:00</Detalhe>
          <BotaoDesenhado>Aceitar</BotaoDesenhado>
          <BotaoDesenhado contorno>Recusar</BotaoDesenhado>
        </Celular>
      </div>
    </div>
  )
}

export function OfertaNova() {
  return (
    <Tela titulo="Nova oferta">
      <Campo rotulo="Produto">Fralda geriátrica</Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Quantidade">40</Campo>
        <Campo rotulo="Validade">30/06/2028</Campo>
      </div>
      <Campo rotulo="Categoria">Produtos de higiene</Campo>
      <BotaoDesenhado>Publicar oferta</BotaoDesenhado>
    </Tela>
  )
}

const COMPONENTES = [
  { nome: 'Prioridade', nota: 100 },
  { nome: 'Urgência', nota: 86 },
  { nome: 'Proximidade', nota: 100 },
  { nome: 'Equidade', nota: 100 },
]

export function PontuacaoDaProposta() {
  return (
    <Tela titulo="Pontuação 97 de 100">
      <Detalhe>Por que esta doação chegou até você</Detalhe>
      {COMPONENTES.map(({ nome, nota }) => (
        <div key={nome} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-3 text-sm">
          <span>{nome}</span>
          <span className="bg-broto h-2.5 overflow-hidden rounded-full">
            <span
              className="bg-primary block h-full rounded-full"
              style={{ width: `${String(nota)}%` }}
            />
          </span>
          <span className="text-right tabular-nums">{nota}</span>
        </div>
      ))}
      <div className="grid grid-cols-2 gap-3">
        <BotaoDesenhado>Aceitar</BotaoDesenhado>
        <BotaoDesenhado contorno>Recusar</BotaoDesenhado>
      </div>
    </Tela>
  )
}

function Celular({
  quem,
  titulo,
  className,
  children,
}: {
  quem: string
  titulo: string
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'border-mata bg-card text-card-foreground relative flex flex-col gap-3 rounded-[2rem] border-8 px-4 py-5',
        className,
      )}
    >
      <p className="font-apresentacao text-primary text-[15px] font-bold">{quem}</p>
      <p className="text-lg leading-tight font-semibold">{titulo}</p>
      {children}
    </div>
  )
}

function Tela({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="bg-card text-card-foreground border-broto shadow-[8px_8px_0_var(--color-broto)] mr-2 grid gap-4 rounded-2xl border p-5 font-sans text-[15px] leading-normal sm:p-8"
    >
      <p className="text-lg font-semibold">{titulo}</p>
      {children}
    </div>
  )
}

function Cartao({ children }: { children: ReactNode }) {
  return <div className="grid gap-1 rounded-xl border p-3">{children}</div>
}

function Detalhe({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground text-[13px]">{children}</span>
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <Detalhe>{rotulo}</Detalhe>
      <div className="rounded-md border px-3 py-2">{children}</div>
    </div>
  )
}

function BotaoDesenhado({ contorno, children }: { contorno?: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'rounded-md px-3 py-2 text-center font-medium',
        contorno ? 'border' : 'bg-primary text-primary-foreground',
      )}
    >
      {children}
    </span>
  )
}
