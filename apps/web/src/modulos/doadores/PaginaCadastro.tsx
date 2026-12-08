import {
  cadastroDeDoador,
  cnpj,
  type CadastroDeDoador,
  type RespostaDaConsultaDoCnpj,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { Search } from 'lucide-react'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { Alerta, Moldura, Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Form, FormControl, FormField, FormItem, FormLabel } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { useCadastrarDoador, useConsultarCnpj } from './consultas'
import type { EstadoDoCadastro } from './PaginaCadastroEmAnalise'

const LEGENDA_DO_ENDERECO =
  'Usado para calcular a distância. Só a instituição que combinar uma retirada vê este endereço, até a retirada terminar.'
const ROTULO_DO_ACEITE = 'Li e aceito os termos de uso e a política de privacidade (LGPD)'
const OBRIGATORIO = 'Campo obrigatório.'

function preenchido(valor: unknown): boolean {
  return typeof valor === 'string' && valor.trim() !== ''
}

// O schema da api, mais o que só a tela sabe: razão social e endereço são digitados só quando a
// consulta do CNPJ não respondeu (CA-6). O when faz a regra valer junto com as dos outros campos
const formularioDoCadastro = cadastroDeDoador
  .extend({
    aceiteDosTermos: z.boolean(),
    razaoSocial: z.string(),
    endereco: z.string(),
    consultaIndisponivel: z.boolean(),
  })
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

type Entrada = z.input<typeof formularioDoCadastro>
type Saida = z.output<typeof formularioDoCadastro>

// Tela 1.2 (SPEC-001): o CNPJ é consultado antes do envio, e a api confere de novo no envio
export function PaginaCadastro() {
  const consulta = useConsultarCnpj()
  const cadastrar = useCadastrarDoador()
  const navegar = useNavigate()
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
    },
  })
  const [cnpjDigitado, aceite] = useWatch({
    control: formulario.control,
    name: ['cnpj', 'aceiteDosTermos'],
  })

  // O resultado só vale enquanto o campo tiver o CNPJ consultado
  const digitado = cnpj.safeParse(cnpjDigitado)
  const resultado =
    consulta.isSuccess && digitado.success && consulta.variables === digitado.data
      ? consulta.data
      : undefined
  const podeEnviar = resultado?.resultado === 'ativo' || resultado?.resultado === 'indisponivel'

  async function consultarCnpj() {
    consulta.reset()
    // CA-2: o schema de @elos/contratos recusa o dígito errado antes de chamar a api
    if (!(await formulario.trigger('cnpj'))) return
    const valor = cnpj.parse(formulario.getValues('cnpj'))
    consulta.mutate(valor, {
      onSuccess: (resposta) =>
        formulario.setValue('consultaIndisponivel', resposta.resultado === 'indisponivel'),
    })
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
    cadastrar.mutate(dados, {
      onSuccess: (resposta) => {
        const estado: EstadoDoCadastro = { ...resposta, email: valores.email }
        void navegar('/cadastro/em-analise', { state: estado })
      },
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
            if (!podeEnviar) {
              evento.preventDefault()
              return
            }
            void formulario.handleSubmit(enviar)(evento)
          }}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <CampoDeTexto control={formulario.control} nome="cnpj" rotulo="CNPJ" />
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
                descricao={LEGENDA_DO_ENDERECO}
              />
            </>
          )}
          {resultado?.resultado === 'indisponivel' && (
            <>
              <CampoDeTexto control={formulario.control} nome="razaoSocial" rotulo="Razão social" />
              <CampoDeTexto
                control={formulario.control}
                nome="endereco"
                rotulo="Endereço"
                descricao={LEGENDA_DO_ENDERECO}
              />
            </>
          )}

          <CampoDeTexto
            control={formulario.control}
            nome="responsavel"
            rotulo="Responsável"
            autoComplete="name"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="email"
            rotulo="E-mail de acesso"
            tipo="email"
            autoComplete="email"
          />
          <CampoDeTexto
            control={formulario.control}
            nome="senha"
            rotulo="Senha"
            tipo="password"
            autoComplete="new-password"
            descricao="Mínimo de 10 caracteres."
          />

          <FormField
            control={formulario.control}
            name="aceiteDosTermos"
            render={({ field }) => (
              <FormItem className="flex flex-row items-center gap-2">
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
              </FormItem>
            )}
          />
          <Link to="/termos" target="_blank" className="block text-sm underline underline-offset-4">
            Ler os termos de uso e a política de privacidade
          </Link>

          {cadastrar.isError && <Recusa>{mensagemDoErro(cadastrar.error)}</Recusa>}

          <div className="flex flex-wrap items-center justify-end gap-4">
            <Link to="/entrar" className="text-sm underline underline-offset-4">
              Já tenho conta
            </Link>
            <Button type="submit" disabled={!podeEnviar || !aceite || cadastrar.isPending}>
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
