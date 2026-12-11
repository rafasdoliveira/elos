import { zodResolver } from '@hookform/resolvers/zod'
import {
  ROTULOS_DOS_MOTIVOS,
  encerramentoDaDenuncia,
  type DetalheDaDenuncia,
  type EncerramentoDaDenuncia,
} from '@elos/contratos'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { dataEHoraEmFortaleza } from '@/compartilhado/horario'
import { LinkDeTexto } from '@/compartilhado/paginas/LinkDeTexto'
import { Aviso, Carregando, Recusa } from '@/compartilhado/paginas/Moldura'
import { CabecalhoDaPagina, ConteudoDaPagina, Pagina } from '@/compartilhado/paginas/Pagina'
import { Button } from '@/components/ui/button'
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

import { useDenuncia, useEncerrarDenuncia } from './consultas'
import { LADOS, OPCOES_DE_RESULTADO, quando, textoDoEncerramento } from './formato'

// Detalhe da denúncia, com a conversa e o encerramento (SPEC-022; CA-8 a CA-13)
export function PaginaDenuncia() {
  const { id = '' } = useParams()
  const denuncia = useDenuncia(id)
  return (
    <Pagina>
      <CabecalhoDaPagina>
        <h1 className="text-3xl font-semibold tracking-tight">Denúncia</h1>
        <LinkDeTexto to="/admin/denuncias" className="text-sm">
          Voltar às denúncias
        </LinkDeTexto>
      </CabecalhoDaPagina>
      <ConteudoDaPagina className="space-y-6">
        {denuncia.isPending && <Carregando />}
        {denuncia.isError && <Recusa>{mensagemDoErro(denuncia.error)}</Recusa>}
        {denuncia.isSuccess && <Detalhe denuncia={denuncia.data} />}
      </ConteudoDaPagina>
    </Pagina>
  )
}

function Detalhe({ denuncia }: { denuncia: DetalheDaDenuncia }) {
  // Fora do formulário: com o detalhe já encerrado ele some, e o aviso e a recusa ficam (CA-9, CA-13)
  const encerrar = useEncerrarDenuncia(denuncia.id)
  const [encerrada, setEncerrada] = useState(false)
  return (
    <>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">Recebida em</dt>
        <dd>{dataEHoraEmFortaleza(denuncia.criadaEm)}</dd>
        <dt className="text-muted-foreground">Motivo</dt>
        <dd>{ROTULOS_DOS_MOTIVOS[denuncia.motivo]}</dd>
        <dt className="text-muted-foreground">Denunciada por</dt>
        <dd>{LADOS[denuncia.denunciante]}</dd>
        <dt className="text-muted-foreground">Conexão</dt>
        <dd>{denuncia.conexao}</dd>
        <dt className="text-muted-foreground">Comentário</dt>
        <dd className="break-words">{denuncia.comentario ?? 'Sem comentário.'}</dd>
      </dl>

      <section aria-labelledby="conversa-da-denuncia" className="space-y-2">
        <h2 id="conversa-da-denuncia" className="font-semibold">
          Conversa
        </h2>
        <ul className="space-y-2">
          {denuncia.conversa.map((mensagem) => (
            <li
              key={mensagem.id}
              className={`rounded-md border p-2 text-sm ${mensagem.denunciada ? 'border-destructive' : ''}`}
            >
              <p className="text-muted-foreground text-xs">
                {LADOS[mensagem.autor]} · {quando(mensagem.enviadaEm)}
              </p>
              <p className="break-words whitespace-pre-wrap">{mensagem.texto}</p>
              {(mensagem.denunciada || mensagem.removida) && (
                <p className="mt-1 flex flex-wrap gap-x-3 text-xs font-medium">
                  {mensagem.denunciada && <span>Mensagem denunciada</span>}
                  {mensagem.removida && <span>Removida</span>}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      {encerrada && <Aviso tom="sucesso">Denúncia encerrada.</Aviso>}
      {encerrar.isError && <Recusa>{mensagemDoErro(encerrar.error)}</Recusa>}
      {denuncia.encerramento ? (
        <section className="space-y-1 text-sm">
          <h2 className="font-semibold">Encerramento</h2>
          <p className="font-medium">{textoDoEncerramento(denuncia.encerramento)}</p>
          <p className="break-words">{denuncia.encerramento.observacao}</p>
        </section>
      ) : (
        <FormularioDeEncerramento
          enviando={encerrar.isPending}
          aoEncerrar={(dados) => encerrar.mutate(dados, { onSuccess: () => setEncerrada(true) })}
        />
      )}
    </>
  )
}

function FormularioDeEncerramento({
  enviando,
  aoEncerrar,
}: {
  enviando: boolean
  aoEncerrar: (dados: EncerramentoDaDenuncia) => void
}) {
  const formulario = useForm<EncerramentoDaDenuncia>({
    resolver: zodResolver(encerramentoDaDenuncia),
    defaultValues: { observacao: '' },
  })

  return (
    <Form {...formulario}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(evento) => void formulario.handleSubmit(aoEncerrar)(evento)}
      >
        <h2 className="font-semibold">Encerrar</h2>
        <FormField
          control={formulario.control}
          name="resultado"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Resultado</FormLabel>
              <FormControl>
                <RadioGroup
                  value={field.value ?? ''}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                  className="flex flex-wrap gap-4"
                >
                  {OPCOES_DE_RESULTADO.map(([valor, rotulo]) => (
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
          name="observacao"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Observação</FormLabel>
              <FormControl>
                <Textarea rows={3} {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={enviando}>
          Encerrar denúncia
        </Button>
      </form>
    </Form>
  )
}
