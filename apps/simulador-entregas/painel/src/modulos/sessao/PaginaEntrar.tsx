import { entradaDoOperador, type EntradaDoOperador } from '@elos/contratos'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'

import { mensagemDoErro } from '@/compartilhado/api'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'

import { useEntrar } from './consultas'

export function PaginaEntrar() {
  const navegar = useNavigate()
  const entrar = useEntrar()
  const formulario = useForm<EntradaDoOperador>({
    resolver: zodResolver(entradaDoOperador),
    defaultValues: { usuario: '', senha: '' },
  })

  function enviar(dados: EntradaDoOperador) {
    entrar.mutate(dados, { onSuccess: () => void navegar('/', { replace: true }) })
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>Entregas Simuladas</h1>
          </CardTitle>
          <CardDescription>Painel do operador da simulação</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...formulario}>
            <form onSubmit={formulario.handleSubmit(enviar)} className="space-y-4" noValidate>
              {entrar.isError && (
                <Alert variant="destructive">
                  <AlertDescription>{mensagemDoErro(entrar.error)}</AlertDescription>
                </Alert>
              )}
              <FormField
                control={formulario.control}
                name="usuario"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Usuário</FormLabel>
                    <FormControl>
                      <Input autoComplete="username" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={formulario.control}
                name="senha"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Senha</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="current-password" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={entrar.isPending}>
                Entrar
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </main>
  )
}
