import { advance, glyph } from '../pen'

type Point = [number, number]
type Sample = [advance: number, strokes: number[][]]
export type HandModel = { glyphs: Record<string, Sample[]>; words: Record<string, Sample[]> }
export type HandPlan = { parts: { x: number; sample?: Sample; char?: string }[]; width: number }
type Pen = 'ballpoint' | 'gel' | 'fineliner' | 'fountain' | 'pencil'
export const instruments: Record<Pen, string> = {
  ballpoint: 'Шариковая ручка',
  gel: 'Гелевая ручка',
  fineliner: 'Капиллярная ручка',
  fountain: 'Перьевая ручка',
  pencil: 'Карандаш',
}

// Use the writer's own shapes when Latin and Cyrillic have the same written form.
const shared: Record<string, string> = {
  A: 'А',
  B: 'В',
  C: 'С',
  E: 'Е',
  H: 'Н',
  K: 'К',
  M: 'М',
  O: 'О',
  P: 'Р',
  X: 'Х',
  a: 'а',
  c: 'с',
  e: 'е',
  o: 'о',
  x: 'х',
  y: 'у',
}
const extra: Record<string, Sample> = {
  T: [37, [[2, -40, 15, -44, 35, -43], [23, -43, 19, -24, 13, -2, 8, 0]]],
  '[': [18, [[13, -48, 5, -47, 4, 5, 13, 5]]],
  ']': [18, [[4, -48, 13, -48, 14, 5, 4, 6]]],
  '{': [21, [[17, -50, 10, -46, 10, -30, 3, -23, 9, -19, 9, -2, 16, 5]]],
  '}': [21, [[3, -50, 10, -46, 10, -30, 17, -23, 11, -19, 11, -2, 4, 5]]],
  '\\': [27, [[2, -46, 24, 2]]],
  '&': [35, [[31, -3, 11, -30, 12, -40, 22, -43, 26, -36, 22, -30, 5, -18, 3, -8, 12, 0, 23, -2, 32, -18]]],
  '@': [
    49,
    [
      [
        35, -30, 26, -35, 16, -29, 13, -17, 21, -12, 31, -22, 35, -32, 32, -12, 42, -17, 46, -32, 40, -45, 27,
        -50, 12, -44, 4, -33, 3, -18, 7, -8, 18, -2, 35, -3,
      ],
    ],
  ],
  '<': [28, [[24, -35, 4, -23, 24, -12]]],
  '>': [28, [[4, -35, 24, -23, 4, -12]]],
  '≤': [
    28,
    [
      [24, -40, 4, -29, 24, -19],
      [4, -12, 24, -13],
    ],
  ],
  '≥': [
    28,
    [
      [4, -40, 24, -29, 4, -19],
      [4, -12, 24, -13],
    ],
  ],
  '≠': [
    32,
    [
      [3, -29, 29, -30],
      [3, -18, 29, -19],
      [22, -38, 11, -10],
    ],
  ],
  '≈': [
    34,
    [
      [3, -25, 10, -30, 22, -26, 31, -30],
      [3, -16, 11, -21, 22, -17, 31, -21],
    ],
  ],
  '±': [
    32,
    [
      [3, -29, 29, -29],
      [17, -41, 15, -18],
      [3, -11, 29, -12],
    ],
  ],
  '÷': [
    32,
    [
      [3, -25, 29, -25],
      [16, -34],
      [16, -15],
    ],
  ],
  '√': [36, [[2, -19, 9, -22, 16, 0, 25, -47, 34, -48]]],
  '∞': [
    46,
    [[3, -20, 8, -30, 17, -30, 30, -15, 40, -14, 44, -23, 39, -30, 30, -30, 16, -15, 8, -14, 3, -20]],
  ],
  '∑': [34, [[30, -48, 4, -47, 23, -25, 4, 0, 31, 0]]],
  '∫': [23, [[22, -49, 17, -52, 12, -46, 9, -13, 6, 3, 1, 4]]],
  π: [
    34,
    [
      [3, -28, 30, -29],
      [11, -28, 8, -2],
      [23, -28, 24, -5, 31, -3],
    ],
  ],
  '°': [19, [[15, -46, 9, -49, 4, -45, 4, -39, 10, -37, 15, -41, 15, -46]]],
  '₽': [
    33,
    [
      [10, 0, 11, -43, 23, -43, 30, -37, 29, -29, 22, -25, 4, -25],
      [3, -15, 27, -16],
    ],
  ],
  $: [
    30,
    [
      [26, -38, 16, -43, 6, -36, 5, -28, 23, -20, 25, -12, 16, -5, 5, -9],
      [17, -49, 13, 1],
    ],
  ],
  '€': [
    32,
    [
      [29, -42, 21, -47, 11, -40, 7, -23, 9, -8, 20, -2, 28, -9],
      [3, -29, 24, -30],
      [2, -21, 22, -22],
    ],
  ],
  '→': [
    42,
    [
      [3, -23, 39, -23],
      [26, -35, 39, -23, 26, -12],
    ],
  ],
  '←': [
    42,
    [
      [39, -23, 3, -23],
      [16, -35, 3, -23, 16, -12],
    ],
  ],
  '↑': [
    27,
    [
      [14, -2, 14, -39],
      [3, -25, 14, -39, 24, -25],
    ],
  ],
  '↓': [
    27,
    [
      [14, -39, 14, -2],
      [3, -16, 14, -2, 24, -16],
    ],
  ],
  '²': [21, [[3, -40, 8, -48, 15, -48, 18, -43, 12, -36, 3, -29, 19, -29]]],
  '³': [21, [[4, -47, 17, -47, 10, -40, 17, -38, 18, -33, 11, -28, 3, -31]]],
}

