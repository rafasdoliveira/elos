import { version } from '../../../package.json'

// A homologação sobe a cada merge com a tag do commit (sha-*), antes de existir um número para ele:
// junto, vai o número do último lançamento, que é o do package.json (#311)
export function versaoParaMostrar(versaoNoAr: string, doPacote = version): string {
  const commit = /^sha-([0-9a-f]+)$/.exec(versaoNoAr)?.[1]
  return commit ? `${doPacote} · ${commit}` : versaoNoAr
}
