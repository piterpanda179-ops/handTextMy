import { advance, glyph } from './pen'
import { dimensions, type Sketch, type Settings } from './model'
import { horizontal, leftEdge, step, type Page, type Run } from './layout'
import { drawHand, isStrokeHand, shapeHand } from './handwriting'
import { drawStrokeHand } from './handwriting/strokes'

type Ctx = CanvasRenderingContext2D
let grain: HTMLCanvasElement | undefined
function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
}
function line(c: Ctx, x: number, y: number, X: number, Y: number, bend = 0) {
  c.beginPath()
  c.moveTo(x, y)
  c.quadraticCurveTo((x + X) / 2, (y + Y) / 2 + bend, X, Y)
  c.stroke()
}
function sheet(c: Ctx, s: Settings, W: number, H: number) {
  const photo = s.paper === 6,
    grid = s.paper === 2 || s.paper === 4 || s.paper === 7 || photo,
    dot = s.paper === 5
  c.fillStyle = photo ? '#faf9ef' : s.paperColor
  c.fillRect(0, 0, W, H)
  if (s.paper) {
    const density = s.paper === 7 ? 4 : grid || dot || s.paper === 8 ? 2 : 1
    const gap = step(s) / density,
      start = (s.top * 10.33 + step(s) * 0.71) % gap
    c.lineWidth = s.ruleWeight
    c.strokeStyle = c.fillStyle = s.ruleColor
    for (let y = start; y < H; y += gap) {
      if (dot) {
        for (let x = leftEdge(s) % gap; x < W; x += gap) {
          c.beginPath()
          c.arc(x, y, 3.7, 0, Math.PI * 2)
          c.fill()
        }
      } else line(c, 0, y, W, y)
    }
    if (grid) for (let x = leftEdge(s) % gap; x < W; x += gap) line(c, x, 0, x, H)
    if (s.paper === 9) {
      c.save()
      c.globalAlpha = 0.55
      for (let x = 0; x < W + H * 0.42; x += gap) line(c, x, 0, x - H * 0.42, H)
      c.restore()
    }
    if ([3, 4, 6].includes(s.paper)) {
      c.strokeStyle = s.marginColor
      c.lineWidth = 3
      const margin = leftEdge(s) - Math.round(s.marginOffset * 10.33)
      line(c, margin, 0, margin, H)
    }
  }
  if (s.texture || photo) {
    if (!grain) {
      grain = document.createElement('canvas')
      grain.width = grain.height = 240
      const g = grain.getContext('2d')!,
        img = g.createImageData(240, 240),
        rnd = random(132)
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = (rnd() + 0.5) * 14
      g.putImageData(img, 0, 0)
    }
    c.fillStyle = c.createPattern(grain, 'repeat')!
    c.fillRect(0, 0, W, H)
  }
  if (s.shadow || photo) {
    const grad = c.createLinearGradient(0, 0, W, H * 0.16)
    grad.addColorStop(0, '#2e241d55')
    grad.addColorStop(0.14, '#2118110b')
    grad.addColorStop(0.68, '#70604100')
    grad.addColorStop(1, '#4126101c')
    c.fillStyle = grad
    c.fillRect(0, 0, W, H)
  }
  if (photo) {
    for (let y = 80; y < H; y += 116) {
      c.fillStyle = '#231d19'
      c.beginPath()
      c.ellipse(88, y, 16, 20, 0, 0, Math.PI * 2)
      c.fill()
      for (const [color, w] of [
        ['#28252b', 16],
        ['#858380', 10],
        ['#dad7cd', 4],
      ] as const) {
        c.strokeStyle = color
        c.lineWidth = w
        line(c, -10, y + 12, 88, y, -34)
      }
    }
  }
}
function marks(c: Ctx, r: Run) {
  const w = r.w
  c.strokeStyle = r.ink
  c.lineWidth = 2.6
  if (r.underline || r.mark === 'double') line(c, 0, 59, w, 58, 2)
  if (r.mark === 'double') line(c, 0, 65, w, 64, -1)
  if (r.strike) line(c, 0, 36, w, 33, -2)
  if (r.mark === 'wave')
    for (let i = 0; i < w; i += 20) line(c, i, 61, Math.min(i + 20, w), 61, i % 40 ? -8 : 8)
  if (r.mark === 'dash') {
    c.setLineDash([11, 7])
    line(c, 0, 60, w, 60, 1)
    c.setLineDash([])
  }
  if (r.mark === 'circle') {
    c.beginPath()
    c.ellipse(w / 2, 37, w / 2 + 9, 32, -0.01, 0, Math.PI * 2)
    c.stroke()
  }
  if (r.mark === 'box') c.strokeRect(-5, 3, w + 10, 63)
  if (r.mark === 'cross') {
    line(c, 0, 7, w, 59)
    line(c, 0, 62, w, 10)
  }
  if (r.mark === 'root') {
    c.beginPath()
    c.moveTo(0, 16)
    c.quadraticCurveTo(w / 2, -8, w, 16)
    c.stroke()
  }
  if (r.mark === 'prefix') {
    line(c, 0, 4, w, 4)
    line(c, w, 4, w, 17)
  }
}
function word(c: Ctx, r: Run, s: Settings, rng: () => number) {
  if (r.image) {
    c.drawImage(r.image, 0, 39 - r.h / 2, r.w, r.h)
    return
  }
  if (r.highlight) {
    c.fillStyle = r.highlight
    c.globalAlpha = 0.55
    c.fillRect(-3, 8, r.w + 6, 49)
    c.globalAlpha = 1
  }
  c.fillStyle = c.strokeStyle = r.ink
  const m = s.movement
  if (isStrokeHand(s.hand)) {
    if (r.writing) {
      const { plan, seed } = r.writing
      c.save()
      c.translate(0, 50)
      c.transform(horizontal, 0, -s.tilt / 100 - (r.italic ? 0.16 : 0), 1, 0, 0)
      c.translate(0, -50)
      drawStrokeHand(c, plan, {
        seed,
        weight: s.weight + (r.bold ? 1.45 : 0),
        natural: s.natural / 100,
        movement: m,
        flow: s.flow,
        variation: s.variation,
        joins: s.joins,
        pen: s.instrument,
      })
      c.restore()
    }
    marks(c, r)
    return
  }
  if (s.hand !== 1) {
    const skew = s.tilt / 100 + (r.italic ? 0.16 : 0) + rng() * 0.07 * m
    const scale = s.variation ? 1 + rng() * 0.084 : 1
    const weight = s.weight * 0.94 + (r.bold ? 1.65 : 0) + (s.flow ? rng() * 0.8 : 0)
    let x = 0
    for (const part of r.text.split(/(\s+)/)) {
      if (!part) continue
      if (/^\s+$/.test(part)) {
        x += part.length * s.space
        continue
      }
      c.save()
      c.translate(x, 50 + rng() * m * 3)
      c.transform(horizontal, rng() * 0.052 * m, -skew, scale, 0, 0)
      c.translate(0, -50)
      c.globalAlpha = s.flow ? 0.954 + rng() * 0.088 : 1
      x += drawHand(c, part, s.hand, s.tracking, weight) * horizontal
      c.restore()
    }
    marks(c, r)
    return
  }
  if (!/^\s+$/.test(r.text)) {
    let x = 0
    for (const char of r.text) {
      if (/\s/.test(char)) {
        x += s.space
        continue
      }
      const skew = s.tilt / 100 + (r.italic ? 0.16 : 0) + rng() * 0.07 * m
      const dy = rng() * m * 3,
        scale = s.variation ? 1 + rng() * 0.084 : 1
      c.save()
      c.translate(x, 50 + dy)
      c.transform(horizontal, rng() * 0.052 * m, -skew, scale, 0, 0)
      c.translate(0, -50)
      c.globalAlpha = s.flow ? 0.954 + rng() * 0.088 : 1
      glyph(c, char, s.weight * 0.94 + (r.bold ? 1.65 : 0) + (s.flow ? rng() * 0.8 : 0))
      c.restore()
      x += (advance(char) + s.tracking) * horizontal
    }
  }
  marks(c, r)
}
export function drawSketch(c: Ctx, d: Sketch, s: Settings) {
  const { points, tool, ink, width, note } = d
  if (!points.length) return
  const [x, y] = points[0],
    [X, Y] = points.at(-1)!
  c.save()
  c.lineCap = c.lineJoin = 'round'
  c.strokeStyle = c.fillStyle = ink
  c.lineWidth = width
  if (tool === 'pen' || tool === 'marker') {
    if (tool === 'marker') {
      c.globalAlpha = 0.36
      c.lineWidth = width * 7
    }
    c.beginPath()
    c.moveTo(x - 0.2, y)
    for (const p of points) c.lineTo(...p)
    c.stroke()
  } else if (tool === 'circle') {
    c.beginPath()
    c.ellipse((x + X) / 2, (y + Y) / 2, Math.abs(X - x) / 2, Math.abs(Y - y) / 2, 0, 0, Math.PI * 2)
    c.stroke()
  } else if (tool === 'box') c.strokeRect(x, y, X - x, Y - y)
  else if (tool === 'note' && note) {
    c.translate(x, y)
    if (isStrokeHand(s.hand)) {
      for (const text of note.split(/(\s+)/).filter(Boolean)) {
        if (/^\s+$/.test(text)) {
          c.translate(s.space * text.length, 0)
          continue
        }
        const plan = shapeHand(s.hand, text, s.tracking, s.seed, s.natural, s.joins)
        if (!plan) break
        const w = plan.width * horizontal
        word(c, { ink, text, w, h: 0, writing: { plan, seed: s.seed } }, s, random(2))
        c.translate(w, 0)
      }
    } else word(c, { ink, text: note, w: 0, h: 0 }, s, random(2))
  } else if (tool === 'check') {
    line(c, x, y, x + 16, y + 25)
    line(c, x + 16, y + 25, x + 57, y - 36)
  } else if (tool === 'star') {
    c.beginPath()
    for (let i = 0; i <= 5; i++)
      c.lineTo(x + 40 * Math.sin((i * 4 * Math.PI) / 5), y - 40 * Math.cos((i * 4 * Math.PI) / 5))
    c.stroke()
  } else {
    line(c, x, y, X, Y)
    if (tool === 'arrow')
      for (const a of [-0.5, 0.5]) {
        const b = Math.atan2(Y - y, X - x) + a
        line(c, X, Y, X - 38 * Math.cos(b), Y - 38 * Math.sin(b))
      }
  }
  c.restore()
}
export function render(
  canvas: HTMLCanvasElement,
  page: Page,
  s: Settings,
  index: number,
  drawings: Sketch[],
  target = 1560,
  transparent = false,
) {
  const { W, H } = dimensions(s),
    z = target / Math.max(W, H)
  canvas.width = Math.round(W * z)
  canvas.height = Math.round(H * z)
  const c = canvas.getContext('2d')!
  c.scale(z, z)
  c.lineCap = c.lineJoin = 'round'
  const rnd = random(s.seed + index * 777)
  const strokeHand = isStrokeHand(s.hand)
  if (!transparent) sheet(c, s, W, H)
  for (const l of page) {
    if (l.type === 'box') {
      c.lineWidth = s.weight
      c.strokeStyle = s.color
      c.strokeRect(l.x, l.y, l.w, l.h)
      continue
    }
    if (l.type === 'image') {
      c.drawImage(l.runs[0].image!, l.x, l.y, l.w, l.h)
      continue
    }
    c.save()
    const m = strokeHand ? 0 : s.movement,
      drift = Math.cos(l.y / 142) * 10 * m + rnd() * 10 * m
    c.translate(l.x + drift, l.y + rnd() * m * 7)
    c.scale(l.k, l.k)
    let x = 0
    for (const r of l.runs) {
      c.save()
      c.translate(x, -50 + m * (Math.sin(x / 165 + l.y) * 2.5 + rnd() * 3))
      c.rotate(rnd() * 0.022 * m)
      word(c, r, s, rnd)
      c.restore()
      x += r.w
    }
    c.restore()
  }
  drawings.forEach((d) => {
    if (d.page === index) drawSketch(c, d, s)
  })
  if (s.soft || s.paper === 6) {
    c.resetTransform()
    c.filter = `blur(${Math.max(0.38, z * 0.95)}px)`
    c.globalAlpha = 0.64
    c.drawImage(canvas, 0, 0)
  }
}
