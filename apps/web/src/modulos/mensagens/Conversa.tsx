import { zodResolver } from '@hookform/resolvers/zod'
import { novaMensagem, type MensagemDaConversa, type NovaMensagem } from '@elos/contratos'
import { useForm } from 'react-hook-form'

import { mensagemDoErro } from '@/compartilhado/api'
import { CampoDeTexto } from '@/compartilhado/CampoDeTexto'
import { dataEmFortaleza, horaEmFortaleza } from '@/compartilhado/horario'
import { useConectado } from '@/compartilhado/guardados'
import { Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { PrecisaDeConexao } from '@/compartilhado/paginas/SemConexao'
import { Button } from '@/components/ui/button'
import { Form } from '@/components/ui/form'

import type { LadoDaConversa } from './api'
import { useEnviarMensagem, useMensagens } from './consultas'

const AUTORES: Record<MensagemDaConversa['autor'], string> = {
  doador: 'Doador',
  instituicao: 'Instituição',
}

// "dd/mm HH:MM" no horário de Fortaleza (CA-1)
function quando(iso: string): string {
  return `${dataEmFortaleza(iso).slice(0, 5)} ${horaEmFortaleza(iso)}`
}

// Telas 2.4, 5.4 e 5.5: a conversa anônima da retirada, a mesma para os dois lados (SPEC-013)
export function Conversa({ lado }: { lado: LadoDaConversa }) {
  const mensagens = useMensagens(lado)
  const enviar = useEnviarMensagem(lado)
  const conectado = useConectado()
  const formulario = useForm<NovaMensagem>({
    resolver: zodResolver(novaMensagem),
    defaultValues: { texto: '' },
  })

  function aoEnviar({ texto }: NovaMensagem) {
    enviar.mutate(texto, {
      onSuccess: () => formulario.reset({ texto: '' }),
      onError: (erro) => formulario.setError('texto', { message: mensagemDoErro(erro) }),
    })
  }

  return (
    <section aria-labelledby="combinar-a-retirada" className="space-y-3">
      <h2 id="combinar-a-retirada" className="font-semibold">
        Combinar a retirada
      </h2>
      <p className="text-muted-foreground text-sm">
        Não se identifique: não diga o nome da organização nem o seu.
      </p>
      {mensagens.isPending && <Carregando />}
      {mensagens.isError && <Recusa>{mensagemDoErro(mensagens.error)}</Recusa>}
      {mensagens.isSuccess && mensagens.data.length === 0 && (
        <p className="text-sm">Nenhuma mensagem ainda. Combine o dia e o horário da retirada.</p>
      )}
      {mensagens.isSuccess && mensagens.data.length > 0 && (
        <ul className="space-y-2">
          {mensagens.data.map((mensagem) => (
            <li key={mensagem.id} className="rounded-md border p-2 text-sm">
              <p className="text-muted-foreground text-xs">
                {AUTORES[mensagem.autor]} · {quando(mensagem.enviadaEm)}
              </p>
              <p className="break-words whitespace-pre-wrap">{mensagem.texto}</p>
            </li>
          ))}
        </ul>
      )}
      <Form {...formulario}>
        <form
          noValidate
          className="space-y-2"
          onSubmit={(evento) => void formulario.handleSubmit(aoEnviar)(evento)}
        >
          <CampoDeTexto control={formulario.control} nome="texto" rotulo="Mensagem" />
          <PrecisaDeConexao />
          <Button type="submit" disabled={enviar.isPending || !conectado}>
            Enviar
          </Button>
        </form>
      </Form>
    </section>
  )
}
