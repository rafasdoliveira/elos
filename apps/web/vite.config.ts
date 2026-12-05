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
})
