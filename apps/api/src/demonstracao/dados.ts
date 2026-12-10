import type { ItemDaOferta } from '@elos/contratos'

import type { FrenteNoBanco } from '../compartilhado/frentes.js'

// Tudo fictício: nomes, endereços, CNPJs e telefones (faixa 90000). Os CEPs são de bairros de
// Fortaleza, para a proximidade e a cotação da entrega fazerem sentido (#213)

// As categorias do banco: medicamentos ainda não tem oferta nem necessidade gravadas
type CategoriaDaOferta = 'alimentos' | 'higiene' | 'limpeza' | 'outros'

export interface DoadorDaDemonstracao {
  chave: string
  email: string
  razaoSocial: string
  responsavel: string
  endereco: string
  cep: string
  telefone: string
  aprovado: boolean
}

export interface NecessidadeDaDemonstracao {
  chave: string
  descricao: string
  categoria: CategoriaDaOferta
  quantidade: number
  unidade: 'kg' | 'litros' | 'unidades' | 'pacotes' | 'caixas'
  prioridade: 'alta' | 'media' | 'baixa'
  dataLimiteEmDias?: number
  encerrada?: boolean
}

export interface InstituicaoDaDemonstracao {
  chave: string
  email: string
  razaoSocial: string
  responsavel: string
  endereco: string
  cep: string
  frente: FrenteNoBanco
  responsavelTecnico?: string
  registroNoConselho?: string
  aprovada: boolean
  necessidades: NecessidadeDaDemonstracao[]
}

export interface DoacaoDaDemonstracao {
  doador: string
  necessidade: string
  produto: string
  categoria: CategoriaDaOferta
  itens: ItemDaOferta[]
  atendido: number
}

// Já concluída, há tantos dias, pela retirada ou pela entrega: alimenta os números de impacto
export interface DoacaoConcluida extends DoacaoDaDemonstracao {
  diasAtras: number
  chegada: 'retirada' | 'entrega'
}

function item(dados: Partial<ItemDaOferta> & Pick<ItemDaOferta, 'quantidade' | 'pesoDaUnidade'>) {
  return {
    comprimento: 30,
    largura: 20,
    altura: 10,
    fragil: false,
    refrigerado: false,
    ...dados,
  }
}

export const ADMIN = { email: `admin` }

export const DOADORES: DoadorDaDemonstracao[] = [
  {
    chave: 'padaria',
    email: 'padaria',
    razaoSocial: 'PADARIA PAO DA PRAIA LTDA',
    responsavel: 'Carla Menezes',
    endereco: 'RUA DOS COQUEIROS, 120 · MEIRELES · FORTALEZA/CE',
    cep: '60165-120',
    telefone: '(85) 90000-0101',
    aprovado: true,
  },
  {
    chave: 'supermercado',
    email: 'supermercado',
    razaoSocial: 'SUPERMERCADO BOM PRECO DO BAIRRO LTDA',
    responsavel: 'Marcos Prado',
    endereco: 'AV. DAS PALMEIRAS, 800 · ALDEOTA · FORTALEZA/CE',
    cep: '60150-160',
    telefone: '(85) 90000-0102',
    aprovado: true,
  },
  {
    chave: 'restaurante',
    email: 'restaurante',
    razaoSocial: 'RESTAURANTE SABOR DO SERTAO LTDA',
    responsavel: 'Joana Lima',
    endereco: 'RUA DO CAJUEIRO, 45 · BENFICA · FORTALEZA/CE',
    cep: '60020-180',
    telefone: '(85) 90000-0103',
    aprovado: true,
  },
  {
    chave: 'drogaria',
    email: 'drogaria',
    razaoSocial: 'DROGARIA SAUDE MAIS LTDA',
    responsavel: 'Paulo Rocha',
    endereco: 'RUA DAS ACACIAS, 300 · MESSEJANA · FORTALEZA/CE',
    cep: '60840-280',
    telefone: '(85) 90000-0104',
    aprovado: true,
  },
  {
    chave: 'mercadinho',
    email: 'mercadinho',
    razaoSocial: 'MERCADINHO ESQUINA FELIZ LTDA',
    responsavel: 'Sérgio Alves',
    endereco: 'RUA DO MERCADO, 10 · CENTRO · FORTALEZA/CE',
    cep: '60060-100',
    telefone: '(85) 90000-0105',
    aprovado: false,
  },
]

