import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// O servidor do simulador serve o painel em /painel e a API dele em /operador, no mesmo endereço,
// para o cookie da sessão valer (SPEC-024, ADR-022)
export default defineConfig({
  base: '/painel/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  build: {
    rolldownOptions: {
      output: {
        // Como no web: as bibliotecas em arquivos à parte, para nenhum passar do limite de 500 kB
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
    port: 5174,
    proxy: { '/operador': 'http://localhost:3002' },
  },
})
