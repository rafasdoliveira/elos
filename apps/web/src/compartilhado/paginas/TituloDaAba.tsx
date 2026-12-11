import { useEffect } from 'react'
import { matchPath, useLocation } from 'react-router'

// Título da aba por rota. O nome nunca identifica a outra parte (ADR-008)
const TITULOS: [string, string][] = [
  ['/', 'Elos'],
  ['/por-tras-do-elos', 'Por trás do Elos'],
  ['/entrar', 'Entrar'],
  ['/confirmar-email', 'Confirmar e-mail'],
  ['/recuperar-senha', 'Recuperar o acesso'],
  ['/nova-senha', 'Definir nova senha'],
  ['/cadastro', 'Cadastrar organização'],
  ['/cadastro/em-analise', 'Cadastro em análise'],
  ['/convite', 'Convite'],
  ['/termos', 'Termos de uso'],
  ['/situacao', 'Situação da API'],
  ['/instituicao', 'Painel da instituição'],
  ['/instituicao/necessidades', 'Necessidades'],
  ['/instituicao/necessidades/nova', 'Nova necessidade'],
  ['/instituicao/necessidades/:id/editar', 'Editar necessidade'],
  ['/instituicao/propostas', 'Propostas'],
  ['/instituicao/propostas/:id', 'Proposta'],
  ['/doador', 'Painel do doador'],
  ['/doador/ofertas/nova', 'Nova oferta'],
  ['/doador/entregas', 'Entregas e retiradas'],
  ['/doador/ofertas/:id/entrega', 'Entrega'],
  ['/doador/ofertas/:id/retirada', 'Retirada'],
  ['/admin', 'Aprovações de cadastro'],
  ['/admin/cadastros/:id', 'Conferir cadastro'],
  ['/admin/auditoria', 'Auditoria'],
  ['/admin/auditoria/conexoes/:id', 'Auditoria da conexão'],
  ['/admin/administradores', 'Administradores'],
  ['/admin/pontuacao', 'Pontuação'],
  ['/admin/denuncias', 'Denúncias'],
  ['/admin/denuncias/:id', 'Denúncia'],
]

export function tituloDaRota(pathname: string): string {
  const achado = TITULOS.find(([padrao]) => matchPath({ path: padrao, end: true }, pathname))
  if (!achado) return 'Página não encontrada · Elos'
  return achado[1] === 'Elos' ? 'Elos' : `${achado[1]} · Elos`
}

// Sem elemento na tela: só acompanha a rota e troca o título da aba
export function TituloDaAba() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = tituloDaRota(pathname)
  }, [pathname])
  return null
}