export const INSTITUICOES: InstituicaoDaDemonstracao[] = [
  {
    chave: 'maos',
    email: 'maos-que-alimentam',
    razaoSocial: 'ASSOCIACAO MAOS QUE ALIMENTAM',
    responsavel: 'Lúcia Ferreira',
    endereco: 'RUA DA ESPERANCA, 50 · PIRAMBU · FORTALEZA/CE',
    cep: '60310-030',
    frente: 'alimentacao',
    aprovada: true,
    necessidades: [
      {
        chave: 'maos-pao',
        descricao: 'Pão para o café da manhã',
        categoria: 'alimentos',
        quantidade: 200,
        unidade: 'pacotes',
        prioridade: 'alta',
      },
      {
        chave: 'maos-refeicoes',
        descricao: 'Refeições prontas para o jantar',
        categoria: 'alimentos',
        quantidade: 80,
        unidade: 'unidades',
        prioridade: 'alta',
      },
      {
        chave: 'maos-arroz',
        descricao: 'Arroz para o almoço',
        categoria: 'alimentos',
        quantidade: 300,
        unidade: 'kg',
        prioridade: 'media',
      },
      {
        chave: 'maos-leite',
        descricao: 'Leite em pó',
        categoria: 'alimentos',
        quantidade: 40,
        unidade: 'pacotes',
        prioridade: 'baixa',
        encerrada: true,
      },
    ],
  },
  {
    chave: 'vidanova',
    email: 'casa-vida-nova',
    razaoSocial: 'CASA DE APOIO VIDA NOVA',
    responsavel: 'Antônio Souza',
    endereco: 'RUA DO SOL, 210 · MONTESE · FORTALEZA/CE',
    cep: '60420-210',
    frente: 'assistencia_social',
    aprovada: true,
    necessidades: [
      {
        chave: 'vida-higiene',
        descricao: 'Kits de higiene para as famílias acolhidas',
        categoria: 'higiene',
        quantidade: 150,
        unidade: 'unidades',
        prioridade: 'alta',
      },
      {
        chave: 'vida-cestas',
        descricao: 'Alimentos para cestas básicas',
        categoria: 'alimentos',
        quantidade: 400,
        unidade: 'kg',
        prioridade: 'alta',
      },
      {
        chave: 'vida-limpeza',
        descricao: 'Material de limpeza da casa',
        categoria: 'limpeza',
        quantidade: 60,
        unidade: 'unidades',
        prioridade: 'baixa',
      },
    ],
  },
  {
    chave: 'sorriso',
    email: 'sorriso-solidario',
    razaoSocial: 'INSTITUTO SORRISO SOLIDARIO',
    responsavel: 'Helena Castro',
    endereco: 'RUA DAS FLORES, 99 · PARANGABA · FORTALEZA/CE',
    cep: '60720-100',
    frente: 'saude',
    responsavelTecnico: 'Helena Castro',
    registroNoConselho: 'CRF-CE 00000',
    aprovada: true,
    necessidades: [
      {
        chave: 'sorriso-higiene',
        descricao: 'Sabonete, creme dental e escova',
        categoria: 'higiene',
        quantidade: 300,
        unidade: 'unidades',
        prioridade: 'alta',
      },
      {
        chave: 'sorriso-limpeza',
        descricao: 'Álcool e desinfetante',
        categoria: 'limpeza',
        quantidade: 80,
        unidade: 'litros',
        prioridade: 'media',
        dataLimiteEmDias: 20,
      },
    ],
  },
  {
    chave: 'semear',
    email: 'projeto-semear',
    razaoSocial: 'PROJETO SEMEAR JUNTOS',
    responsavel: 'Fábio Nunes',
    endereco: 'RUA DA PAZ, 15 · JANGURUSSU · FORTALEZA/CE',
    cep: '60870-440',
    frente: 'alimentacao',
    aprovada: true,
    necessidades: [
      {
        chave: 'semear-graos',
        descricao: 'Arroz e feijão para a cozinha comunitária',
        categoria: 'alimentos',
        quantidade: 250,
        unidade: 'kg',
        prioridade: 'alta',
      },
      {
        chave: 'semear-biscoitos',
        descricao: 'Biscoitos para o lanche das crianças',
        categoria: 'alimentos',
        quantidade: 40,
        unidade: 'pacotes',
        prioridade: 'media',
      },
      {
        chave: 'semear-frutas',
        descricao: 'Frutas e verduras',
        categoria: 'alimentos',
        quantidade: 120,
        unidade: 'kg',
        prioridade: 'media',
        dataLimiteEmDias: 10,
      },
    ],
  },
  {
    chave: 'lar',
    email: 'lar-acolher',
    razaoSocial: 'LAR ACOLHER',
    responsavel: 'Rita Moura',
    endereco: 'RUA DO ABRIGO, 70 · BOM JARDIM · FORTALEZA/CE',
    cep: '60540-300',
    frente: 'assistencia_social',
    aprovada: false,
    necessidades: [],
  },
]

