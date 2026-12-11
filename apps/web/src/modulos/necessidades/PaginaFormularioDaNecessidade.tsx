import {
  CATEGORIAS_POR_FRENTE,
  MENSAGEM_DE_DATA_LIMITE_PASSADA,
  MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL,
  dataLimitePassou,
  mensagemDeQuantidadeAbaixoDoAtendido,
  novaNecessidade,
  type FrenteDeAtuacao,
  type NecessidadeDaInstituicao,
  type NovaNecessidade,
} from '@elos/contratos'
import type { ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type Control, type FieldPath } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { z } from 'zod'

import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { mensagemDoErro } from '@/compartilhado/api'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

import {
  useEditarNecessidade,
  useFrente,
  useNecessidade,
  useRegistrarNecessidade,
} from './consultas'
import { ROTULOS_DAS_PRIORIDADES, UNIDADES } from './formato'
import type { EstadoDaLista } from './PaginaNecessidades'

const LEGENDA_DA_DATA_LIMITE = 'Depois dessa data a necessidade é encerrada.'
const PRIORIDADES = Object.entries(ROTULOS_DAS_PRIORIDADES) as [
  NovaNecessidade['prioridade'],
  string,
][]

// O schema da api, mais o que a tela confere antes do envio: a data-limite com o relógio do aparelho
// (CA-8) e, na edição, o já atendido (CA-16). A api confere de novo
function formularioDaNecessidade(atendido: number, unidade: string) {
  return novaNecessidade
    .extend({
      dataLimite: z.string().refine((dia) => dia === '' || !dataLimitePassou(dia, new Date()), {
        error: MENSAGEM_DE_DATA_LIMITE_PASSADA,
      }),
    })
    .refine((valores) => valores.quantidade >= atendido, {
      path: ['quantidade'],
      error: mensagemDeQuantidadeAbaixoDoAtendido(atendido, unidade),
    })
}

type Esquema = ReturnType<typeof formularioDaNecessidade>
type Entrada = z.input<Esquema>
type Saida = z.output<Esquema>

function paraAApi({ dataLimite, ...valores }: Saida): NovaNecessidade {
  return { ...valores, ...(dataLimite && { dataLimite }) }
}

// Telas 2.2 e 5.11, "Nova necessidade" (SPEC-006, CA-1 a CA-8)
export function PaginaNovaNecessidade() {
  const frente = useFrente()
  const registrar = useRegistrarNecessidade()
  const navegar = useNavigate()

  return (
    <Moldura titulo="Nova necessidade">
      {frente.isPending && <Carregando />}
      {frente.isError && <Recusa>{mensagemDoErro(frente.error)}</Recusa>}
      {frente.isSuccess && (
        <Formulario
          frente={frente.data.frente}
          rotuloDoEnvio="Registrar necessidade"
          enviando={registrar.isPending}
          erro={registrar.isError ? mensagemDoErro(registrar.error) : undefined}
          aoEnviar={(dados) =>
            registrar.mutate(dados, {
              onSuccess: () => {
                const estado: EstadoDaLista = { aviso: 'Necessidade registrada.' }
                void navegar('/instituicao/necessidades', { state: estado })
              },
            })
          }
        />
      )}
    </Moldura>
  )
}

// Edição da necessidade aberta (SPEC-006, CA-15 e CA-16)
export function PaginaEditarNecessidade() {
  const id = useParams().id ?? ''
  const frente = useFrente()
  const necessidade = useNecessidade(id)
  const editar = useEditarNecessidade()
  const navegar = useNavigate()
  const erroAoCarregar = frente.error ?? necessidade.error

  return (
    <Moldura titulo="Editar necessidade">
      {(frente.isPending || necessidade.isPending) && !erroAoCarregar && <Carregando />}
      {erroAoCarregar && <Recusa>{mensagemDoErro(erroAoCarregar)}</Recusa>}
      {/* Chegando pela URL, a que não está aberta não mostra o formulário (CA-18) */}
      {necessidade.isSuccess && necessidade.data.situacao !== 'aberta' && (
        <Recusa>{MENSAGEM_DE_NECESSIDADE_NAO_ALTERAVEL}</Recusa>
      )}
      {frente.isSuccess && necessidade.isSuccess && necessidade.data.situacao === 'aberta' && (
        <Formulario
          frente={frente.data.frente}
          atual={necessidade.data}
          rotuloDoEnvio="Salvar"
          enviando={editar.isPending}
          erro={editar.isError ? mensagemDoErro(editar.error) : undefined}
          aoEnviar={(dados) =>
            editar.mutate(
              { id, dados },
              {
                onSuccess: () => {
                  const estado: EstadoDaLista = { aviso: 'Necessidade atualizada.' }
                  void navegar('/instituicao/necessidades', { state: estado })
                },
              },
            )
          }
        />
      )}
    </Moldura>
  )
}

