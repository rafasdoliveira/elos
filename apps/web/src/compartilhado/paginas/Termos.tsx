// Versão em compartilhado/termos.ts da api (VERSAO_DOS_TERMOS): mudança de texto muda a versão
const ATUALIZADO_EM = '10 de dezembro de 2026'

const SECOES: { titulo: string; paragrafos: string[] }[] = [
  {
    titulo: '1. O que é o Elos',
    paragrafos: [
      'O Elos é uma plataforma que conecta estabelecimentos comerciais que têm produtos para doar (doadores) a ONGs e instituições de trabalho social (instituições), nas frentes de alimentação, saúde e assistência social.',
      'O Elos é um projeto acadêmico da pós-graduação em Engenharia de Software com foco em DevOps da Unifor. Não cobra pelo uso, não intermedeia pagamentos entre as partes e não é parte das doações.',
    ],
  },
  {
    titulo: '2. Cadastro e aprovação',
    paragrafos: [
      'Só usa a plataforma quem tem CNPJ ativo, conferido na BrasilAPI, e cadastro aprovado pela equipe do Elos. Quem se cadastra declara que os dados informados são verdadeiros e que tem poderes para representar o estabelecimento ou a instituição.',
      'O acesso é pessoal, por e-mail e senha. Guarde a senha em segredo; a equipe do Elos nunca a pede.',
    ],
  },
  {
    titulo: '3. Anonimato entre as partes',
    paragrafos: [
      'O doador nunca sabe para qual instituição a doação foi, e a instituição nunca sabe de qual doador ela veio. Nome, CNPJ, endereço e contatos de uma parte não aparecem para a outra em telas, e-mails ou mensagens.',
      'A conexão entre oferta e necessidade é feita pela plataforma, por pontuação (prioridade, urgência, proximidade e equidade), e não por escolha do doador.',
      'As mensagens entre as partes mostram só "Doador" e "Instituição" e bloqueiam telefone, e-mail, CNPJ e links. Mensagens que tentem identificar a outra parte ou que sejam ofensivas podem ser denunciadas e analisadas pela equipe do Elos.',
    ],
  },
  {
    titulo: '4. Responsabilidades',
    paragrafos: [
      'O doador responde pela qualidade, pela validade e pelas condições dos produtos que oferece, e informa tudo isso com fidelidade. Medicamentos ficam bloqueados na plataforma.',
      'A instituição responde pelo uso dos produtos recebidos na sua finalidade social e pela confirmação da retirada ou da entrega.',
      'Na entrega, o transporte é feito por uma plataforma de entrega, paga pela instituição. Nesta versão, a plataforma de entrega é simulada: nenhum entregador real é chamado e nenhum valor é cobrado.',
    ],
  },
  {
    titulo: '5. Dados que tratamos',
    paragrafos: [
      'Do estabelecimento ou da instituição: CNPJ, razão social, natureza jurídica, endereço, frente de atuação e, na saúde, o responsável técnico. Da pessoa que faz o cadastro: nome, e-mail de acesso e a senha, guardada só como hash (argon2id). Do uso: ofertas, necessidades, propostas, mensagens entre as partes e a data e a versão do aceite destes termos.',
      'Não coletamos dados das pessoas atendidas pelas instituições.',
    ],
  },
  {
    titulo: '6. Para que usamos os dados',
    paragrafos: [
      'Para conferir o cadastro, conectar ofertas a necessidades, avisar por e-mail sobre o cadastro, as propostas e as doações, combinar a retirada ou a entrega e mostrar o impacto das doações em números totais, sem identificar ninguém.',
      'A base legal é a execução do serviço que a pessoa pediu ao se cadastrar e o legítimo interesse em manter a plataforma segura (LGPD, art. 7º, V e IX).',
    ],
  },
  {
    titulo: '7. Com quem os dados são compartilhados',
    paragrafos: [
      'BrasilAPI, para consultar o CNPJ. Resend, para enviar os e-mails. Na entrega, o serviço de entregas recebe, depois do aceite, só os endereços e um contato de cada ponto, nunca nomes nem CNPJ; esses dados são apagados do provedor 30 dias depois do fim da entrega.',
      'Não vendemos nem cedemos dados a terceiros para outros fins.',
    ],
  },
  {
    titulo: '8. Segurança e registros',
    paragrafos: [
      'O acesso é por conexão cifrada (HTTPS), e a sessão fica num cookie protegido, que o navegador não expõe a scripts. Os registros técnicos (logs e métricas) não levam nome, CNPJ, e-mail, endereço nem senha, e ficam guardados por 30 dias. As cópias de segurança do banco são cifradas.',
    ],
  },
  {
    titulo: '9. Seus direitos',
    paragrafos: [
      'Como titular, você pode pedir confirmação do tratamento, acesso, correção, anonimização ou eliminação dos seus dados, e revogar o consentimento, nos termos do art. 18 da LGPD. O pedido é feito à equipe do Elos pelo e-mail de contato da plataforma.',
    ],
  },
  {
    titulo: '10. Mudanças nestes termos',
    paragrafos: [
      'Quando estes termos mudarem, a versão nova é publicada nesta página, com a data. Cada cadastro guarda a data e a versão dos termos que aceitou.',
    ],
  },
]

export function Termos() {
  return (
    <article className="w-full max-w-2xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">
          Termos de uso e política de privacidade
        </h1>
        <p className="text-muted-foreground text-sm">Atualizado em {ATUALIZADO_EM}</p>
      </header>
      {SECOES.map((secao) => (
        <section key={secao.titulo} className="space-y-2">
          <h2 className="text-lg font-semibold">{secao.titulo}</h2>
          {secao.paragrafos.map((paragrafo) => (
            <p key={paragrafo.slice(0, 40)} className="text-sm leading-relaxed">
              {paragrafo}
            </p>
          ))}
        </section>
      ))}
    </article>
  )
}