const ARROZ = item({ quantidade: 20, pesoDaUnidade: 5, comprimento: 30, largura: 15, altura: 8 })
const PAES = item({ quantidade: 30, pesoDaUnidade: 0.5, comprimento: 25, largura: 12, altura: 10 })

// Em ordem de data, para a equidade de cada proposta contar as anteriores, como no uso real
export const CONCLUIDAS: DoacaoConcluida[] = [
  {
    diasAtras: 80,
    chegada: 'retirada',
    doador: 'supermercado',
    necessidade: 'vida-cestas',
    produto: 'Arroz tipo 1, 5 kg',
    categoria: 'alimentos',
    itens: [ARROZ],
    atendido: 100,
  },
  {
    diasAtras: 72,
    chegada: 'entrega',
    doador: 'padaria',
    necessidade: 'maos-pao',
    produto: 'Pão de forma',
    categoria: 'alimentos',
    itens: [PAES],
    atendido: 30,
  },
  {
    diasAtras: 64,
    chegada: 'retirada',
    doador: 'drogaria',
    necessidade: 'sorriso-higiene',
    produto: 'Sabonetes e cremes dentais',
    categoria: 'higiene',
    itens: [item({ quantidade: 60, pesoDaUnidade: 0.15, comprimento: 10, largura: 5, altura: 4 })],
    atendido: 60,
  },
  {
    diasAtras: 55,
    chegada: 'entrega',
    doador: 'supermercado',
    necessidade: 'semear-graos',
    produto: 'Feijão carioca, 1 kg',
    categoria: 'alimentos',
    itens: [item({ quantidade: 15, pesoDaUnidade: 1, comprimento: 20, largura: 12, altura: 6 })],
    atendido: 15,
  },
  {
    diasAtras: 47,
    chegada: 'retirada',
    doador: 'restaurante',
    necessidade: 'maos-refeicoes',
    produto: 'Refeições do dia',
    categoria: 'alimentos',
    itens: [item({ quantidade: 25, pesoDaUnidade: 0.4, comprimento: 18, largura: 12, altura: 5 })],
    atendido: 25,
  },
  {
    diasAtras: 38,
    chegada: 'entrega',
    doador: 'supermercado',
    necessidade: 'vida-limpeza',
    produto: 'Detergente e água sanitária',
    categoria: 'limpeza',
    itens: [item({ quantidade: 24, pesoDaUnidade: 1, comprimento: 10, largura: 8, altura: 25 })],
    atendido: 24,
  },
  {
    diasAtras: 30,
    chegada: 'retirada',
    doador: 'padaria',
    necessidade: 'semear-biscoitos',
    produto: 'Biscoitos amanteigados',
    categoria: 'alimentos',
    itens: [item({ quantidade: 40, pesoDaUnidade: 0.2, comprimento: 15, largura: 8, altura: 5 })],
    atendido: 40,
  },
  {
    diasAtras: 21,
    chegada: 'entrega',
    doador: 'drogaria',
    necessidade: 'vida-higiene',
    produto: 'Kits de higiene',
    categoria: 'higiene',
    itens: [item({ quantidade: 30, pesoDaUnidade: 0.5, comprimento: 20, largura: 15, altura: 8 })],
    atendido: 30,
  },
  {
    diasAtras: 8,
    chegada: 'retirada',
    doador: 'supermercado',
    necessidade: 'maos-arroz',
    produto: 'Arroz parboilizado, 5 kg',
    categoria: 'alimentos',
    itens: [ARROZ],
    atendido: 100,
  },
  {
    diasAtras: 6,
    chegada: 'entrega',
    doador: 'drogaria',
    necessidade: 'sorriso-limpeza',
    produto: 'Álcool 70%, 1 litro',
    categoria: 'limpeza',
    itens: [item({ quantidade: 20, pesoDaUnidade: 1, comprimento: 10, largura: 10, altura: 25 })],
    atendido: 20,
  },
  {
    diasAtras: 3,
    chegada: 'retirada',
    doador: 'restaurante',
    necessidade: 'vida-cestas',
    produto: 'Feijão e farinha',
    categoria: 'alimentos',
    itens: [item({ quantidade: 30, pesoDaUnidade: 1, comprimento: 20, largura: 12, altura: 6 })],
    atendido: 30,
  },
]

