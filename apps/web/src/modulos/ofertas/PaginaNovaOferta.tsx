import {
  MENSAGEM_DE_VALIDADE_CURTA,
  camposDaNovaOferta,
  exigirTelefoneParaEntrega,
  itemDaOferta,
  modoDaEntrega,
  validadeAntesDeAmanha,
  type CategoriaDaOferta,
  type ItemDaOferta,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useFieldArray, useForm, useWatch, type Control, type FieldPath } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { ROTULOS_DAS_CATEGORIAS } from '@/compartilhado/categorias'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { Aviso, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Textarea } from '@/components/ui/textarea'

import { usePublicarOferta } from './consultas'
import { ROTULOS_DOS_MODOS } from './formato'
import type { EstadoDoPainel } from './PainelDoDoador'

const CATEGORIAS: Exclude<CategoriaDaOferta, 'medicamentos'>[] = [
  'alimentos',
  'higiene',
  'limpeza',
  'outros',
]
const MEDICAMENTOS_EM_BREVE = 'Em breve: medicamentos dependem de regra sanitária própria.'
const LEGENDA_DAS_CONDICOES =
  'Não escreva o nome do estabelecimento, telefone, e-mail ou endereço: a instituição não sabe quem doou.'
const MAXIMO_DE_ITENS = 20

// O schema da api, mais a validade conferida com o relógio do aparelho (CA-10); a api confere de novo.
// A regra fica no próprio campo para a mensagem sair junto com a dos outros campos
const formularioDaOferta = camposDaNovaOferta
  .extend({
    validade: camposDaNovaOferta.shape.validade.refine(
      (validade) => !validadeAntesDeAmanha(validade, new Date()),
      {
        error: MENSAGEM_DE_VALIDADE_CURTA,
      },
    ),
  })
  .superRefine(exigirTelefoneParaEntrega)

type Entrada = z.input<typeof formularioDaOferta>
type Saida = z.output<typeof formularioDaOferta>

// Campos numéricos começam vazios: undefined vira "Campo obrigatório." no schema
const ITEM_VAZIO = { fragil: false, refrigerado: false } as unknown as ItemDaOferta

// Telas 3.2 e 5.7, "Nova oferta" (SPEC-007)
export function PaginaNovaOferta() {
  const publicar = usePublicarOferta()
  const navegar = useNavigate()
  const formulario = useForm<Entrada, unknown, Saida>({
    resolver: zodResolver(formularioDaOferta),
    defaultValues: {
      produto: '',
      validade: '',
      condicoes: '',
      telefoneParaColeta: '',
      itens: [ITEM_VAZIO],
    },
  })
  const itens = useFieldArray({ control: formulario.control, name: 'itens' })

  function enviar(oferta: Saida) {
    publicar.mutate(oferta, {
      onSuccess: () => {
        const estado: EstadoDoPainel = { aviso: 'Oferta publicada.' }
        void navegar('/doador', { state: estado })
      },
    })
  }

  return (
    <Pagina estreita>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Nova oferta</h1>
      </CabecalhoDaPagina>
      <ConteudoDaPagina>
        <Form {...formulario}>
          <form
            className="space-y-4"
            noValidate
            onSubmit={(evento) => void formulario.handleSubmit(enviar)(evento)}
          >
            <CampoDeTexto control={formulario.control} nome="produto" rotulo="Produto" />

            <FormField
              control={formulario.control}
              name="categoria"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Categoria</FormLabel>
                  <FormControl>
                    <NativeSelect
                      className="w-full"
                      name={field.name}
                      ref={field.ref}
                      onBlur={field.onBlur}
                      value={field.value ?? ''}
                      onChange={(evento) => field.onChange(evento.target.value || undefined)}
                    >
                      <NativeSelectOption value="">Escolha a categoria</NativeSelectOption>
                      {CATEGORIAS.map((valor) => (
                        <NativeSelectOption key={valor} value={valor}>
                          {ROTULOS_DAS_CATEGORIAS[valor]}
                        </NativeSelectOption>
                      ))}
                      <NativeSelectOption value="medicamentos" disabled>
                        {ROTULOS_DAS_CATEGORIAS.medicamentos}
                      </NativeSelectOption>
                    </NativeSelect>
                  </FormControl>
                  <FormDescription>{MEDICAMENTOS_EM_BREVE}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={formulario.control}
              name="validade"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Validade</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {itens.fields.map((campo, indice) => (
              <fieldset key={campo.id} className="space-y-3 rounded-md border p-3">
                <legend className="px-1 text-sm font-medium">Item {indice + 1}</legend>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <CampoDeNumero
                    control={formulario.control}
                    nome={`itens.${indice}.quantidade`}
                    rotulo="Quantidade"
                    passo="1"
                  />
                  <CampoDeNumero
                    control={formulario.control}
                    nome={`itens.${indice}.pesoDaUnidade`}
                    rotulo="Peso da unidade (kg)"
                  />
                  <CampoDeNumero
                    control={formulario.control}
                    nome={`itens.${indice}.comprimento`}
                    rotulo="Comprimento (cm)"
                  />
                  <CampoDeNumero
                    control={formulario.control}
                    nome={`itens.${indice}.largura`}
                    rotulo="Largura (cm)"
                  />
                  <CampoDeNumero
                    control={formulario.control}
                    nome={`itens.${indice}.altura`}
                    rotulo="Altura (cm)"
                  />
                </div>
                <div className="flex flex-wrap gap-4">
                  <CaixaDoItem
                    control={formulario.control}
                    nome={`itens.${indice}.fragil`}
                    rotulo="Frágil"
                  />
                  <CaixaDoItem
                    control={formulario.control}
                    nome={`itens.${indice}.refrigerado`}
                    rotulo="Refrigerado"
                  />
                </div>
                {itens.fields.length > 1 && (
                  <Button type="button" variant="outline" onClick={() => itens.remove(indice)}>
                    Remover item
                  </Button>
                )}
              </fieldset>
            ))}

            <Button
              type="button"
              variant="secondary"
              disabled={itens.fields.length >= MAXIMO_DE_ITENS}
              onClick={() => itens.append(ITEM_VAZIO)}
            >
              Adicionar item
            </Button>

            <PreviaDoVeiculo control={formulario.control} />
            <CampoDoTelefone control={formulario.control} />

            <FormField
              control={formulario.control}
              name="condicoes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Condições</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormDescription>{LEGENDA_DAS_CONDICOES}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {publicar.isError && <Recusa>{mensagemDoErro(publicar.error)}</Recusa>}
            <Button type="submit" className="w-full" disabled={publicar.isPending}>
              Publicar oferta
            </Button>
          </form>
        </Form>
      </ConteudoDaPagina>
    </Pagina>
  )
}