function Moldura({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Pagina estreita>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">{titulo}</h1>
        <LinkDeTexto to="/instituicao/necessidades" className="text-sm">
          Voltar para as necessidades
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina>{children}</ConteudoDaPagina>
    </Pagina>
  )
}

function Formulario({
  frente,
  atual,
  rotuloDoEnvio,
  enviando,
  erro,
  aoEnviar,
}: {
  frente: FrenteDeAtuacao
  atual?: NecessidadeDaInstituicao
  rotuloDoEnvio: string
  enviando: boolean
  erro?: string
  aoEnviar: (dados: NovaNecessidade) => void
}) {
  const formulario = useForm<Entrada, unknown, Saida>({
    resolver: zodResolver(formularioDaNecessidade(atual?.atendido ?? 0, atual?.unidade ?? '')),
    defaultValues: atual
      ? {
          descricao: atual.descricao,
          categoria: atual.categoria,
          quantidade: atual.quantidade,
          unidade: atual.unidade,
          prioridade: atual.prioridade,
          dataLimite: atual.dataLimite ?? '',
        }
      : { descricao: '', dataLimite: '' },
  })
  const categorias = CATEGORIAS_POR_FRENTE[frente]

  return (
    <Form {...formulario}>
      <form
        className="space-y-4"
        noValidate
        onSubmit={(evento) =>
          void formulario.handleSubmit((valores) => aoEnviar(paraAApi(valores)))(evento)
        }
      >
        <CampoDeTexto control={formulario.control} nome="descricao" rotulo="O que precisamos" />

        <CampoDeEscolha
          control={formulario.control}
          nome="categoria"
          rotulo="Categoria"
          vazio="Escolha a categoria"
        >
          {categorias.map((valor) =>
            // Na saúde, medicamentos aparece fechada até a spec dela (CA-2; ADR-020)
            valor === 'medicamentos' ? (
              <NativeSelectOption key={valor} value={valor} disabled>
                {`${ROTULOS_DAS_CATEGORIAS[valor]} (Em breve)`}
              </NativeSelectOption>
            ) : (
              <NativeSelectOption key={valor} value={valor}>
                {ROTULOS_DAS_CATEGORIAS[valor]}
              </NativeSelectOption>
            ),
          )}
        </CampoDeEscolha>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            control={formulario.control}
            name="quantidade"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Quantidade</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    name={field.name}
                    ref={field.ref}
                    onBlur={field.onBlur}
                    value={
                      typeof field.value === 'number' && !Number.isNaN(field.value)
                        ? field.value
                        : ''
                    }
                    onChange={(evento) =>
                      field.onChange(
                        evento.target.value === '' ? undefined : evento.target.valueAsNumber,
                      )
                    }
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <CampoDeEscolha
            control={formulario.control}
            nome="unidade"
            rotulo="Unidade"
            vazio="Escolha a unidade"
          >
            {UNIDADES.map((unidade) => (
              <NativeSelectOption key={unidade} value={unidade}>
                {unidade}
              </NativeSelectOption>
            ))}
          </CampoDeEscolha>
        </div>

        <CampoDeEscolha
          control={formulario.control}
          nome="prioridade"
          rotulo="Prioridade"
          vazio="Escolha a prioridade"
        >
          {PRIORIDADES.map(([valor, rotulo]) => (
            <NativeSelectOption key={valor} value={valor}>
              {rotulo}
            </NativeSelectOption>
          ))}
        </CampoDeEscolha>

        <FormField
          control={formulario.control}
          name="dataLimite"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Precisamos até</FormLabel>
              <FormControl>
                <Input type="date" {...field} />
              </FormControl>
              <FormDescription>{LEGENDA_DA_DATA_LIMITE}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {erro && <Recusa>{erro}</Recusa>}
        <Button type="submit" className="w-full" disabled={enviando}>
          {rotuloDoEnvio}
        </Button>
      </form>
    </Form>
  )
}

function CampoDeEscolha({
  control,
  nome,
  rotulo,
  vazio,
  children,
}: {
  control: Control<Entrada, unknown, Saida>
  nome: FieldPath<Entrada>
  rotulo: string
  vazio: string
  children: ReactNode
}) {
  return (
    <FormField
      control={control}
      name={nome}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{rotulo}</FormLabel>
          <FormControl>
            <NativeSelect
              className="w-full"
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={typeof field.value === 'string' ? field.value : ''}
              onChange={(evento) => field.onChange(evento.target.value || undefined)}
            >
              <NativeSelectOption value="">{vazio}</NativeSelectOption>
              {children}
            </NativeSelect>
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
