import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/evidence-flow/' : '/',
  plugins: [tailwindcss(), react()],
  server: {
    fs: {
      allow: [
        path.resolve(__dirname, '..')
      ]
    }
  }
})
