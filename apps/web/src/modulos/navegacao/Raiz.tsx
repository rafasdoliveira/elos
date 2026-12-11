import type { Perfil } from '@elos/contratos'
import { ShieldCheck, Truck, Users, Utensils } from 'lucide-react'
import { Outlet, useLocation } from 'react-router'

import { ehFalhaDeRede } from '@/compartilhado/guardados'
import { TituloDaAba } from '@/compartilhado/paginas/TituloDaAba'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { BotaoSair, useSessao } from '@/modulos/auth'
import { ImpactoDoElos } from '@/modulos/impacto'

import { BarraInferior } from './BarraInferior'
import { BarraLateral } from './BarraLateral'

const AREAS: [string, Perfil][] = [
  ['/instituicao', 'instituicao'],
  ['/doador', 'empresa'],
  ['/admin', 'admin'],
]

const APRESENTACAO = ['/', '/por-tras-do-elos']

function areaDoCaminho(caminho: string): Perfil | undefined {
  return AREAS.find(([prefixo]) => caminho === prefixo || caminho.startsWith(`${prefixo}/`))?.[1]
}

// Raiz das rotas: as áreas de cada perfil ganham a barra lateral; as páginas de apresentação, a largura
// inteira (SPEC-029 e SPEC-030); as demais, a entrada em duas colunas do protótipo (1.1 · Entrar)
export function Raiz() {
  const { pathname } = useLocation()
  const area = areaDoCaminho(pathname)
  return (
    <>
      <TituloDaAba />
      {area ? (
        <AreaDoPerfil perfil={area} />
      ) : APRESENTACAO.includes(pathname) ? (
        <Outlet />
      ) : (
        <Entrada mostrarImpacto={pathname === '/entrar'} />
      )}
    </>
  )
}

// A barra só aparece com a sessão do perfil da área; sem ela, a própria rota (ComPerfil) leva ao
// /entrar ou ao painel certo, e a barra não chama a api de outro perfil. A rota fica sempre no
// mesmo ponto da árvore: trocar o layout em volta dela a montaria de novo no meio do redirecionamento
function AreaDoPerfil({ perfil }: { perfil: Perfil }) {
  const sessao = useSessao()
  // O admin tem itens demais para a barra inferior: no celular, usa o menu
  const barraInferior = useIsMobile() && perfil !== 'admin'
  const semConexao =
    (sessao.isPending && sessao.fetchStatus === 'paused') ||
    (sessao.isError && ehFalhaDeRede(sessao.error))
  const comBarra = sessao.data?.perfil === perfil || semConexao
  return (
    <SidebarProvider>
      {comBarra && <BarraLateral perfil={perfil} />}
      <SidebarInset>
        {comBarra && (
          <div className="flex min-h-15 items-center gap-2 px-4 py-2 md:hidden">
            {!barraInferior && (
              <SidebarTrigger aria-label="Abrir o menu" className="-ml-3 size-11" />
            )}
            <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
              <Utensils className="size-4.5" aria-hidden />
            </span>
            <span className="font-semibold">Elos</span>
            {barraInferior && <BotaoSair className="ml-auto" />}
          </div>
        )}
        <div
          className={cn(
            'flex flex-1 items-start justify-center p-4 md:p-8',
            comBarra && barraInferior && 'pb-28',
          )}
        >
          <Outlet />
        </div>
        {comBarra && barraInferior && <BarraInferior perfil={perfil} />}
      </SidebarInset>
    </SidebarProvider>
  )
}

const PILARES = [
  {
    icone: ShieldCheck,
    titulo: 'Anonimato',
    texto: 'Doador e instituição não conhecem a identidade um do outro.',
  },
  {
    icone: Users,
    titulo: 'Distribuição justa',
    texto: 'A plataforma conecta por prioridade, urgência, proximidade e equidade.',
  },
  {
    icone: Truck,
    titulo: 'Entrega ou retirada',
    texto: 'A doação chega por entrega ou por retirada combinada.',
  },
]

// No celular, o impacto fica depois do formulário (SPEC-014, CA-13): o aside se desfaz na coluna
function Entrada({ mostrarImpacto }: { mostrarImpacto: boolean }) {
  return (
    <div className="flex min-h-svh flex-col lg:flex-row">
      <aside className="bg-primary text-primary-foreground contents lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:gap-6 lg:px-20 lg:py-8">
        <div className="bg-primary space-y-6 px-6 py-8 lg:p-0">
          <p className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
            <Utensils className="size-8" aria-hidden />
            Elos
          </p>
          <p className="max-w-xl">
            Doações de estabelecimentos para instituições sociais, com distribuição justa e
            anonimato entre as partes.
          </p>
          <ul className="hidden max-w-xl space-y-4 text-sm lg:block">
            {PILARES.map(({ icone: Icone, titulo, texto }) => (
              <li key={titulo} className="flex gap-3">
                <Icone className="mt-0.5 size-5 shrink-0" aria-hidden />
                <span>
                  <span className="block font-medium">{titulo}</span>
                  {texto}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {mostrarImpacto && (
          <div className="[&_.text-muted-foreground]:text-primary-foreground/80 bg-primary order-last px-6 py-8 lg:order-none lg:max-w-xl lg:border-t lg:border-white/20 lg:p-0 lg:pt-6">
            <ImpactoDoElos />
          </div>
        )}
      </aside>
      <main className="flex flex-1 items-center justify-center p-6">
        <Outlet />
      </main>
    </div>
  )
}
