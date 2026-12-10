import { HttpException, type HttpStatus } from '@nestjs/common'

// Só a mensagem desta exceção chega à resposta: as do Nest e do Express podem trazer detalhe técnico
// ou parte do corpo enviado
export class ErroDaApi extends HttpException {
  constructor(status: HttpStatus, mensagem: string) {
    super(mensagem, status)
  }
}
