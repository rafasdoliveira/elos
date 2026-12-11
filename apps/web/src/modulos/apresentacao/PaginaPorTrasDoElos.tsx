import { Link } from 'react-router'

import { cn } from '@/lib/utils'

import { Folha } from './Folha'
import { FOCO, REPOSITORIO } from './links'
import { LARGURA } from './Secao'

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

// Como o projeto é feito, para a banca e para quem quer ver o código (SPEC-030, CA-13). Exportação
// padrão por causa do lazy
export default function PaginaPorTrasDoElos() {
  return (
    <Folha>
      <div className="bg-floresta flex-1 text-white">
        <main className={cn(LARGURA, 'py-8 lg:py-12')}>
          <Link to="/" className={FOCO}>
            Voltar ao início
          </Link>
          <h1 className="mt-8 text-[2.6rem] leading-none font-extrabold tracking-tight sm:text-6xl lg:mt-14 lg:text-7xl">
            Por trás do Elos
          </h1>
          <ul className="mt-10 border-t border-white/25">
            {ENGENHARIA.map(({ titulo, texto }) => (
              <li
                key={titulo}
                className="grid gap-1 border-b border-white/25 py-6 sm:grid-cols-[1fr_1.5fr] sm:gap-8"
              >
                <h2 className="text-2xl leading-tight font-bold">{titulo}</h2>
                <p>{texto}</p>
              </li>
            ))}
          </ul>
          <a
            href={REPOSITORIO}
            target="_blank"
            rel="noreferrer"
            className={cn(FOCO, 'text-sol mt-8 font-bold')}
          >
            Código no GitHub
          </a>
        </main>
      </div>
    </Folha>
  )
}
