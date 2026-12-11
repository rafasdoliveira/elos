import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'

import { CADASTROS, FOCO, REPOSITORIO, SECOES } from './links'
import { Laco } from './Laco'
import { LARGURA } from './Secao'

export function Rodape() {
  return (
    <footer className="bg-mata text-white">
      {/* A corda da abertura cruza a página, em cima da divisa com o convite */}
      <div aria-hidden className="text-sol relative -top-[70px] -mb-[70px] flex h-[74px] items-end">
        <span className="h-[7px] w-5 shrink-0 bg-current sm:w-24" />
        <Laco className="h-[74px] w-[180px] shrink-0" />
        <span className="h-[7px] flex-1 bg-current" />
      </div>
      <div className={LARGURA}>
        <div className="grid grid-cols-2 gap-x-5 gap-y-9 py-12 text-[17px] sm:grid-cols-3 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
          <div className="col-span-full lg:col-span-1">
            <p className="text-5xl leading-none font-extrabold tracking-tighter">Elos</p>
            <p className="mt-4">Conectamos quem tem a quem precisa.</p>
          </div>
          <Grupo titulo="Participe">
            {Object.values(CADASTROS).map(({ rotulo, caminho }) => (
              <Item key={caminho}>
                <Link to={caminho} className={FOCO}>
                  {rotulo}
                </Link>
              </Item>
            ))}
            <Item>
              <Link to="/entrar" className={FOCO}>
                Entrar
              </Link>
            </Item>
          </Grupo>
          <Grupo titulo="Conheça">
            {SECOES.map(({ id, rotulo }) => (
              <Item key={id}>
                <a href={`#${id}`} className={FOCO}>
                  {rotulo}
                </a>
              </Item>
            ))}
          </Grupo>
          <Grupo titulo="O projeto">
            <Item>
              <Link to="/por-tras-do-elos" className={FOCO}>
                Por trás do Elos
              </Link>
            </Item>
            <Item>
              <a href={REPOSITORIO} target="_blank" rel="noreferrer" className={FOCO}>
                Código no GitHub
              </a>
            </Item>
            <Item>
              <Link to="/termos" className={FOCO}>
                Termos e privacidade
              </Link>
            </Item>
          </Grupo>
        </div>
        <p className="border-t border-white/20 pt-4 pb-6 text-center text-[13px] text-balance">
          Projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor.
        </p>
      </div>
    </footer>
  )
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  const id = useId()
  return (
    <nav aria-labelledby={id}>
      <h3 id={id} className="text-sol mb-2 font-bold">
        {titulo}
      </h3>
      <ul>{children}</ul>
    </nav>
  )
}

function Item({ children }: { children: ReactNode }) {
  return <li>{children}</li>
}
