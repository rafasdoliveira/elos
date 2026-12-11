import {
  MENSAGEM_DE_NATUREZA_RECUSADA,
  cadastroDeDoador,
  cnpj,
  LIMITES_DO_CADASTRO,
  frenteDeAtuacao,
  type CadastroDeDoador,
  type CadastroDeInstituicao,
  type FrenteDeAtuacao,
  type RespostaDaConsultaDoCnpj,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { Search } from 'lucide-react'
import { useId, useState } from 'react'
import { useForm, useWatch, type Control } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { Alerta, Moldura, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ROTULOS_DAS_FRENTES, useCadastrarInstituicao } from '@/modulos/instituicoes'

import type { TipoDeCadastro } from './api'
import { useCadastrarDoador, useConsultarCnpj } from './consultas'
import type { EstadoDoCadastro } from './PaginaCadastroEmAnalise'

const LEGENDAS_DO_ENDERECO: Record<TipoDeCadastro, string> = {
  doador:
    'Usado para calcular a distância. Só a instituição que combinar uma retirada vê este endereço, até a retirada terminar.',
  instituicao: 'Usado só para calcular a distância e para a entrega; nunca aparece para doadores.',
}
const FRENTES = Object.entries(ROTULOS_DAS_FRENTES) as [FrenteDeAtuacao, string][]
const ROTULO_DO_ACEITE = 'Li e aceito os termos de uso e a política de privacidade (LGPD)'
const OBRIGATORIO = 'Campo obrigatório.'

function preenchido(valor: unknown): boolean {
  return typeof valor === 'string' && valor.trim() !== ''
}

// O schema da api, mais o que só a tela sabe: razão social e endereço são digitados só quando a
// consulta do CNPJ não respondeu (CA-6), e a frente e o responsável técnico valem só para a
// instituição (SPEC-004). O when faz cada regra valer junto com as dos outros campos
const formularioDoCadastro = cadastroDeDoador
  .extend({
    aceiteDosTermos: z.boolean(),
    razaoSocial: z.string(),
    endereco: z.string(),
    consultaIndisponivel: z.boolean(),
    tipo: z.enum(['doador', 'instituicao']),
    frente: z.string(),
    responsavelTecnico: z.string(),
    registroNoConselho: z.string(),
  })
  .refine((v) => v.tipo !== 'instituicao' || frenteDeAtuacao.safeParse(v.frente).success, {
    path: ['frente'],
    error: OBRIGATORIO,
    when: () => true,
  })
  .refine(
    (v) => v.tipo !== 'instituicao' || v.frente !== 'saude' || preenchido(v.responsavelTecnico),
    {
      path: ['responsavelTecnico'],
      error: OBRIGATORIO,
      when: () => true,
    },
  )
  .refine(
    (v) => v.tipo !== 'instituicao' || v.frente !== 'saude' || preenchido(v.registroNoConselho),
    {
      path: ['registroNoConselho'],
      error: OBRIGATORIO,
      when: () => true,
    },
  )
  .refine((v) => !v.consultaIndisponivel || preenchido(v.razaoSocial), {
    path: ['razaoSocial'],
    error: OBRIGATORIO,
    when: () => true,
  })
  .refine((v) => !v.consultaIndisponivel || preenchido(v.endereco), {
    path: ['endereco'],
    error: OBRIGATORIO,
    when: () => true,
  })
  .refine((v) => v.aceiteDosTermos, {
    path: ['aceiteDosTermos'],
    error: 'Aceite os termos para enviar o cadastro.',
    when: () => true,
  })

type Entrada = z.input<typeof formularioDoCadastro>
type Saida = z.output<typeof formularioDoCadastro>

// Tela 1.2 (SPEC-001 e SPEC-004): o CNPJ é consultado antes do envio, e a api confere de novo no
// envio. O tipo escolhe entre o cadastro de doador e o de instituição
export function PaginaCadastro() {
  const consulta = useConsultarCnpj()
  const cadastrarDoador = useCadastrarDoador()
  const cadastrarInstituicao = useCadastrarInstituicao()
  const navegar = useNavigate()
  const [parametros] = useSearchParams()
  const [avisoDeEnvio, setAvisoDeEnvio] = useState<string>()
  const formulario = useForm<Entrada, unknown, Saida>({
    resolver: zodResolver(formularioDoCadastro),
    defaultValues: {
      cnpj: '',
      responsavel: '',
      email: '',
      senha: '',
      aceiteDosTermos: false,
      razaoSocial: '',
      endereco: '',
      consultaIndisponivel: false,
      // A apresentação já traz o tipo escolhido (SPEC-029, CA-6 a CA-8)
      tipo: parametros.get('tipo') === 'instituicao' ? 'instituicao' : 'doador',
      frente: '',
      responsavelTecnico: '',
      registroNoConselho: '',
    },
  })
  const [cnpjDigitado, tipo, frente] = useWatch({
    control: formulario.control,
    name: ['cnpj', 'tipo', 'frente'],
  })
  const cadastrar = tipo === 'instituicao' ? cadastrarInstituicao : cadastrarDoador

  // O resultado só vale enquanto o campo tiver o CNPJ consultado, para o mesmo tipo (CA-2)
  const digitado = cnpj.safeParse(cnpjDigitado)
  const resultado =
    consulta.isSuccess &&
    digitado.success &&
    consulta.variables.cnpj === digitado.data &&
    consulta.variables.tipo === tipo
      ? consulta.data
      : undefined
  const podeEnviar = resultado?.resultado === 'ativo' || resultado?.resultado === 'indisponivel'

  async function consultarCnpj() {
    consulta.reset()
    // CA-2: o schema de @elos/contratos recusa o dígito errado antes de chamar a api
    if (!(await formulario.trigger('cnpj'))) return
    const valor = cnpj.parse(formulario.getValues('cnpj'))
    consulta.mutate(
      { cnpj: valor, tipo: formulario.getValues('tipo') },
      {
        onSuccess: (resposta) => {
          if (resposta.resultado === 'ativo' || resposta.resultado === 'indisponivel') {
            setAvisoDeEnvio(undefined)
          }
          formulario.setValue('consultaIndisponivel', resposta.resultado === 'indisponivel')
        },
      },
    )
  }

  // A troca de tipo apaga o resultado da consulta: a de instituição confere também a natureza (CA-2)
  function escolherTipo(novo: TipoDeCadastro) {
    if (novo === tipo) return
    consulta.reset()
    cadastrarDoador.reset()
    cadastrarInstituicao.reset()
    formulario.setValue('tipo', novo)
    formulario.setValue('consultaIndisponivel', false)
  }

  function irParaAAnalise(resposta: Omit<EstadoDoCadastro, 'email'>, email: string) {
    const estado: EstadoDoCadastro = { ...resposta, email }
    void navegar('/cadastro/em-analise', { state: estado })
  }

  function enviar(valores: Saida) {
    const dados: CadastroDeDoador = {
      cnpj: valores.cnpj,
      responsavel: valores.responsavel,
      email: valores.email,
      senha: valores.senha,
      aceiteDosTermos: true,
      // Com a consulta feita, a api usa a razão social e o endereço dela
      ...(valores.consultaIndisponivel && {
        razaoSocial: valores.razaoSocial.trim(),
        endereco: valores.endereco.trim(),
      }),
    }
    if (valores.tipo === 'doador') {
      cadastrarDoador.mutate(dados, {
        onSuccess: (resposta) => irParaAAnalise(resposta, valores.email),
      })
      return
    }
    const instituicao: CadastroDeInstituicao = {
      ...dados,
      frente: frenteDeAtuacao.parse(valores.frente),
      ...(valores.frente === 'saude' && {
        responsavelTecnico: valores.responsavelTecnico.trim(),
        registroNoConselho: valores.registroNoConselho.trim(),
      }),
    }
    cadastrarInstituicao.mutate(instituicao, {
      onSuccess: (resposta) => irParaAAnalise(resposta, valores.email),
    })
  }

  return (
    <Moldura
      titulo="Cadastrar organização"
      descricao="O cadastro é conferido pelo CNPJ e aprovado pela equipe do Elos antes do primeiro acesso."
    >
      <Form {...formulario}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(evento) => {
            evento.preventDefault()
            if (!podeEnviar) {
              setAvisoDeEnvio('Consulte o CNPJ antes de enviar o cadastro.')
              return
            }
            setAvisoDeEnvio(undefined)
            void formulario.handleSubmit(enviar)(evento)
          }}
        >
          <div
            role="group"
            aria-label="Tipo de cadastro"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            <Button
              type="button"
              variant={tipo === 'doador' ? 'default' : 'outline'}
              aria-pressed={tipo === 'doador'}
              onClick={() => escolherTipo('doador')}
            >
              Sou estabelecimento (doador)
            </Button>
            <Button
              type="button"
              variant={tipo === 'instituicao' ? 'default' : 'outline'}
              aria-pressed={tipo === 'instituicao'}
              onClick={() => escolherTipo('instituicao')}
            >
              Sou instituição (ONG)
            </Button>
          </div>

          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <CampoDeTexto
                control={formulario.control}
                nome="cnpj"
                rotulo="CNPJ"
                inputMode="numeric"
                maximo={LIMITES_DO_CADASTRO.cnpj}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="mt-[1.375rem]"
              disabled={consulta.isPending}
              onClick={() => void consultarCnpj()}
            >
              <Search aria-hidden />
              Consultar
            </Button>
          </div>

          {consulta.isError && <Recusa>{mensagemDoErro(consulta.error)}</Recusa>}
          {resultado && <ResultadoDaConsulta resultado={resultado} />}

          {resultado?.resultado === 'ativo' && (
            <>
              <CampoSomenteLeitura rotulo="Razão social" valor={resultado.razaoSocial} />
              <CampoSomenteLeitura
                rotulo="Endereço"
                valor={resultado.endereco}
                descricao={LEGENDAS_DO_ENDERECO[tipo]}
              />
            </>
          )}
          {resultado?.resultado === 'indisponivel' && (
            <>
              <CampoDeTexto
                control={formulario.control}
                nome="razaoSocial"
                rotulo="Razão social"
                maximo={LIMITES_DO_CADASTRO.razaoSocial}
              />
              <CampoDeTexto
                control={formulario.control}
                nome="endereco"
                rotulo="Endereço"
                maximo={LIMITES_DO_CADASTRO.endereco}
                descricao={LEGENDAS_DO_ENDERECO[tipo]}
              />
            </>
          )}

          {tipo === 'instituicao' && (
            <CamposDaFrente control={formulario.control} saude={frente === 'saude'} />
          )}

          <CampoDeTexto
            control={formulario.control}
            nome="responsavel"
            rotulo="Responsável"
            maximo={LIMITES_DO_CADASTRO.responsavel}
            autoComplete="name"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="email"
            rotulo="E-mail de acesso"
            maximo={LIMITES_DO_CADASTRO.email}
            tipo="email"
            autoComplete="email"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="senha"
            rotulo="Senha"
            maximo={LIMITES_DO_CADASTRO.senha}
            tipo="password"
            autoComplete="new-password"
            descricao="Mínimo de 10 caracteres."
          />

          <FormField
            control={formulario.control}
            name="aceiteDosTermos"
            render={({ field }) => (
              <FormItem>
                <div className="flex flex-row items-center gap-2">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(marcado) => field.onChange(marcado === true)}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                    />
                  </FormControl>
                  <FormLabel>{ROTULO_DO_ACEITE}</FormLabel>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
          <Link to="/termos" target="_blank" className="block text-sm underline underline-offset-4">
            Ler os termos de uso e a política de privacidade
          </Link>

          {avisoDeEnvio && <Recusa>{avisoDeEnvio}</Recusa>}
          {cadastrar.isError && <Recusa>{mensagemDoErro(cadastrar.error)}</Recusa>}

          <div className="flex flex-wrap items-center justify-end gap-4">
            <Link to="/entrar" className="text-sm underline underline-offset-4">
              Já tenho conta
            </Link>
            <Button type="submit" disabled={cadastrar.isPending}>
              Enviar cadastro
            </Button>
          </div>
        </form>
      </Form>
    </Moldura>
  )
}

function ResultadoDaConsulta({ resultado }: { resultado: RespostaDaConsultaDoCnpj }) {
  switch (resultado.resultado) {
    case 'ativo':
      return (
        <Alerta tom="sucesso" titulo="CNPJ ativo">
          Razão social e endereço preenchidos pela consulta pública do CNPJ (BrasilAPI).
        </Alerta>
      )
    case 'inativo':
      return (
        <Alerta tom="recusa">
          {`Este CNPJ está ${resultado.situacao.toLowerCase()} na Receita Federal. Só CNPJ ativo pode se cadastrar.`}
        </Alerta>
      )
    case 'inexistente':
      return (
        <Alerta tom="recusa">
          Não encontramos este CNPJ na Receita Federal. Confira os números.
        </Alerta>
      )
    case 'natureza-recusada':
      return <Alerta tom="recusa">{MENSAGEM_DE_NATUREZA_RECUSADA}</Alerta>
    case 'ja-cadastrado':
      return (
        <Alerta tom="recusa">
          <p>Este CNPJ já tem cadastro. Entre com o e-mail de acesso ou recupere a senha.</p>
          <p className="flex gap-4">
            <Link to="/entrar" className="underline underline-offset-4">
              Entrar
            </Link>
            <Link to="/recuperar-senha" className="underline underline-offset-4">
              Esqueci minha senha
            </Link>
          </p>
        </Alerta>
      )
    case 'indisponivel':
      return (
        <Alerta tom="atencao">
          A consulta do CNPJ não respondeu agora. Preencha a razão social e o endereço: conferimos o
          CNPJ automaticamente antes da análise.
        </Alerta>
      )
  }
}

// Dado da consulta pública: aparece no formulário, mas não é editado nem enviado (CA-1)
function CampoSomenteLeitura({
  rotulo,
  valor,
  descricao,
}: {
  rotulo: string
  valor: string
  descricao?: string
}) {
  const id = useId()
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input id={id} value={valor} readOnly aria-describedby={descricao && `${id}-descricao`} />
      {descricao && (
        <p id={`${id}-descricao`} className="text-muted-foreground text-sm">
          {descricao}
        </p>
      )}
    </div>
  )
}

