import {
  valoresDaPontuacao,
  type CampoDaPontuacao,
  type ConfiguracaoDaPontuacao,
  type ValoresDaPontuacao,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import type { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'

import { useHistoricoDaPontuacao, usePontuacao, useSalvarPontuacao } from './consultas'

const ROTULOS_NO_HISTORICO: Record<CampoDaPontuacao, string> = {
  prioridade: 'Peso da prioridade',
  urgencia: 'Peso da urgência',
  proximidade: 'Peso da proximidade',
  equidade: 'Peso da equidade',
  prazoPereciveisHoras: 'Prazo para perecíveis (horas)',
  prazoDemaisHoras: 'Prazo para as demais (horas)',
  digitosDoCep: 'Dígitos do CEP iguais',
}

// A regra de cada nota está na SPEC-010 e em conexoes/pontuacao.ts da api
const AJUDA = {
  prioridade:
    'Quanto pesa a prioridade que a instituição deu à necessidade. Nota: alta 100, média 60, baixa 20.',
  urgencia:
    'Quanto pesa a validade da oferta. Nota 100 se vence hoje, caindo até 0 com 7 dias ou mais: o que vence antes chega antes.',
  proximidade:
    'Quanto pesa a distância pelo CEP. Nota pelos dígitos iguais no começo do CEP do doador e da instituição: 5 iguais dão 100, 4 dão 75, 3 dão 50, 2 dão 25.',
  equidade:
    'Quanto pesa a distribuição justa. A nota sobe para quem está há mais tempo sem receber (30 dias ou mais dá o máximo) e para quem recebeu menos doações nos últimos 30 dias.',
  prazoPereciveisHoras:
    'Horas que a instituição tem para aceitar a proposta de uma oferta que vence em até 2 dias. Vencido o prazo, a oferta vai para a próxima necessidade.',
  prazoDemaisHoras:
    'Horas que a instituição tem para aceitar a proposta das demais ofertas. Vencido o prazo, a oferta vai para a próxima necessidade.',
  digitosDoCep:
    'Mínimo de dígitos iguais no começo do CEP para a necessidade concorrer. Com 2, vale a mesma região ampla; com 5, só o mesmo bairro.',
} as const

type Formulario = z.input<typeof valoresDaPontuacao>

// Os campos mostram texto; o schema converte em número ao salvar
function noFormulario({ versao: _versao, ...valores }: ConfiguracaoDaPontuacao): Formulario {
  const texto = (numero: number) => String(numero)
  return {
    pesos: {
      prioridade: texto(valores.pesos.prioridade),
      urgencia: texto(valores.pesos.urgencia),
      proximidade: texto(valores.pesos.proximidade),
      equidade: texto(valores.pesos.equidade),
    },
    prazoPereciveisHoras: texto(valores.prazoPereciveisHoras),
    prazoDemaisHoras: texto(valores.prazoDemaisHoras),
    digitosDoCep: texto(valores.digitosDoCep),
  }
}

// "Pontuação e prazos" (SPEC-021, tela 4.2)
export function PaginaPontuacao() {
  const atual = usePontuacao()
  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Pontuação e prazos</h1>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-8">
        {atual.isPending && <Carregando />}
        {atual.isError && <Recusa>{mensagemDoErro(atual.error)}</Recusa>}
        {atual.isSuccess && <FormularioDaPontuacao configuracao={atual.data} />}
        <Historico />
      </ConteudoDaPagina>
    </Pagina>
  )
}

function FormularioDaPontuacao({ configuracao }: { configuracao: ConfiguracaoDaPontuacao }) {
  const salvar = useSalvarPontuacao()
  const [salvo, setSalvo] = useState(false)
  const formulario = useForm<Formulario, unknown, ValoresDaPontuacao>({
    resolver: zodResolver(valoresDaPontuacao),
    defaultValues: noFormulario(configuracao),
  })
  const { reset } = formulario

  // Chegou outra versão (a salva agora ou a de outro admin, CA-7): os campos passam a mostrá-la
  useEffect(() => {
    reset(noFormulario(configuracao))
  }, [configuracao, reset])

  const pesos = useWatch({ control: formulario.control, name: 'pesos' })
  const soma = Object.values(pesos).reduce<number>((total, peso) => total + (Number(peso) || 0), 0)
  const erroDaSoma = formulario.formState.errors.pesos?.message

  return (
    <Form {...formulario}>
      <form
        className="space-y-6"
        noValidate
        onSubmit={(evento) =>
          void formulario.handleSubmit((valores) => {
            setSalvo(false)
            salvar.mutate(
              { ...valores, versao: configuracao.versao },
              { onSuccess: () => setSalvo(true) },
            )
          })(evento)
        }
      >
        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Pesos</legend>
          <p className="text-muted-foreground text-sm">
            Cada necessidade recebe quatro notas, de 0 a 100. A pontuação é a média delas, com estes
            pesos, que somam 100. A necessidade de maior pontuação recebe a proposta.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <CampoDeTexto
              control={formulario.control}
              nome="pesos.prioridade"
              ajuda={AJUDA.prioridade}
              rotulo="Prioridade"
            />
            <CampoDeTexto
              control={formulario.control}
              nome="pesos.urgencia"
              rotulo="Urgência"
              ajuda={AJUDA.urgencia}
            />
            <CampoDeTexto
              control={formulario.control}
              nome="pesos.proximidade"
              ajuda={AJUDA.proximidade}
              rotulo="Proximidade"
            />
            <CampoDeTexto
              control={formulario.control}
              nome="pesos.equidade"
              rotulo="Equidade"
              ajuda={AJUDA.equidade}
            />
          </div>
          <p className="text-sm font-medium">Soma: {soma}</p>
          {erroDaSoma && <p className="text-destructive text-sm">{erroDaSoma}</p>}
        </fieldset>
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-4 text-lg font-semibold">Prazos e distância</legend>
          <CampoDeTexto
            control={formulario.control}
            nome="prazoPereciveisHoras"
            ajuda={AJUDA.prazoPereciveisHoras}
            rotulo="Prazo para perecíveis (horas)"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="prazoDemaisHoras"
            ajuda={AJUDA.prazoDemaisHoras}
            rotulo="Prazo para as demais (horas)"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="digitosDoCep"
            ajuda={AJUDA.digitosDoCep}
            rotulo="Dígitos do CEP iguais"
            descricao="Quanto mais dígitos, mais perto o doador e a instituição precisam estar."
          />
        </fieldset>
        {salvo && <Aviso tom="sucesso">Configuração salva.</Aviso>}
        {salvar.isError && <Recusa>{mensagemDoErro(salvar.error)}</Recusa>}
        <Button type="submit" disabled={salvar.isPending}>
          Salvar
        </Button>
      </form>
    </Form>
  )
}

function Historico() {
  const historico = useHistoricoDaPontuacao()
  return (
    <section aria-labelledby="historico-da-pontuacao" className="space-y-3">
      <h2 id="historico-da-pontuacao" className="text-lg font-semibold">
        Histórico de mudanças
      </h2>
      {historico.isPending && <Carregando />}
      {historico.isError && (
        <Recusa aoTentar={() => void historico.refetch()}>{mensagemDoErro(historico.error)}</Recusa>
      )}
      {historico.isSuccess && historico.data.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Nenhuma mudança ainda. Valem os valores iniciais.
        </p>
      )}
      {historico.isSuccess && historico.data.length > 0 && (
        <ul className="divide-y">
          {historico.data.map((mudanca) => (
            <li key={mudanca.id} className="space-y-1 py-3 text-sm">
              <div className="flex flex-wrap gap-x-3">
                <span className="font-medium">{dataEHoraEmFortaleza(mudanca.em)}</span>
                <span className="text-muted-foreground break-all">{mudanca.email}</span>
              </div>
              <ul>
                {mudanca.campos.map(({ campo, de, para }) => (
                  <li key={campo}>{`${ROTULOS_NO_HISTORICO[campo]}: ${de} → ${para}`}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
