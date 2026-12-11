import { zodResolver } from '@hookform/resolvers/zod'
import { corpoDaRetirada, type CorpoDaRetirada, type OfertaDoDoador } from '@elos/contratos'
import { useForm } from 'react-hook-form'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { useConectado } from '@/compartilhado/guardados'
import { PrecisaDeConexao } from '@/compartilhado/paginas/SemConexao'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'

import { useConfirmarRetirada } from './consultas'

// O código errado fica no campo, com o diálogo aberto (SPEC-012, CA-6 a CA-8)
export function DialogoDaRetirada({
  oferta,
  aoFechar,
  aoConfirmar,
}: {
  oferta: OfertaDoDoador
  aoFechar: () => void
  aoConfirmar: () => void
}) {
  const confirmar = useConfirmarRetirada()
  const conectado = useConectado()
  const formulario = useForm<CorpoDaRetirada>({
    resolver: zodResolver(corpoDaRetirada),
    defaultValues: { codigo: '' },
  })

  function enviar({ codigo }: CorpoDaRetirada) {
    confirmar.mutate(
      { id: oferta.id, codigo },
      {
        onSuccess: aoConfirmar,
        onError: (erro) => formulario.setError('codigo', { message: mensagemDoErro(erro) }),
      },
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto && !confirmar.isPending) aoFechar()
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Confirmar retirada</DialogTitle>
          <DialogDescription>
            Digite o código que a instituição mostrar ao buscar {oferta.produto}.
          </DialogDescription>
        </DialogHeader>
        <Form {...formulario}>
          <form
            noValidate
            className="space-y-4"
            onSubmit={(evento) => void formulario.handleSubmit(enviar)(evento)}
          >
            <CampoDeTexto control={formulario.control} nome="codigo" rotulo="Código de retirada" />
            <PrecisaDeConexao />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={confirmar.isPending}
                onClick={aoFechar}
              >
                Voltar
              </Button>
              <Button type="submit" disabled={confirmar.isPending || !conectado}>
                Confirmar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
