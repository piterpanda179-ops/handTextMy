import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const base = process.argv[2] || '/'
const html = readFileSync('dist/index.html', 'utf8')
for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  assert.ok(url.startsWith(base), `Unprefixed resource: ${url}`)
  assert.ok(statSync(join('dist', url.slice(base.length))).isFile(), url)
}
assert.ok(html.includes(`${base}pen.svg`))
const ocrRoot = 'dist/ocr'
const folders = readdirSync(ocrRoot)
assert.equal(folders.length, 1, 'Expected exactly one version of OCR assets')
assert.match(folders[0], /^[0-9a-f]{16}$/)
for (const file of [
  'worker.min.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js',
  'rus.traineddata.gz',
  'eng.traineddata.gz',
]) {
  assert.ok(statSync(join(ocrRoot, folders[0], file)).size > 0, file)
}
assert.ok(
  readdirSync('dist/assets').some((file) => file.startsWith('pdf.worker.min-') && file.endsWith('.mjs')),
)
const alphabet = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
const assets = readdirSync('dist/assets')
const handwriting = readFileSync('src/handwriting.ts', 'utf8')
const registrations = [...handwriting.matchAll(/\{ id: (\d+), name: '[^']+', model: 'hand-(\d+)' \}/g)]
assert.ok(registrations.length >= 3, 'Expected handwriting models')
for (const [, id, assetId] of registrations) {
  assert.equal(id, assetId)
  const model = assets.find((name) => name.startsWith(`hand-${id}-`) && name.endsWith('.json'))
  assert.ok(model, `Missing handwriting model ${id}`)
  assert.ok(
    assets.some((name) => name.startsWith(`hand-${id}-`) && name.endsWith('.webp')),
    `Missing preview ${id}`,
  )
  const { glyphs, words } = JSON.parse(readFileSync(join('dist/assets', model), 'utf8'))
  for (const char of `${alphabet}${alphabet.toUpperCase()}0123456789`) {
    assert.ok(glyphs[char]?.length, `Model ${id} is missing ${char}`)
  }
  for (const char of 'аеимнолпрст') {
    const variants = new Set(glyphs[char].map((sample) => JSON.stringify(sample)))
    assert.ok(variants.size >= 2, `Model ${id} needs independent samples for ${char}`)
  }
  for (const variants of [...Object.values(glyphs), ...Object.values(words)]) {
    for (const [advance, strokes] of variants) {
      assert.ok(Number.isFinite(advance) && advance > 0)
      assert.ok(strokes.length)
      for (const stroke of strokes) {
        assert.ok(stroke.length >= 2 && stroke.length % 2 === 0 && stroke.every(Number.isFinite))
      }
    }
  }
}
console.log(`Static build verified under ${base}`)
