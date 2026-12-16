import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react(), {
    name: 'bookshelf-production-csp',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'meta',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' blob:; img-src 'self' data: blob:; font-src 'self' data: blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-src 'self' blob:; media-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'"
        },
        injectTo: 'head-prepend'
      }]
    }
  }],
  base: './',
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html') }
    }
  },
  server: { host: '127.0.0.1', port: 5173, strictPort: true }
})