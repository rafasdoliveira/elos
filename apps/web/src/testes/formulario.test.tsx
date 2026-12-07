import { cadastroDeDoador } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { fireEvent, render, screen } from '@testing-library/react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'

import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'

// Exemplo do padrão de formulário do ADR-013, sem tela de verdade: react-hook-form com o
// zodResolver e o mesmo schema de @elos/contratos que a api valida, nos componentes Form do
// shadcn/ui. As telas copiam este molde.
const esquema = cadastroDeDoador.pick({ cnpj: true, email: true })

type Entrada = z.input<typeof esquema>
type Saida = z.output<typeof esquema>

function FormularioDeExemplo({ aoEnviar }: { aoEnviar: (dados: Saida) => void }) {
  const formulario = useForm<Entrada, unknown, Saida>({
    resolver: zodResolver(esquema),
    defaultValues: { cnpj: '', email: '' },
  })

  return (
    <Form {...formulario}>
      <form onSubmit={formulario.handleSubmit(aoEnviar)} noValidate>
        <FormField
          control={formulario.control}
          name="cnpj"
          render={({ field }) => (
            <FormItem>
              <FormLabel>CNPJ</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={formulario.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl>
                <Input type="email" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit">Enviar</Button>
      </form>
    </Form>
  )
}

// Preencher os campos é preparação (Arrange); a ação testada (Act) é o envio
function preencher(rotulo: string, valor: string) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } })
}

describe('formulário com o schema dos contratos', () => {
  it('mostra as mensagens do schema e não envia quando os campos são inválidos', async () => {
    // Arrange
    const aoEnviar = vi.fn()
    render(<FormularioDeExemplo aoEnviar={aoEnviar} />)
    preencher('CNPJ', '11.111.111/1111-11')
    preencher('E-mail', 'sem-arroba')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))

    // Assert
    expect(await screen.findByText('CNPJ inválido. Confira os números.')).toBeInTheDocument()
    expect(screen.getByText('Informe um e-mail válido.')).toBeInTheDocument()
    expect(screen.getByLabelText('CNPJ')).toHaveAttribute('aria-invalid', 'true')
    expect(aoEnviar).not.toHaveBeenCalled()
  })

  it('envia os dados já transformados pelo schema quando os campos são válidos', async () => {
    // Arrange
    const aoEnviar = vi.fn()
    render(<FormularioDeExemplo aoEnviar={aoEnviar} />)
    preencher('CNPJ', '11.222.333/0001-81')
    preencher('E-mail', 'contato@padaria-ficticia.com.br')

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }))

    // Assert
    await vi.waitFor(() => expect(aoEnviar).toHaveBeenCalledTimes(1))
    expect(aoEnviar.mock.calls[0]?.[0]).toEqual({
      cnpj: '11222333000181',
      email: 'contato@padaria-ficticia.com.br',
    })
  })
})