// Frente principal e, na saúde, o responsável técnico (SPEC-004, CA-11 a CA-13)
function CamposDaFrente({
  control,
  saude,
}: {
  control: Control<Entrada, unknown, Saida>
  saude: boolean
}) {
  return (
    <>
      <FormField
        control={control}
        name="frente"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Frente principal</FormLabel>
            <FormControl>
              <RadioGroup
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                name={field.name}
                ref={field.ref}
                className="flex flex-wrap gap-4"
              >
                {FRENTES.map(([valor, rotulo]) => (
                  <Label key={valor} className="font-normal">
                    <RadioGroupItem value={valor} />
                    {rotulo}
                  </Label>
                ))}
              </RadioGroup>
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {saude && (
        <>
          <CampoDeTexto
            control={control}
            nome="responsavelTecnico"
            rotulo="Responsável técnico (frente de saúde)"
            maximo={LIMITES_DO_CADASTRO.responsavelTecnico}
            descricao="Obrigatório na frente de saúde, para receber medicamentos."
          />
          <CampoDeTexto
            control={control}
            nome="registroNoConselho"
            rotulo="Registro no conselho"
            maximo={LIMITES_DO_CADASTRO.registroNoConselho}
            descricao="Conferido pela equipe na aprovação."
          />
        </>
      )}
    </>
  )
}
