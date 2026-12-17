import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync } from 'node:fs'

// Keep recognition and language data on the same origin, even in development.
mkdirSync('public/ocr', { recursive: true })
for (const file of [
  'worker.min.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js',
  'rus.traineddata.gz',
  'eng.traineddata.gz',
]) {
  const folder = file.endsWith('gz')
    ? `@tesseract.js-data/${file.slice(0, 3)}/4.0.0_best_int`
    : file.startsWith('worker')
      ? 'tesseract.js/dist'
      : 'tesseract.js-core'
  copyFileSync(`node_modules/${folder}/${file}`, `public/ocr/${file}`)
}
export default defineConfig({
  plugins: [react()],
  build: { target: 'es2022', license: { fileName: 'licenses.md' } },
  optimizeDeps: { exclude: ['pdfjs-dist'] },
})
