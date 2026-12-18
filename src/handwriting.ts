import { advance, glyph } from './pen'
import { drawStrokeHand, planHand, type HandModel } from './handwriting/strokes'

export const hands = [
  { id: 1, name: 'Исходный векторный почерк' },
  { id: 2, name: 'Marck Script', file: 'marck-script', size: 63 },
  { id: 3, name: 'Bad Script', file: 'bad-script', size: 62 },
  { id: 4, name: 'Comforter', file: 'comforter', size: 70 },
  { id: 5, name: 'Pangolin', file: 'pangolin', size: 54 },
  { id: 6, name: 'Pacifico', file: 'pacifico', size: 57 },
  { id: 7, name: 'Caveat', file: 'caveat', size: 66 },
  { id: 8, name: 'Neucha', file: 'neucha', size: 56 },
  { id: 9, name: 'Shantell Sans', file: 'shantell-sans', size: 50 },
  { id: 10, name: 'Underdog', file: 'underdog', size: 58 },
  { id: 11, name: 'Аккуратный', model: 'hand-11' },
  { id: 12, name: 'Плотный', model: 'hand-12' },
  { id: 13, name: 'Быстрый', model: 'hand-13' },
  { id: 14, name: 'Лекционный', model: 'hand-14' },
  { id: 15, name: 'Узкий', model: 'hand-15' },
  { id: 16, name: 'Короткий штрих', model: 'hand-16' },
  { id: 17, name: 'Размашистый', model: 'hand-17' },
  { id: 18, name: 'Полупечатный', model: 'hand-18' },
  { id: 22, name: 'Повседневный', model: 'hand-22' },
  { id: 23, name: 'Лёгкий', model: 'hand-23' },
  { id: 24, name: 'Угловатый', model: 'hand-24' },
] as const

type Font = Extract<(typeof hands)[number], { file: string }>
const assets = import.meta.glob<string>('./handwriting/*.woff2', {
  eager: true,
  query: '?url',
  import: 'default',
})
const loaded = new Map<number, Promise<void>>()
const models = new Map<number, HandModel>()
const modelAssets = import.meta.glob<string>('./handwriting/models/*.json', {
  eager: true,
  query: '?url',
  import: 'default',
})
let measure: CanvasRenderingContext2D | undefined

export function handId(value: unknown) {
  return hands.find((hand) => hand.id === value)?.id ?? 1
}

export const isStrokeHand = (id: number) => hands.some((hand) => hand.id === id && 'model' in hand)

export function loadHand(id: number) {
  const hand = hands.find((entry) => entry.id === id) ?? hands[0]
  if (!('file' in hand) && !('model' in hand)) return Promise.resolve()
  let pending = loaded.get(hand.id)
  if (!pending) {
    pending = (
      'model' in hand
        ? fetch(modelAssets[`./handwriting/models/${hand.model}.json`]).then(async (response) => {
            if (!response.ok) throw Error(response.statusText)
            models.set(hand.id, await response.json())
          })
        : new FontFace(`Handtext-${hand.id}`, `url("${assets[`./handwriting/${hand.file}.woff2`]}")`)
            .load()
            .then((face) => {
              document.fonts.add(face)
            })
    ).catch(() => {
      loaded.delete(hand.id)
      throw Error(`Не удалось загрузить почерк № ${hand.id}. Проверьте соединение и попробуйте снова.`)
    })
    loaded.set(hand.id, pending)
  }
  return pending
}

export function shapeHand(
  id: number,
  text: string,
  tracking: number,
  seed: number,
  natural: number,
  joins: boolean,
) {
  const model = models.get(id)
  return model && planHand(model, text, tracking, seed, natural, joins)
}

export function drawStrokeExample(canvas: HTMLCanvasElement, id: number, text: string) {
  const c = canvas.getContext('2d')!
  const words = text.trim().split(/\s+/).filter(Boolean)
  const plans = words.map((word, i) => shapeHand(id, word, 0, i + 11, 75, true))
  const width = plans.reduce((total, plan) => total + (plan?.width ?? 0) + 17, 0)
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.save()
  c.translate(8, 4)
  const scale = Math.min((canvas.width - 16) / Math.max(1, width), (canvas.height - 8) / 77)
  c.scale(scale, scale)
  c.strokeStyle = c.fillStyle = '#254285'
  c.lineCap = c.lineJoin = 'round'
  for (const [i, plan] of plans.entries()) {
    if (!plan) continue
    drawStrokeHand(c, plan, {
      seed: i + 11,
      weight: 3.2,
      natural: 0.75,
      movement: 1,
      flow: true,
      variation: true,
      joins: true,
      pen: 'ballpoint',
    })
    c.translate(plan.width + 17, 0)
  }
  c.restore()
}

function useFont(context: CanvasRenderingContext2D, hand: Font, tracking: number) {
  context.font = `${hand.size}px Handtext-${hand.id}, cursive, serif`
  context.letterSpacing = `${tracking}px`
}

export function measureHand(text: string, id: number, tracking: number) {
  const hand = hands[id - 1]
  if (!hand || !('file' in hand)) return 0
  measure ??= document.createElement('canvas').getContext('2d')!
  useFont(measure, hand, tracking)
  return measure.measureText(text).width
}

export function drawHand(
  context: CanvasRenderingContext2D,
  text: string,
  id: number,
  tracking: number,
  weight: number,
) {
  const hand = hands[id - 1]
  if (!hand || !('file' in hand)) return 0
  useFont(context, hand, tracking)
  context.fillText(text, 0, 50)
  context.lineWidth = weight * 0.29
  context.strokeText(text, 0, 50)
  return context.measureText(text).width
}

export function drawOriginalExample(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d')!
  context.scale(0.52, 0.52)
  context.translate(18, 4)
  context.strokeStyle = context.fillStyle = '#254285'
  context.lineCap = context.lineJoin = 'round'
  for (const char of 'Привет, как дела?') {
    glyph(context, char, 3.2)
    context.translate(char === ' ' ? 22 : advance(char), 0)
  }
}
