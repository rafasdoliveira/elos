import type { Perfil } from '@elos/contratos'
import { ShieldCheck, Truck, Users, Utensils } from 'lucide-react'
import { Outlet, useLocation } from 'react-router'

import { ehFalhaDeRede } from '@/compartilhado/guardados'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { useSessao } from '@/modulos/auth'
import { ImpactoDoElos } from '@/modulos/impacto'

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
  if (area) return <AreaDoPerfil perfil={area} />
  if (APRESENTACAO.includes(pathname)) return <Outlet />
  return <Entrada mostrarImpacto={pathname === '/entrar'} />
}

// A barra só aparece com a sessão do perfil da área; sem ela, a própria rota (ComPerfil) leva ao
// /entrar ou ao painel certo, e a barra não chama a api de outro perfil. A rota fica sempre no
// mesmo ponto da árvore: trocar o layout em volta dela a montaria de novo no meio do redirecionamento
function AreaDoPerfil({ perfil }: { perfil: Perfil }) {
  const sessao = useSessao()
  const semConexao =
    (sessao.isPending && sessao.fetchStatus === 'paused') ||
    (sessao.isError && ehFalhaDeRede(sessao.error))
  const comBarra = sessao.data?.perfil === perfil || semConexao
  return (
    <SidebarProvider>
      {comBarra && <BarraLateral perfil={perfil} />}
      <SidebarInset>
        {comBarra && (
          <div className="p-2 md:hidden">
            <SidebarTrigger aria-label="Abrir o menu" />
          </div>
        )}
        <div className="flex flex-1 items-start justify-center p-4 md:p-8">
          <Outlet />
        </div>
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

function Entrada({ mostrarImpacto }: { mostrarImpacto: boolean }) {
  return (
    <div className="flex min-h-svh flex-col lg:flex-row">
      <aside className="bg-primary text-primary-foreground flex flex-col justify-center gap-6 px-6 py-8 lg:flex-1 lg:px-20">
        <p className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
          <Utensils className="size-8" aria-hidden />
          Elos
        </p>
        <p className="max-w-xl">
          Doações de estabelecimentos para instituições sociais, com distribuição justa e anonimato
          entre as partes.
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
        {mostrarImpacto && (
          <div className="[&_.text-muted-foreground]:text-primary-foreground/80 max-w-xl border-t border-white/20 pt-6">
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
