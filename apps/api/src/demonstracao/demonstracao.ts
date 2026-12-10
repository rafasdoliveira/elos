import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'

import { AppModule } from '../app.module.js'
import { listaDasContas } from './lista.js'
import { conferirAmbiente, DOMINIO_DA_DEMONSTRACAO } from './protecao.js'
import { semear } from './semear.js'

// Dados de demonstração (#213), dentro do container da api; como rodar em docs/agentes/infra.md.
// Apaga e recria só as contas @demonstracao.elos.test; recusa produção
async function executar() {
  const { senha } = conferirAmbiente(process.env)
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true })
  app.useLogger(app.get(Logger))
  try {
    const resumo = await semear(app, senha)
    // Saída para quem roda o comando, fora do log da api
    process.stdout.write(
      `\nDados de demonstração prontos: ${resumo.contas} contas (${DOMINIO_DA_DEMONSTRACAO}), ` +
        `${resumo.ofertas} ofertas, ${resumo.concluidas} doações concluídas e ` +
        `${resumo.propostasPendentes} propostas aguardando resposta.\n\n${listaDasContas()}\n`,
    )
  } finally {
    await app.close()
  }
}

await executar()
