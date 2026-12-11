import type { Control, FieldPath, FieldValues } from 'react-hook-form'

import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'

import { Ajuda } from './Ajuda'

// Um campo do formulário no molde de src/testes/formulario.test.tsx, com a mensagem do schema abaixo
export function CampoDeTexto<T extends FieldValues>({
  control,
  nome,
  rotulo,
  tipo = 'text',
  inputMode,
  autoComplete,
  descricao,
  ajuda,
  maximo,
}: {
  control: Control<T>
  nome: FieldPath<T>
  rotulo: string
  tipo?: 'text' | 'email' | 'password' | 'tel'
  inputMode?: 'text' | 'numeric' | 'tel' | 'decimal'
  autoComplete?: string
  descricao?: string
  // Explicação do campo num tooltip, ao lado do rótulo
  ajuda?: string
  maximo?: number
}) {
  return (
    <FormField
      control={control}
      name={nome}
      render={({ field }) => (
        <FormItem>
          {ajuda ? (
            <div className="flex items-center gap-1">
              <FormLabel>{rotulo}</FormLabel>
              <Ajuda sobre={rotulo}>{ajuda}</Ajuda>
            </div>
          ) : (
            <FormLabel>{rotulo}</FormLabel>
          )}
          <FormControl>
            <Input
              type={tipo}
              inputMode={inputMode}
              autoComplete={autoComplete}
              maxLength={maximo}
              {...field}
            />
          </FormControl>
          {descricao && <FormDescription>{descricao}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  )
}
