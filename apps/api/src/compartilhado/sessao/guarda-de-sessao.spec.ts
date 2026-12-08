import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'

import { Perfis, Publica } from './decoradores.js'
import { GuardaDeSessao, type RequisicaoComSessao } from './guarda-de-sessao.js'

const jwt = new JwtService({ secret: 'segredo-dos-testes' })

@Publica()
class ControllerPublico {
  @Perfis('admin')
  soAdmin() {}
}

class Rotas {
  @Publica()
  publica() {}

  @Perfis('admin')
  soAdmin() {}

  comSessao() {}
}

function contexto(metodo: keyof Rotas, cookies: Record<string, string> = {}) {
  const requisicao = { cookies } as RequisicaoComSessao
  const ctx = {
    getHandler: () => Rotas.prototype[metodo],
    getClass: () => Rotas,
    switchToHttp: () => ({ getRequest: () => requisicao }),
  } as unknown as ExecutionContext
  return { ctx, requisicao }
}

function acesso(perfil: string, expiresIn: number = 900, segredo = 'segredo-dos-testes') {
  return new JwtService({ secret: segredo }).sign({ sub: 'conta-1', perfil }, { expiresIn })
}

describe('GuardaDeSessao', () => {
  const guarda = new GuardaDeSessao(jwt, new Reflector())

  it('deixa passar a rota pública sem cookie', async () => {
    // Arrange
    const { ctx } = contexto('publica')

    // Act
    const resultado = await guarda.canActivate(ctx)

    // Assert
    expect(resultado).toBe(true)
  })

  it('CA-14 · recusa com 401 a rota com sessão exigida sem o cookie acesso', async () => {
    // Arrange
    const { ctx } = contexto('comSessao')

    // Act
    const resultado = guarda.canActivate(ctx)

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-14 · recusa com 401 o JWT vencido', async () => {
    // Arrange
    const { ctx } = contexto('soAdmin', { acesso: acesso('admin', -10) })

    // Act
    const resultado = guarda.canActivate(ctx)

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-14 · recusa com 401 o JWT assinado com outro segredo', async () => {
    // Arrange
    const { ctx } = contexto('soAdmin', { acesso: acesso('admin', 900, 'outro-segredo') })

    // Act
    const resultado = guarda.canActivate(ctx)

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-14 · recusa com 403 o JWT válido de outro perfil', async () => {
    // Arrange
    const { ctx } = contexto('soAdmin', { acesso: acesso('empresa') })

    // Act
    const resultado = guarda.canActivate(ctx)

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(ForbiddenException)
  })

  it('CA-14 · exige o perfil da rota mesmo num controller marcado como público', async () => {
    // Arrange
    const ctx = {
      getHandler: () => Reflect.get(ControllerPublico.prototype, 'soAdmin') as unknown,
      getClass: () => ControllerPublico,
      switchToHttp: () => ({ getRequest: () => ({ cookies: {} }) }),
    } as unknown as ExecutionContext

    // Act
    const resultado = guarda.canActivate(ctx)

    // Assert
    await expect(resultado).rejects.toBeInstanceOf(UnauthorizedException)
  })

  it('CA-14 · deixa passar o perfil exigido e guarda a sessão na requisição', async () => {
    // Arrange
    const { ctx, requisicao } = contexto('soAdmin', { acesso: acesso('admin') })

    // Act
    await guarda.canActivate(ctx)

    // Assert
    expect(requisicao.sessao).toEqual({ contaId: 'conta-1', perfil: 'admin' })
  })
})