// A mesma regra que a api usa ao gravar (ADR-018); com algum item incompleto, só o refrigerado já
// decide o modo
function PreviaDoVeiculo({ control }: { control: Control<Entrada, unknown, Saida> }) {
  const itens = useWatch({ control, name: 'itens' })
  if (itens.some((item) => item.refrigerado)) {
    return <Aviso>Só retirada: itens refrigerados não vão por entrega.</Aviso>
  }
  const completos = itens.map((item) => itemDaOferta.safeParse(item))
  if (!completos.every((item) => item.success)) return null
  const modo = modoDaEntrega(completos.map((item) => item.data))
  if (modo === 'moto') return <Aviso>{ROTULOS_DOS_MODOS.moto}</Aviso>
  if (modo === 'carro') return <Aviso>{ROTULOS_DOS_MODOS.carro}</Aviso>
  return <Aviso>Só retirada: a oferta passa do limite de entrega.</Aviso>
}

// Só quando a oferta pode ir por entrega: o entregador liga na coleta (SPEC-019, CA-12)
function CampoDoTelefone({ control }: { control: Control<Entrada, unknown, Saida> }) {
  const itens = useWatch({ control, name: 'itens' })
  if (itens.some((item) => item.refrigerado)) return null
  const completos = itens.map((item) => itemDaOferta.safeParse(item))
  if (completos.every((item) => item.success)) {
    if (modoDaEntrega(completos.map((item) => item.data)) === 'retirada') return null
  }
  return (
    <FormField
      control={control}
      name="telefoneParaColeta"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Telefone para a coleta</FormLabel>
          <FormControl>
            <Input type="tel" autoComplete="tel" {...field} value={field.value ?? ''} />
          </FormControl>
          <FormDescription>Só o entregador recebe este número.</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function CampoDeNumero({
  control,
  nome,
  rotulo,
  passo = 'any',
}: {
  control: Control<Entrada, unknown, Saida>
  nome: FieldPath<Entrada>
  rotulo: string
  passo?: string
}) {
  return (
    <FormField
      control={control}
      name={nome}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{rotulo}</FormLabel>
          <FormControl>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step={passo}
              name={field.name}
              ref={field.ref}
              onBlur={field.onBlur}
              value={
                typeof field.value === 'number' && !Number.isNaN(field.value) ? field.value : ''
              }
              onChange={(evento) =>
                field.onChange(evento.target.value === '' ? undefined : evento.target.valueAsNumber)
              }
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function CaixaDoItem({
  control,
  nome,
  rotulo,
}: {
  control: Control<Entrada, unknown, Saida>
  nome: FieldPath<Entrada>
  rotulo: string
}) {
  return (
    <FormField
      control={control}
      name={nome}
      render={({ field }) => (
        <FormItem className="flex flex-row items-center gap-2">
          <FormControl>
            <Checkbox
              checked={field.value === true}
              onCheckedChange={(marcada) => field.onChange(marcada === true)}
            />
          </FormControl>
          <FormLabel>{rotulo}</FormLabel>
        </FormItem>
      )}
    />
  )
}
