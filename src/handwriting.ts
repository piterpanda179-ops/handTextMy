import { advance, glyph } from './pen'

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
] as const

type Font = Extract<(typeof hands)[number], { file: string }>
const assets = import.meta.glob<string>('./handwriting/*.woff2', {
  eager: true,
  query: '?url',
  import: 'default',
})
const loaded = new Map<number, Promise<void>>()
let measure: CanvasRenderingContext2D | undefined

export function handId(value: unknown) {
  return hands.find((hand) => hand.id === value)?.id ?? 1
}

export function loadHand(id: number) {
  const hand = hands[handId(id) - 1]
  if (!('file' in hand)) return Promise.resolve()
  let pending = loaded.get(hand.id)
  if (!pending) {
    const url = assets[`./handwriting/${hand.file}.woff2`]
    pending = new FontFace(`Handtext-${hand.id}`, `url("${url}")`)
      .load()
      .then((face) => {
        document.fonts.add(face)
      })
      .catch(() => {
        loaded.delete(hand.id)
        throw Error(`Не удалось загрузить шрифт ${hand.id}. Проверьте соединение и попробуйте снова.`)
      })
    loaded.set(hand.id, pending)
  }
  return pending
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
