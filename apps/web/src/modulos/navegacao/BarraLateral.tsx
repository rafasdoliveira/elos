import type { Perfil } from '@elos/contratos'
import {
  Flag,
  House,
  Inbox,
  List,
  type LucideIcon,
  PackagePlus,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  UserCheck,
  Utensils,
} from 'lucide-react'
import { Link, useLocation } from 'react-router'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { BotaoSair } from '@/modulos/auth'
import { usePropostasPendentes } from '@/modulos/conexoes'

type Item = {
  rotulo: string
  destino: string
  icone: LucideIcon
  exato?: boolean
  // Outras rotas em que o item também fica marcado
  tambem?: string | RegExp
}

const NOME_DO_PERFIL: Record<Perfil, string> = {
  instituicao: 'Instituição',
  empresa: 'Doador',
  admin: 'Administração',
}

// Só as telas que já existem; mensagens entram com a spec delas
const ITENS: Record<Perfil, Item[]> = {
  instituicao: [
    { rotulo: 'Painel', destino: '/instituicao', icone: House, exato: true },
    { rotulo: 'Necessidades', destino: '/instituicao/necessidades', icone: List },
    { rotulo: 'Propostas', destino: '/instituicao/propostas', icone: Inbox },
  ],
  empresa: [
    { rotulo: 'Painel', destino: '/doador', icone: House, exato: true },
    { rotulo: 'Nova oferta', destino: '/doador/ofertas/nova', icone: PackagePlus },
    {
      rotulo: 'Entregas e retiradas',
      destino: '/doador/entregas',
      icone: Truck,
      // Só a entrega e a retirada de uma oferta: "/doador/ofertas/nova" é do "Nova oferta"
      tambem: /^\/doador\/ofertas\/[^/]+\/(entrega|retirada)$/,
    },
  ],
  admin: [
    {
      rotulo: 'Aprovações',
      destino: '/admin',
      icone: UserCheck,
      exato: true,
      tambem: '/admin/cadastros/',
    },
    { rotulo: 'Administradores', destino: '/admin/administradores', icone: ShieldCheck },
    { rotulo: 'Pontuação', destino: '/admin/pontuacao', icone: SlidersHorizontal },
    { rotulo: 'Denúncias', destino: '/admin/denuncias', icone: Flag },
  ],
}

// O painel só fica marcado na própria rota; os outros itens, também nas páginas abaixo deles
function ativo(caminho: string, item: Item): boolean {
  const { tambem } = item
  if (tambem instanceof RegExp ? tambem.test(caminho) : tambem && caminho.startsWith(tambem)) {
    return true
  }
  if (item.exato) return caminho === item.destino
  return caminho === item.destino || caminho.startsWith(`${item.destino}/`)
}

export function BarraLateral({ perfil }: { perfil: Perfil }) {
  const { pathname } = useLocation()
  // No celular, o menu cobre a página: escolher um item o fecha
  const { setOpenMobile } = useSidebar()
  return (
    <Sidebar>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1">
          <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
            <Utensils className="size-[18px]" aria-hidden />
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-medium">Elos</span>
            <span className="text-muted-foreground text-xs">{NOME_DO_PERFIL[perfil]}</span>
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <nav aria-label="Menu">
            <SidebarMenu>
              {ITENS[perfil].map((item) => (
                <SidebarMenuItem key={item.destino}>
                  <SidebarMenuButton
                    asChild
                    isActive={ativo(pathname, item)}
                    className="data-[active=true]:bg-sidebar-accent h-9"
                  >
                    <Link
                      to={item.destino}
                      onClick={() => setOpenMobile(false)}
                      aria-current={ativo(pathname, item) ? 'page' : undefined}
                    >
                      <item.icone aria-hidden />
                      <span>{item.rotulo}</span>
                    </Link>
                  </SidebarMenuButton>
                  {item.destino === '/instituicao/propostas' && <ContadorDePropostas />}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <BotaoSair className="w-full" />
      </SidebarFooter>
    </Sidebar>
  )
}

function ContadorDePropostas() {
  const pendentes = usePropostasPendentes()
  if (pendentes === 0) return null
  return (
    <SidebarMenuBadge
      aria-label={`${pendentes} aguardando resposta`}
      className="bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground rounded-full"
    >
      {pendentes}
    </SidebarMenuBadge>
  )
}
