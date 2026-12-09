import { Injectable } from '@nestjs/common'

@Injectable()
export class Sorteio {
  // 0 nunca acontece e 100 sempre: o Math.random nunca chega a 1
  acontece(porcentagem: number): boolean {
    return Math.random() * 100 < porcentagem
  }
}
