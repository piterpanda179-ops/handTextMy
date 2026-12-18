import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const { planHand } = await server.ssrLoadModule('/src/handwriting/strokes.ts')
  const { hands } = await server.ssrLoadModule('/src/handwriting.ts')
  const { defaults, readBackup } = await server.ssrLoadModule('/src/model.ts')
  const plans = []
  for (const { id, model: name } of hands.filter((hand) => hand.model)) {
    const model = JSON.parse(readFileSync(`src/handwriting/models/${name}.json`, 'utf8'))
    const shape = (word, seed, natural = 75, joins = true) => planHand(model, word, 0, seed, natural, joins)
    const baseline = shape('Молоко', 11)
    assert.deepEqual(baseline, shape('Молоко', 11))
    assert.ok(baseline.parts.every((part) => part.sample?.[1].length))
    assert.ok(baseline.width > 0)
    const shapes = new Set(Array.from({ length: 16 }, (_, seed) => JSON.stringify(shape('молоко', seed))))
    assert.ok(shapes.size >= 5, `Model ${id} does not select independent recorded samples`)
    assert.deepEqual(shape('молоко', 1, 0), shape('молоко', 2, 0))
    if (model.words['ещё']) assert.equal(shape('ещё', 11).parts.length, 1)
    assert.equal(shape('ещё', 11, 75, false).parts.length, 3)
    assert.deepEqual(shape('ё', 11), shape('е\u0308', 11))
    for (const char of '0123456789№%«»[]{}≤≥≈√∞→') {
      assert.ok(shape(char, 11).width > 0)
    }
    plans.push(JSON.stringify(baseline))
  }
  assert.equal(new Set(plans).size, plans.length, 'Every model must have a distinct set of strokes')

  const { hand, natural, joins, instrument, ...oldSettings } = defaults
  const old = readBackup(
    JSON.stringify({
      title: 'Конспект',
      body: { type: 'doc' },
      sketches: [],
      s: { ...oldSettings, documentText: 'not a preference' },
    }),
  )
  assert.equal(old.s.hand, 1)
  assert.equal(old.s.natural, natural)
  assert.equal(old.s.joins, joins)
  assert.equal(old.s.instrument, instrument)
  assert.ok(!Object.hasOwn(old.s, 'documentText'))
  console.log('Handwriting geometry, alternate strokes, joins, and older JSON verified')
} finally {
  await server.close()
}
