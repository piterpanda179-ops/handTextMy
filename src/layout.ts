import type { JSONContent as Node } from '@tiptap/react'
import { isStrokeHand, loadHand, measureHand, shapeHand } from './handwriting'
import { handRandom, type HandPlan } from './handwriting/strokes'
import { advance } from './pen'
import { dimensions, type Settings } from './model'

export type Run = {
  text: string
  ink: string
  bold?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  highlight?: string
  mark?: string
  image?: HTMLImageElement
  writing?: { plan: HandPlan; seed: number }
  w: number
  h: number
}
type Line = {
  x: number
  y: number
  k: number
  runs: Run[]
  type: 'text' | 'box' | 'image'
  w: number
  h: number
}
export type Page = Line[]
type Images = Map<string, Promise<HTMLImageElement>>
function picture(src: string, sources: Images) {
  if (!sources.has(src))
    sources.set(
      src,
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image()
        im.onload = () => resolve(im)
        im.onerror = () => reject(Error('Не удалось открыть изображение. Вставьте файл с устройства.'))
        im.src = src
      }).catch((error) => {
        sources.delete(src)
        throw error
      }),
    )
  return sources.get(src)!
}
export const horizontal = 0.96
const documentImages = new WeakMap<Node, Images>()
function widthOf(text: string, s: Settings) {
  if (s.hand === 1) {
    let width = 0
    for (const char of text) width += /\s/.test(char) ? s.space : (advance(char) + s.tracking) * horizontal
    return width
  }
  return /^\s+$/.test(text) ? text.length * s.space : measureHand(text, s.hand, s.tracking) * horizontal
}
export const isRuled = (s: Settings) => s.ruled && ![0, 5].includes(s.paper)
export const step = (s: Settings) => (s.line * s.size) / 26
export const leftEdge = (s: Settings) => Math.max(s.left * 10.33, [3, 4, 6].includes(s.paper) ? 240 : 0)
export async function layout(body: Node, s: Settings, signal: AbortSignal) {
  if (s.hand !== 1) await loadHand(s.hand)
  signal.throwIfAborted()
  const strokeHand = isStrokeHand(s.hand)
  let images = documentImages.get(body)
  if (!images) {
    images = new Map()
    documentImages.set(body, images)
  }
  const sources = images
  const { W, H } = dimensions(s),
    left = leftEdge(s),
    width = W - left - s.right * 10.33,
    top = s.top * 10.33,
    limit = H - s.bottom * 10.33
  const k = s.size / 26,
    unit = step(s),
    align = isRuled(s),
    pages: Page[] = [[]]
  let y = top,
    lastYield = performance.now()
  function reserve(height: number) {
    if (y + height > limit + 0.5 && pages.at(-1)!.length) {
      pages.push([])
      y = top
    }
  }
  function put(l: Line) {
    pages.at(-1)!.push(l)
  }
  async function tokens(n: Node, prefix: string, scale: number, max: number, header = false) {
    const list: Run[] = []
    const seed = handRandom(s.seed, prefix + (n.content ?? []).map((node) => node.text ?? '').join(''))
    for (const a of [...(prefix ? [{ type: 'text', text: prefix } as Node] : []), ...(n.content ?? [])]) {
      const marks = a.marks ?? [],
        get = (t: string) => marks.find((m) => m.type === t)
      const ink = get('textStyle')?.attrs?.color || s.color
      const style = {
        ink,
        bold: header || !!get('bold'),
        italic: !!get('italic'),
        underline: !!get('underline'),
        strike: !!get('strike'),
        highlight: get('highlight')?.attrs?.color,
        mark: get('annotation')?.attrs?.kind,
      }
      const text = a.type === 'hardBreak' ? '\n' : (a.text ?? '')
      for (const t of text
        .split(/(\$\$[^$\n]+\$\$|\$[^$\n]+\$|\\\([^\n]+?\\\)|\\\[[^\n]+?\\\]|\n|[^\S\n]+)/)
        .filter(Boolean)) {
        if (/^(\$[^$]|\$\$|\\[([])/.test(t) && t.length > 2 && /(\$|\\[)\]])$/.test(t)) {
          const { formula } = await import('./math')
          const im = await picture(formula(t.replace(/^\$+|\$+$|^\\[([]|\\[)\]]$/g, ''), ink), sources)
          const ratio = Math.min(0.38, max / scale / im.width, ((limit - top) * 0.75) / scale / im.height)
          list.push({ text: t, ink, image: im, w: im.width * ratio, h: im.height * ratio })
          continue
        }
        const run = (text: string): Run => {
          if (strokeHand) {
            const tokenSeed = (seed() * 4294967296) | 0
            if (/^\s+$/.test(text))
              return {
                ...style,
                text,
                w: text.length * s.space * (1 + ((seed() - 0.5) * s.natural) / 500),
                h: 0,
              }
            const plan = shapeHand(s.hand, text, s.tracking, tokenSeed, s.natural, s.joins)!
            return { ...style, text, w: plan.width * horizontal, writing: { plan, seed: tokenSeed }, h: 0 }
          }
          return { ...style, text, w: widthOf(text, s), h: 0 }
        }
        const token = run(t)
        if (token.w * scale <= max) list.push(token)
        else for (const c of t) list.push(run(c))
      }
    }
    return list
  }
  function wrap(runs: Run[], max: number, first = 0) {
    const lines: Run[][] = []
    let row: Run[] = [],
      width = first
    function flush() {
      while (row.length && /^\s+$/.test(row.at(-1)!.text)) row.pop()
      lines.push(row)
      row = []
      width = 0
    }
    for (const [i, r] of runs.entries()) {
      if (r.text === '\n') {
        flush()
        continue
      }
      // Keep short Russian prepositions with the following word when possible.
      const next = runs[i + 2],
        space = runs[i + 1]
      const joined = /^(в|с|о|у)$/i.test(r.text) && space?.text === ' ' && next ? r.w + space.w + next.w : r.w
      if (row.length && width + (joined <= max ? joined : r.w) > max) flush()
      if (!row.length && /^\s+$/.test(r.text)) continue
      row.push(r)
      width += r.w
    }
    flush()
    return lines
  }
  function write(row: Run[], x: number, max: number, scale: number, a: string, cell = false) {
    const w = row.reduce((v, r) => v + r.w * scale, 0),
      base = (scale * s.line) / (cell ? 1.08 : 1)
    const tall = Math.max(base, ...row.map((r) => (r.h + 20) * scale))
    const h = align && !cell ? Math.ceil(Math.max(tall / unit - 0.1, 1)) * unit : Math.max(tall, 76 * scale)
    if (!cell) reserve(h)
    const offset = a === 'center' ? (max - w) / 2 : a === 'right' ? max - w : 0
    const baseline = tall > base ? h / 2 + 11 * scale : h - (align && !cell ? unit * 0.29 : h * 0.29)
    put({ type: 'text', x: x + offset, y: y + baseline, k: scale, runs: row, w, h })
    y += h + (align && !cell ? (s.skip - 1) * unit : 0)
  }
  async function block(n: Node, depth = 0, prefix = '') {
    if (performance.now() - lastYield > 20) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      lastYield = performance.now()
    }
    signal.throwIfAborted()
    const children = n.content ?? [],
      x = left + Math.min(depth * 110, width * 0.6),
      max = width - x + left
    switch (n.type) {
      case 'image': {
        if (!/^data:image\//i.test(n.attrs?.src)) return
        const image = await picture(n.attrs!.src, sources),
          r = Math.min(max / image.width, ((limit - top) * 0.9) / image.height, 2.65)
        const w = image.width * r,
          h = image.height * r
        reserve(h)
        put({
          type: 'image',
          x: x + (max - w) / 2,
          y,
          k,
          runs: [{ image, text: '', ink: s.color, w, h }],
          w,
          h,
        })
        y += align ? Math.ceil((h + 20) / unit) * unit : h + 20
        break
      }
      case 'orderedList':
      case 'bulletList': {
        for (const [i, li] of children.entries())
          for (const [j, c] of (li.content ?? []).entries()) {
            await block(
              c,
              depth + (j ? 1 : 0),
              j ? '' : n.type === 'orderedList' ? `${(n.attrs?.start ?? 1) + i}. ` : '- ',
            )
          }
        break
      }
      case 'horizontalRule':
        pages.push([])
        y = top
        break
      case 'table': {
        for (const tr of children) {
          const cells = tr.content ?? [],
            cw = max / cells.length,
            sc = Math.min(k * 0.82, (cw - 18) / 60)
          if (sc <= 0) continue
          const rows = await Promise.all(
            cells.map(async (cell) => {
              const a: Run[][] = []
              for (const p of cell.content ?? [])
                a.push(...wrap(await tokens(p, '', sc, cw - 18, cell.type === 'tableHeader'), (cw - 18) / sc))
              return a
            }),
          )
          const count = Math.max(1, ...rows.map((r) => r.length)),
            borders: Line[] = []
          for (let i = 0; i < count; i++) {
            const h =
              sc * Math.max(s.line / 1.08, 76, ...rows.flatMap((c) => (c[i] ?? []).map((r) => r.h + 20)))
            reserve(h)
            const start = y
            // Each cell extends to the end of this row or the page break.
            const prev = pages.at(-1)!.length
            rows.forEach((c, j) => {
              y = start
              if (!i || !prev) {
                borders[j] = { type: 'box', x: x + j * cw, y, k, runs: [], w: cw, h }
                put(borders[j])
              } else borders[j].h += h
              if (c[i]) {
                write(c[i], x + j * cw + 9, cw - 18, sc, 'center', true)
              }
            })
            y = start + h
          }
        }
        y += align ? unit - ((y - top) % unit) : 20
        break
      }
      case 'paragraph':
      case 'heading':
      case 'codeBlock': {
        const factor = n.type === 'heading' ? [1, 1.38, 1.23, 1.12][n.attrs?.level] || 1 : 1,
          scale = factor * k
        const indent = Math.min(
          max * 0.4,
          n.type === 'heading' && n.attrs?.level === 1
            ? 22 * k
            : !prefix && n.type === 'paragraph'
              ? s.indent * 10
              : 0,
        )
        const lines = wrap(await tokens(n, prefix, scale, max), max / scale, indent / scale)
        if (!align && n.type === 'heading' && n.attrs?.level === 1 && y === top)
          y -= Math.min(top * 0.4, 8 * k)
        for (const [i, row] of lines.entries()) {
          const pad = i ? 0 : indent
          write(row, x + pad, max - pad, scale, n.attrs?.textAlign)
        }
        y += align ? Math.round(s.gap / unit) * unit : s.gap + (factor > 1 ? 8 * k : 0)
        break
      }
      default:
        for (const c of children) await block(c, depth + (n.type === 'blockquote' ? 1 : 0))
    }
  }
  await block(body)
  return pages
}
