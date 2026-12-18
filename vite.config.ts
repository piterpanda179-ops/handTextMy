import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Keep recognition and language data on the same origin, even in development.
const ocrFiles = [
  'worker.min.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js',
  'rus.traineddata.gz',
  'eng.traineddata.gz',
].map((file) => {
  const folder = file.endsWith('gz')
    ? `@tesseract.js-data/${file.slice(0, 3)}/4.0.0_best_int`
    : file.startsWith('worker')
      ? 'tesseract.js/dist'
      : 'tesseract.js-core'
  return { file, content: readFileSync(`node_modules/${folder}/${file}`) }
})
const hash = createHash('sha256')
for (const { file, content } of ocrFiles) hash.update(file).update(content)
const ocrBase = `ocr/${hash.digest('hex').slice(0, 16)}`

const ocr = {
  name: 'local-ocr-assets',
  configureServer(server: import('vite').ViteDevServer) {
    const prefix = `${server.config.base}${ocrBase}/`
    server.middlewares.use((req, res, next) => {
      const path = req.url?.split('?')[0]
      if (!path?.startsWith(prefix)) return next()
      const asset = ocrFiles.find(({ file }) => file === path.slice(prefix.length))
      if (!asset) return next()
      res.setHeader('Content-Type', asset.file.endsWith('.js') ? 'text/javascript' : 'application/gzip')
      res.end(asset.content)
    })
  },
  generateBundle(this: import('rollup').PluginContext) {
    for (const { file, content } of ocrFiles) {
      this.emitFile({ type: 'asset', fileName: `${ocrBase}/${file}`, source: content })
    }
  },
}
export default defineConfig({
  base: process.env.HANDTEXT_BASE || '/',
  plugins: [react(), ocr],
  define: { __OCR_BASE__: JSON.stringify(ocrBase) },
  build: { target: 'es2022', license: { fileName: 'licenses.md' } },
  optimizeDeps: { exclude: ['pdfjs-dist'] },
})
