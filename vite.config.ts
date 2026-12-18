import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'

// The OCR worker expects a single directory with exact language filenames.
const ocrFiles = new Map([
  ...['spa','eng'].map(code=>[code+'.traineddata.gz','@tesseract.js-data/'+code+'/4.0.0_best_int/'+code+'.traineddata.gz'] as const),
  ['Tesseract-LICENSE.txt','tesseract.js-core/LICENSE'] as const,
])
const readOcr=(path:string)=>readFileSync(resolve(__dirname,'node_modules',path))

export default defineConfig({
  plugins: [react(), {
    name: 'bookshelf-offline-ocr',
    configureServer(server) {
      server.middlewares.use((req,res,next)=>{
        for (const [file,path] of ocrFiles) if(req.url==='/ocr/'+file) {
          res.setHeader('Content-Type','application/octet-stream')
          res.end(readOcr(path))
          return
        }
        next()
      })
    },
    generateBundle(){
      for(const [file,path] of ocrFiles)
        this.emitFile({type:'asset',fileName:'ocr/'+file,source:readOcr(path)})
    },
  }, {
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
