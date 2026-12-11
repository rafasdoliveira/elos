import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { ScheduleModule } from '@nestjs/schedule'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'

import { CnpjModule } from './compartilhado/cnpj/cnpj.module.js'
import { EmailModule } from './compartilhado/email/email.module.js'
import { LogsModule } from './compartilhado/logs/logs.module.js'
import { PrismaModule } from './compartilhado/prisma/prisma.module.js'
import { SessaoModule } from './compartilhado/sessao/sessao.module.js'
import { AdminsModule } from './modulos/admins/admins.module.js'
import { AdministracaoModule } from './modulos/administracao/administracao.module.js'
import { AuthModule } from './modulos/auth/auth.module.js'
import { CadastrosModule } from './modulos/cadastros/cadastros.module.js'
import { ConexoesModule } from './modulos/conexoes/conexoes.module.js'
import { ImpactoModule } from './modulos/impacto/impacto.module.js'
import { InstituicoesModule } from './modulos/instituicoes/instituicoes.module.js'
import { MensagensModule } from './modulos/mensagens/mensagens.module.js'
import { NecessidadesModule } from './modulos/necessidades/necessidades.module.js'
import { OfertasModule } from './modulos/ofertas/ofertas.module.js'
import { DenunciasModule } from './modulos/denuncias/denuncias.module.js'
import { DoadoresModule } from './modulos/doadores/doadores.module.js'
import { PontuacaoModule } from './modulos/pontuacao/pontuacao.module.js'
import { SaudeModule } from './modulos/saude/saude.module.js'

@Module({
  imports: [
    // O .env fica na raiz do monorepo; no CI e em produção as variáveis vêm do ambiente
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env'] }),
    LogsModule,
    PrismaModule,
    EmailModule,
    SessaoModule,
    CnpjModule,
    ScheduleModule.forRoot(),
    // Limite geral por IP; as rotas de cadastro, consulta do CNPJ, login e links têm o próprio (ADR-012)
    ThrottlerModule.forRoot([{ ttl: 60 * 1000, limit: 120 }]),
    SaudeModule,
    AuthModule,
    AdminsModule,
    AdministracaoModule,
    DenunciasModule,
    DoadoresModule,
    CadastrosModule,
    InstituicoesModule,
    NecessidadesModule,
    OfertasModule,
    MensagensModule,
    ImpactoModule,
    PontuacaoModule,
    ConexoesModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