// Para o roteiro: aceitar ao vivo e pedir a entrega
export const PENDENTES: DoacaoDaDemonstracao[] = [
  {
    doador: 'padaria',
    necessidade: 'maos-pao',
    produto: 'Pão de forma integral',
    categoria: 'alimentos',
    itens: [PAES],
    atendido: 30,
  },
  {
    doador: 'drogaria',
    necessidade: 'vida-higiene',
    produto: 'Kits de higiene (sabonete e creme dental)',
    categoria: 'higiene',
    itens: [item({ quantidade: 40, pesoDaUnidade: 0.5, comprimento: 20, largura: 15, altura: 8 })],
    atendido: 40,
  },
]

// Aceita, ainda sem a forma escolhida: a instituição vê a cotação da entrega
export const AGUARDANDO_A_ESCOLHA: DoacaoDaDemonstracao = {
  doador: 'supermercado',
  necessidade: 'semear-graos',
  produto: 'Arroz e feijão, 1 kg',
  categoria: 'alimentos',
  itens: [item({ quantidade: 30, pesoDaUnidade: 1, comprimento: 20, largura: 12, altura: 6 })],
  atendido: 30,
}

// Refrigerada: a retirada fica escolhida no aceite, com código e conversa
export const EM_RETIRADA: DoacaoDaDemonstracao = {
  doador: 'restaurante',
  necessidade: 'maos-refeicoes',
  produto: 'Marmitas congeladas',
  categoria: 'alimentos',
  itens: [
    item({
      quantidade: 20,
      pesoDaUnidade: 0.5,
      comprimento: 18,
      largura: 12,
      altura: 5,
      refrigerado: true,
    }),
  ],
  atendido: 20,
}

export const CONVERSA: { autor: 'instituicao' | 'doador'; texto: string }[] = [
  { autor: 'instituicao', texto: 'Bom dia! Podemos buscar amanhã entre 9h e 11h?' },
  { autor: 'doador', texto: 'Pode sim. É só mostrar o código no balcão.' },
  { autor: 'instituicao', texto: 'Combinado, obrigado!' },
]

// Sem proposta ainda: a rodada da conexão as propõe no minuto seguinte
export const DISPONIVEIS: Omit<DoacaoDaDemonstracao, 'necessidade' | 'atendido'>[] = [
  {
    doador: 'padaria',
    produto: 'Bolo de milho',
    categoria: 'alimentos',
    itens: [item({ quantidade: 10, pesoDaUnidade: 0.8, comprimento: 25, largura: 25, altura: 8 })],
  },
  {
    doador: 'supermercado',
    produto: 'Desinfetante, 2 litros',
    categoria: 'limpeza',
    itens: [item({ quantidade: 12, pesoDaUnidade: 2, comprimento: 12, largura: 10, altura: 30 })],
  },
]
