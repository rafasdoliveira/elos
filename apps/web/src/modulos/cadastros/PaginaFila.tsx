import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { BotaoSair } from '@/modulos/auth'
import { ROTULOS_DAS_FRENTES } from '@/modulos/instituicoes'
import { ImpactoDoElos } from '@/modulos/impacto'

import { useFila } from './consultas'
import { cnpjComMascara } from './formato'

// O resultado da última decisão chega no state da navegação, vindo da conferência
export type EstadoDaFila = { aviso?: string; recusa?: string } | null

// Tela 4.1, "Aprovações de cadastro" (SPEC-003, CA-1 a CA-4), com doadores e instituições
// (SPEC-005, CA-1 e CA-2)
export function PaginaFila() {
  const fila = useFila()
  const navegar = useNavigate()
  const location = useLocation()
  // Lido uma vez e tirado do histórico: senão volta ao recarregar a página ou voltar e avançar
  const [estado] = useState(() => location.state as EstadoDaFila)
  useEffect(() => {
    if (location.state) void navegar('.', { replace: true, state: null })
  }, [location.state, navegar])

  return (
    <Card className="w-full max-w-3xl">
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <h1 className="text-2xl leading-none font-semibold">Aprovações de cadastro</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link to="/admin/administradores">Administradores</Link>
          </Button>
          <BotaoSair />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {estado?.aviso && <Aviso>{estado.aviso}</Aviso>}
        {estado?.recusa && <Recusa>{estado.recusa}</Recusa>}
        {fila.isPending && <Carregando />}
        {fila.isError && <Recusa>{mensagemDoErro(fila.error)}</Recusa>}
        {fila.isSuccess && fila.data.length === 0 && (
          <p className="text-muted-foreground text-sm">Nenhum cadastro aguardando análise.</p>
        )}
        {fila.isSuccess && fila.data.length > 0 && (
          <ul className="divide-y">
            {fila.data.map((cadastro) => (
              <li key={cadastro.id}>
                <Link
                  to={`/admin/cadastros/${cadastro.id}`}
                  className="hover:bg-muted flex flex-wrap items-center justify-between gap-2 rounded-md p-3"
                >
                  <span className="font-medium">{cadastro.razaoSocial}</span>
                  <span className="text-sm">
                    {cadastro.tipo === 'instituicao' ? 'Instituição' : 'Doador'}
                  </span>
                  {cadastro.frente && (
                    <span className="text-sm">{ROTULOS_DAS_FRENTES[cadastro.frente]}</span>
                  )}
                  <span className="text-muted-foreground text-sm">
                    {cnpjComMascara(cadastro.cnpj)}
                  </span>
                  <span className="text-muted-foreground text-sm">
                    {dataEHoraEmFortaleza(cadastro.enviadoEm)}
                  </span>
                  <span className="text-sm">
                    {cadastro.consulta === 'feita' ? 'CNPJ ativo' : 'Consulta do CNPJ pendente'}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ImpactoDoElos />
      </CardContent>
    </Card>
  )
}
