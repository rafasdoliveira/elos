import type { Perfil } from '@elos/contratos'
import {
  ClipboardList,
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
} from 'lucide-react'

type Item = {
  rotulo: string
  // Para a barra inferior do celular
  rotuloCurto?: string
  destino: string
  icone: LucideIcon
  exato?: boolean
  // Outras rotas em que o item também fica marcado
  tambem?: string | RegExp
}

// Só as telas que já existem; mensagens entram com a spec delas
export const ITENS: Record<Perfil, Item[]> = {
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
      rotuloCurto: 'Entregas',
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
    { rotulo: 'Auditoria', destino: '/admin/auditoria', icone: ClipboardList },
    { rotulo: 'Administradores', destino: '/admin/administradores', icone: ShieldCheck },
    { rotulo: 'Pontuação', destino: '/admin/pontuacao', icone: SlidersHorizontal },
    { rotulo: 'Denúncias', destino: '/admin/denuncias', icone: Flag },
  ],
}

// O painel só fica marcado na própria rota; os outros itens, também nas páginas abaixo deles
export function ativo(caminho: string, item: Item): boolean {
  const { tambem } = item
  if (tambem instanceof RegExp ? tambem.test(caminho) : tambem && caminho.startsWith(tambem)) {
    return true
  }
  if (item.exato) return caminho === item.destino
  return caminho === item.destino || caminho.startsWith(`${item.destino}/`)
}
