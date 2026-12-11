import { useSaude } from './consultas'
import { versaoParaMostrar } from './formato'

// A versão da imagem no ar (X.Y.Z em produção, sha-* em homologação). Sem resposta, a linha some:
// a tela de entrar não pode depender da versão para funcionar (#307)
export function VersaoDoSistema() {
  const saude = useSaude()
  if (!saude.isSuccess) return null
  return (
    <p className="text-muted-foreground text-xs">Versão {versaoParaMostrar(saude.data.versao)}</p>
  )
}
