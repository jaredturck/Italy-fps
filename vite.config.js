import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    fs: {
      // Original reference files stay outside the web application.
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/images/**'],
    },
  },
})