export function handRandom(seed: number, text: string) {
  for (const char of text) seed = Math.imul(seed ^ char.codePointAt(0)!, 16777619)
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function planHand(
  model: HandModel,
  text: string,
  tracking: number,
  seed: number,
  variation: number,
  joinsEnabled: boolean,
) {
  const normalized = text.normalize('NFC')
  const random = handRandom(seed, normalized)
  const plan: HandPlan = { parts: [], width: 0 }
  const choice = (samples: Sample[], position = 0) => {
    const draw = random()
    // The first example dominates at low naturalness. The middle and final forms
    // rotate the remaining sample order without changing each author's geometry.
    if (draw * 100 >= variation || samples.length === 1) return samples[0]
    const alternatives = samples.length - 1
    return samples[1 + ((Math.floor(random() * alternatives) + position) % alternatives)]
  }

  for (const token of normalized.match(/\p{L}+|[^\p{L}]/gu) ?? []) {
    const handwrittenWord =
      joinsEnabled && tracking >= -1 && tracking <= 1 && Object.hasOwn(model.words, token)
        ? model.words[token]
        : undefined
    if (handwrittenWord?.length) {
      const sample = choice(handwrittenWord)
      plan.parts.push({ x: plan.width, sample })
      plan.width += sample[0] + tracking * Array.from(token).length
      continue
    }
    const chars = Array.from(token)
    for (const [i, char] of chars.entries()) {
      const variants = model.glyphs[char] ?? model.glyphs[shared[char] ?? '']
      const sample = variants ? choice(variants, i === 0 ? 0 : i === chars.length - 1 ? 1 : 2) : extra[char]
      plan.parts.push({ x: plan.width, sample, char })
      plan.width += Math.max(5, (sample?.[0] ?? advance(char)) + tracking)
    }
  }
  return plan
}

function point(stroke: number[], index: number): Point {
  return [stroke[index], stroke[index + 1]]
}

const cache = new WeakMap<number[], { path: Path2D; down: Path2D }>()
function paths(stroke: number[]) {
  const saved = cache.get(stroke)
  if (saved) return saved
  const path = new Path2D()
  const down = new Path2D()
  path.moveTo(stroke[0], stroke[1])
  if (stroke.length === 2) path.lineTo(stroke[0] + 0.15, stroke[1])
  let previous = point(stroke, 0)
  for (let i = 2; i < stroke.length; i += 2) {
    const [x, y] = point(stroke, i)
    const [nx, ny] = i + 2 < stroke.length ? point(stroke, i + 2) : [x, y]
    const end: Point = [(x + nx) / 2, (y + ny) / 2]
    path.quadraticCurveTo(x, y, ...end)
    if (end[1] - previous[1] > Math.abs(end[0] - previous[0]) * 0.35 + 0.65) {
      down.moveTo(...previous)
      down.quadraticCurveTo(x, y, ...end)
    }
    previous = end
  }
  const result = { path, down }
  cache.set(stroke, result)
  return result
}

const joins = 'аеийлмнпстцшщьяuimn'
const arrivals = 'агдежийлмнокпстхцчшщыьэюяuimn'
const penStyle: Record<Pen, [width: number, alpha: number, pressure: number]> = {
  ballpoint: [0.83, 0.94, 0.44],
  gel: [1.1, 1, 0.28],
  fineliner: [0.75, 0.98, 0.12],
  fountain: [0.79, 0.98, 0.92],
  pencil: [0.96, 0.66, 0.35],
}

export function drawStrokeHand(
  c: CanvasRenderingContext2D,
  plan: HandPlan,
  options: {
    seed: number
    weight: number
    natural: number
    movement: number
    flow: boolean
    variation: boolean
    joins: boolean
    pen: Pen
  },
) {
  const random = handRandom(options.seed, 'ink')
  const [width, alpha, pressure] = penStyle[options.pen]
  const weight = options.weight * width
  const base = (random() - 0.5) * options.natural * options.movement * 3.6
  const height = options.variation ? 1 + (random() - 0.5) * options.natural * 0.09 : 1
  let exit: Point | undefined
  c.save()
  c.translate(0, 50 + base)
  c.scale(1, height)
  for (const { x, sample, char } of plan.parts) {
    if (!sample) {
      c.save()
      c.translate(x, -50)
      glyph(c, char!, weight)
      c.restore()
      exit = undefined
      continue
    }
    const strokes = sample[1]
    const entry = point(strokes[0], 0)
    if (options.joins && exit && char && arrivals.includes(char)) {
      const endX = x + entry[0],
        dx = endX - exit[0],
        dy = entry[1] - exit[1]
      if (dx > 2 && dx < 17 && Math.abs(dy) < 16) {
        c.globalAlpha = alpha * 0.87
        c.lineWidth = weight * 0.75
        c.beginPath()
        c.moveTo(...exit)
        c.bezierCurveTo(exit[0] + dx * 0.45, exit[1] + 1, endX - dx * 0.35, entry[1] + 2, endX, entry[1])
        c.stroke()
      }
    }
    c.save()
    c.translate(x, 0)
    for (const stroke of strokes) {
      const { path, down } = paths(stroke)
      const natural = options.flow ? 1 + (random() - 0.5) * 0.21 * options.natural : 1
      c.globalAlpha = alpha * Math.min(1, natural)
      c.lineWidth = weight * natural
      c.stroke(path)
      if (options.flow) {
        c.lineWidth += pressure * weight * 0.58
        c.stroke(down)
      }
    }
    c.restore()
    const last = strokes.at(-1)!
    const [endX, endY] = point(last, last.length - 2)
    exit =
      options.joins && char && joins.includes(char) && endX >= sample[0] * 0.56 && endY >= -23 && endY <= 7
        ? [x + endX, endY]
        : undefined
  }
  c.restore()
}
