import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // O .env fica na raiz do monorepo; só as variáveis VITE_* chegam ao navegador
  envDir: '../..',
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    rolldownOptions: {
      output: {
        // As bibliotecas mudam bem menos que o código do app: em arquivos à parte, o navegador as
        // mantém no cache entre as versões, e nenhum arquivo passa do limite de 500 kB do Vite
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'bibliotecas', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    // A api responde sem o prefixo /api, como atrás do nginx da borda (ADR-010)
    proxy: {
      '^/api/': {
        target: 'http://localhost:3000',
        rewrite: (caminho) => caminho.replace(/^\/api/, ''),
      },
    },
  },
})
