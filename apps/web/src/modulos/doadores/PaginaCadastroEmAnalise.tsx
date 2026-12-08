import { respostaDoCadastroDeDoador } from '@elos/contratos'
import { Clock } from 'lucide-react'
import { Link, Navigate, useLocation } from 'react-router'
import { z } from 'zod'

import { Alerta, Moldura } from '@/compartilhado/paginas/Moldura'
import { Button } from '@/components/ui/button'

import { horaEmFortaleza } from '@/compartilhado/horario'

// A resposta do cadastro e o e-mail digitado vêm no state da navegação, e não na URL
const estadoDoCadastro = respostaDoCadastroDeDoador.extend({ email: z.string() })

export type EstadoDoCadastro = z.infer<typeof estadoDoCadastro>

// Telas 1.3 e 1.4 (SPEC-001, CA-7 e CA-14). Aberta sem um cadastro feito, volta ao formulário
export function PaginaCadastroEmAnalise() {
  const estado = estadoDoCadastro.safeParse(useLocation().state)
  if (!estado.success) return <Navigate to="/cadastro" replace />

  const { razaoSocial, consulta, proximaTentativa, email } = estado.data
  const pendente = consulta === 'pendente' && proximaTentativa !== undefined

  return (
    <Moldura
      titulo="Cadastro em análise"
      descricao={
        pendente
          ? `Recebemos o cadastro da ${razaoSocial}, mas a consulta do CNPJ ainda não foi feita.`
          : `Recebemos o cadastro da ${razaoSocial}. A equipe do Elos confere os dados e o CNPJ, e você recebe a resposta por e-mail.`
      }
    >
      <Clock aria-hidden className="text-primary mx-auto size-6" />
      {pendente && (
        <Alerta tom="atencao" titulo="Consulta do CNPJ pendente">
          {`A consulta não respondeu agora. Tentamos de novo automaticamente às ${horaEmFortaleza(proximaTentativa)}, e a análise da equipe começa depois dela. Você não precisa fazer nada.`}
        </Alerta>
      )}
      <Alerta tom="informacao" titulo="Confirme seu e-mail">
        {`Enviamos um link para ${email}. O acesso só é liberado com o e-mail confirmado e o cadastro aprovado.`}
      </Alerta>
      <Button asChild variant="outline" className="w-full">
        <Link to="/entrar">Voltar ao início</Link>
      </Button>
    </Moldura>
  )
}
