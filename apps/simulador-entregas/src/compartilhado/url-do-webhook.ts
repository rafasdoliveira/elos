import type { ConfigService } from '@nestjs/config'

// Onde o serviço de entregas recebe os avisos (SPEC-023)
export function urlDoWebhook(config: ConfigService): URL {
  return new URL('/provedor/eventos', config.getOrThrow<string>('ENTREGAS_URL'))
}
