import {
  MENSAGEM_DA_CONFIGURACAO_NAO_SALVA,
  MENSAGEM_DA_CONFIGURACAO_SALVA,
  type ConfiguracaoDaSimulacao,
  type RespostaDaConfiguracao,
} from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, type FieldPath } from 'react-hook-form'

import { mensagemDoErro } from '@/compartilhado/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

import { useConfiguracao, useSalvarConfiguracao } from './consultas'
import { esquemaDoFormulario, paraOFormulario, type ValoresDoFormulario } from './formulario'

type Campo = FieldPath<ValoresDoFormulario>

const VEICULOS = [
  { veiculo: 'moto', nome: 'Moto', de: 'da moto' },
  { veiculo: 'carro', nome: 'Carro', de: 'do carro' },
] as const

function CampoDeTexto({ nome, rotulo }: { nome: Campo; rotulo: string }) {
  return (
    <FormField
      name={nome}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{rotulo}</FormLabel>
          <FormControl>
            <Input inputMode="decimal" {...field} value={String(field.value ?? '')} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  )
}

function Secao({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{titulo}</h2>
        </CardTitle>
        <CardDescription>{descricao}</CardDescription>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

function Formulario({ configuracao }: { configuracao: RespostaDaConfiguracao }) {
  const salvar = useSalvarConfiguracao()
  const formulario = useForm<ValoresDoFormulario, unknown, ConfiguracaoDaSimulacao>({
    resolver: zodResolver(esquemaDoFormulario),
    defaultValues: paraOFormulario(configuracao),
  })

  // O que foi salvo vira o estado limpo do formulário: "Configuração salva." vale até o operador
  // mudar um campo de novo
  function enviar(dados: ConfiguracaoDaSimulacao) {
    const digitados = formulario.getValues()
    salvar.mutate(dados, { onSuccess: () => formulario.reset(digitados) })
  }

  return (
    <Form {...formulario}>
      <form onSubmit={formulario.handleSubmit(enviar)} className="space-y-6" noValidate>
        <Secao
          titulo="Tarifas"
          descricao="Valem para as cotações seguintes; a cotação já feita mantém o valor."
        >
          <div className="grid gap-6 md:grid-cols-2">
            {VEICULOS.map(({ veiculo, nome, de }) => (
              <fieldset key={veiculo} className="space-y-3">
                <legend className="mb-2 font-medium">{nome}</legend>
                <CampoDeTexto nome={`tarifas.${veiculo}.base`} rotulo={`Tarifa base ${de} (R$)`} />
                <CampoDeTexto nome={`tarifas.${veiculo}.porKm`} rotulo={`Por km ${de} (R$)`} />
                <CampoDeTexto
                  nome={`tarifas.${veiculo}.prazo`}
                  rotulo={`Prazo médio ${de} (min)`}
                />
              </fieldset>
            ))}
          </div>
        </Secao>
        <Secao titulo="Tempos" descricao="Valem na hora, também para os pedidos em andamento.">
          <div className="grid gap-4 md:grid-cols-3">
            <CampoDeTexto nome="minutosAteDesignar" rotulo="Até designar o entregador (min)" />
            <CampoDeTexto nome="minutosAteColeta" rotulo="Até a coleta (min)" />
            <CampoDeTexto nome="minutosAteEntrega" rotulo="Da coleta até a entrega (min)" />
          </div>
        </Secao>
        <Secao titulo="Falhas" descricao="Chance de cada falha automática, de 0 a 100%.">
          <div className="grid gap-4 md:grid-cols-2">
            <CampoDeTexto nome="falhaSemEntregador" rotulo="Sem entregador (%)" />
            <CampoDeTexto nome="falhaCancelamento" rotulo="Cancelamento pelo entregador (%)" />
          </div>
        </Secao>
        <Card>
          <CardContent>
            <FormField
              name="modoManual"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <FormLabel>Modo manual</FormLabel>
                    <FormDescription>
                      Ligado, os pedidos só avançam pelos controles de cada pedido.
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value === true} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
          </CardContent>
        </Card>
        {salvar.isSuccess && !formulario.formState.isDirty && (
          <Alert>
            <AlertDescription>{MENSAGEM_DA_CONFIGURACAO_SALVA}</AlertDescription>
          </Alert>
        )}
        {salvar.isError && (
          <Alert variant="destructive">
            <AlertDescription>{MENSAGEM_DA_CONFIGURACAO_NAO_SALVA}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" disabled={salvar.isPending}>
          Salvar
        </Button>
      </form>
    </Form>
  )
}

// Tela 6.4: tarifas, tempos, falhas e modo manual; o webhook só como leitura (SPEC-027)
export function PaginaConfiguracao() {
  const consulta = useConfiguracao()

  if (consulta.isPending) return <p className="text-muted-foreground">Carregando…</p>
  if (consulta.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{mensagemDoErro(consulta.error)}</AlertDescription>
      </Alert>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">Configuração</h1>
      <Formulario configuracao={consulta.data} />
      <section aria-label="Webhook">
        <Secao titulo="Webhook" descricao="Vêm do ambiente do simulador; o painel não os troca.">
          <div className="space-y-2">
            <Label htmlFor="url-do-webhook">URL do webhook</Label>
            <Input id="url-do-webhook" value={consulta.data.urlDoWebhook} readOnly />
            <p className="text-sm text-muted-foreground">
              Segredo da assinatura: definido no ambiente
            </p>
          </div>
        </Secao>
      </section>
    </>
  )
}
