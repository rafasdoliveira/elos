import { Global, Module, type MiddlewareConsumer, type NestModule } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import cookieParser from 'cookie-parser'

import { GuardaDeOrigem } from './guarda-de-origem.js'
import { GuardaDeSessao } from './guarda-de-sessao.js'

// Vazio é o valor do .env.example: sem esta conferência a api subiria e todo login daria 500
export function segredoDoJwt(valor: string | undefined): string {
  if (!valor || valor.length < 32) {
    throw new Error('JWT_SEGREDO precisa ter pelo menos 32 caracteres (ver o .env.example).')
  }
  return valor
}

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: segredoDoJwt(config.get<string>('JWT_SEGREDO')),
        signOptions: { algorithm: 'HS256' },
      }),
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: GuardaDeOrigem },
    { provide: APP_GUARD, useClass: GuardaDeSessao },
  ],
  exports: [JwtModule],
})
export class SessaoModule implements NestModule {
  // Aqui, e não no main.ts, para os testes e2e (que montam o AppModule) lerem os cookies também
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(cookieParser()).forRoutes('*caminho')
  }
}
