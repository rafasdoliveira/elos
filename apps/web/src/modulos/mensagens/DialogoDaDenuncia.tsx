import { zodResolver } from '@hookform/resolvers/zod'
import {
  ROTULOS_DOS_MOTIVOS,
  novaDenuncia,
  type MotivoDaDenuncia,
  type NovaDenuncia,
} from '@elos/contratos'
import { useForm } from 'react-hook-form'

import { mensagemDoErro } from '@/compartilhado/api'
import { Recusa } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'

import type { LadoDaConversa } from './api'
import { useDenunciarMensagem } from './consultas'

const MOTIVOS = Object.entries(ROTULOS_DOS_MOTIVOS) as [MotivoDaDenuncia, string][]

// Diálogo da denúncia de uma mensagem da outra parte (SPEC-022, CA-1 a CA-4)
export function DialogoDaDenuncia({
  lado,
  mensagemId,
  aoFechar,
  aoEnviar,
}: {
  lado: LadoDaConversa
  mensagemId: string | undefined
  aoFechar: () => void
  aoEnviar: () => void
}) {
  const denunciar = useDenunciarMensagem(lado)
  const formulario = useForm<NovaDenuncia>({
    resolver: zodResolver(novaDenuncia),
    defaultValues: { comentario: '' },
  })

  function fechar() {
    if (denunciar.isPending) return
    formulario.reset({ comentario: '' })
    denunciar.reset()
    aoFechar()
  }

  function aoConfirmar(denuncia: NovaDenuncia) {
    if (!mensagemId) return
    denunciar.mutate(
      { mensagemId, denuncia },
      {
        onSuccess: () => {
          formulario.reset({ comentario: '' })
          aoEnviar()
        },
      },
    )
  }

  return (
    <Dialog open={mensagemId !== undefined} onOpenChange={(aberto) => !aberto && fechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Denunciar a mensagem</DialogTitle>
          <DialogDescription>
            A administração do Elos vai analisar. A outra parte não fica sabendo quem denunciou.
          </DialogDescription>
        </DialogHeader>
        <Form {...formulario}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(evento) => void formulario.handleSubmit(aoConfirmar)(evento)}
          >
            <FormField
              control={formulario.control}
              name="motivo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Motivo</FormLabel>
                  <FormControl>
                    <RadioGroup
                      value={field.value ?? ''}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      name={field.name}
                      ref={field.ref}
                      className="space-y-1"
                    >
                      {MOTIVOS.map(([valor, rotulo]) => (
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
            <FormField
              control={formulario.control}
              name="comentario"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Comentário (opcional)</FormLabel>
                  <FormControl>
                    <Textarea rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {denunciar.isError && <Recusa>{mensagemDoErro(denunciar.error)}</Recusa>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="submit" disabled={denunciar.isPending}>
                Enviar denúncia
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
