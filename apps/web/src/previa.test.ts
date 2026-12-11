import pagina from '../index.html?raw'

// O aplicativo de mensagens lê o HTML sem rodar JavaScript (SPEC-029)
const documento = new DOMParser().parseFromString(pagina, 'text/html')
const IMAGENS = Object.keys(import.meta.glob('../public/*.png'))

function conteudo(seletor: string): string | null | undefined {
  return documento.querySelector(`meta${seletor}`)?.getAttribute('content')
}

describe('Prévia do link (SPEC-029)', () => {
  it('CA-18 · a página traz o título, a descrição e a imagem da prévia', () => {
    // Arrange
    const descricao =
      'Doações de estabelecimentos para instituições sociais, com distribuição justa e anonimato entre as partes.'

    // Act
    const imagem = new URL(conteudo('[property="og:image"]') ?? 'ausente:')

    // Assert
    expect(conteudo('[property="og:title"]')).toBe('Elos · Conectamos quem tem a quem precisa')
    expect(conteudo('[name="description"]')).toBe(descricao)
    expect(conteudo('[property="og:description"]')).toBe(descricao)
    expect(conteudo('[name="twitter:card"]')).toBe('summary_large_image')
    expect(conteudo('[property="og:image:width"]')).toBe('1200')
    expect(conteudo('[property="og:image:height"]')).toBe('630')
    expect(imagem.origin).toBe('https://elos.amorlin.dev')
    expect(IMAGENS).toContain(`../public${imagem.pathname}`)
  })
})
