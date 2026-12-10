import { ADMIN, DOADORES, INSTITUICOES } from './dados.js'
import { DOMINIO_DA_DEMONSTRACAO } from './protecao.js'

// O que cada conta mostra no roteiro da apresentação (#236)
const NA_DEMONSTRACAO: Record<string, string> = {
  admin: 'fila de aprovação, pontuação e denúncias',
  padaria: 'publicar uma oferta ao vivo',
  supermercado: 'painel do doador com doações do mês',
  restaurante: 'confirmar o código da retirada das marmitas',
  drogaria: 'doações por entrega e por retirada',
  mercadinho: 'aguardando aprovação',
  maos: 'proposta pendente do pão e retirada com conversa',
  vidanova: 'proposta pendente dos kits de higiene',
  sorriso: 'o que recebeu (impacto)',
  semear: 'proposta aceita aguardando a escolha da entrega',
  lar: 'aguardando aprovação',
}

interface Linha {
  email: string
  perfil: string
  naDemonstracao: string
}

// A lista impressa no fim do comando, para copiar: sem a senha, que quem roda já digitou
export function listaDasContas(): string {
  const linhas: Linha[] = [
    { email: ADMIN.email, perfil: 'Admin', naDemonstracao: NA_DEMONSTRACAO.admin ?? '' },
    ...DOADORES.map((d) => ({
      email: d.email,
      perfil: 'Doador',
      naDemonstracao: NA_DEMONSTRACAO[d.chave] ?? '',
    })),
    ...INSTITUICOES.map((i) => ({
      email: i.email,
      perfil: 'Instituição',
      naDemonstracao: NA_DEMONSTRACAO[i.chave] ?? '',
    })),
  ].map((l) => ({ ...l, email: `${l.email}${DOMINIO_DA_DEMONSTRACAO}` }))
  const largura = Math.max(...linhas.map((l) => l.email.length))
  return [
    'Contas (todas com a senha que você digitou):',
    '',
    ...linhas.map(
      (l) => `  ${l.email.padEnd(largura)}  ${l.perfil.padEnd(11)}  ${l.naDemonstracao}`,
    ),
  ].join('\n')
}
