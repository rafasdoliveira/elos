import { Alerta, Moldura } from './Moldura'

// PENDENTE: texto definitivo dos termos de uso e da política de privacidade, que o dono providencia
// (SPEC-001, "Pendências de outros times"). Até lá, o aceite grava a versão "rascunho"
export function Termos() {
  return (
    <Moldura titulo="Termos de uso e política de privacidade">
      <Alerta tom="atencao" titulo="Texto provisório">
        A versão definitiva dos termos de uso e da política de privacidade (LGPD) está em
        preparação.
      </Alerta>
    </Moldura>
  )
}
