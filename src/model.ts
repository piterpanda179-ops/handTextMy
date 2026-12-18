import type { JSONContent } from '@tiptap/react'
import { handId } from './handwriting'
import { instruments } from './handwriting/strokes'

export const colors = ['#254285', '#202128', '#ad3036', '#24664a', '#59429a', '#196979', '#74492e', '#db6c14']
export const papers = [
  'Чистый лист',
  'Линейка',
  'Клетка',
  'Линейка с полями',
  'Клетка с полями',
  'Точки',
  'Фото тетради',
  'Мелкая клетка',
  'Узкая линейка',
  'Косая разлиновка',
]
export const sizes = { A4: [210, 297], A5: [148, 210], A3: [297, 420], Letter: [216, 279], B5: [176, 250] }
export const defaults = {
  hand: 1,
  color: colors[0],
  size: 26,
  weight: 3.2,
  line: 101,
  tracking: 0,
  space: 22,
  gap: 0,
  indent: 0,
  top: 5,
  left: 7,
  right: 8,
  bottom: 8,
  format: 'A4' as keyof typeof sizes,
  landscape: false,
  paper: 0,
  movement: 1,
  tilt: 0,
  flow: true,
  texture: false,
  shadow: false,
  soft: false,
  variation: true,
  ruled: true,
  skip: 1,
  paperColor: '#ffffff',
  ruleColor: '#b6d1f1',
  ruleWeight: 1.8,
  marginColor: '#f18d98',
  marginOffset: 3.1,
  seed: 11,
  natural: 75,
  joins: true,
  instrument: 'ballpoint' as keyof typeof instruments,
}
export type Settings = typeof defaults
const preferencesKey = 'handtext:settings'

function allowedSettings(settings: Partial<Settings>) {
  const values = Object.entries(defaults).map(([key, fallback]) => {
    const value = settings?.[key as keyof Settings]
    return [
      key,
      typeof value === typeof fallback && (typeof value !== 'number' || Number.isFinite(value))
        ? value
        : fallback,
    ]
  })
  const result = { ...defaults, ...Object.fromEntries(values) }
  result.hand = handId(result.hand)
  if (!Object.hasOwn(instruments, result.instrument)) result.instrument = defaults.instrument
  result.natural = Math.max(0, Math.min(100, result.natural))
  result.ruleWeight = Math.max(0.4, Math.min(4, result.ruleWeight))
  result.marginOffset = Math.max(1, Math.min(12, result.marginOffset))
  return result
}

export function preferences(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(preferencesKey) ?? '{}')
    const settings = allowedSettings(saved)
    if (!Object.hasOwn(sizes, settings.format) || !papers[settings.paper]) return { ...defaults }
    return settings
  } catch {
    return { ...defaults }
  }
}

export function savePreferences(s: Settings) {
  try {
    localStorage.setItem(preferencesKey, JSON.stringify(allowedSettings(s)))
  } catch {
    // Editing still works if browser preferences are unavailable.
  }
}
export function dimensions(s: Settings) {
  let [w, h] = sizes[s.format]
  if (s.landscape) [w, h] = [h, w]
  return { w, h, W: Math.round((2169 * w) / 210), H: Math.round((3069 * h) / 297) }
}
export type Point = [number, number]
export type Sketch = {
  page: number
  tool: string
  ink: string
  width: number
  points: Point[]
  note?: string
}
export type Doc = {
  id: string
  title: string
  body: JSONContent
  s: Settings
  sketches: Sketch[]
  time: number
}
export function readBackup(text: string): Doc {
  const invalid = Error('Нужна исправная JSON-копия из меню «Документы»')
  let d: Doc
  try {
    d = JSON.parse(text)
  } catch {
    throw invalid
  }
  if (d?.body?.type !== 'doc' || !Array.isArray(d.sketches) || !d.s || typeof d.title !== 'string')
    throw invalid
  const { natural, joins, instrument, ruleWeight, marginColor, marginOffset } = defaults
  const previous: Partial<Settings> = d.s
  const s = {
    ...previous,
    natural: previous.natural ?? natural,
    joins: previous.joins ?? joins,
    instrument: previous.instrument ?? instrument,
    ruleWeight: previous.ruleWeight ?? ruleWeight,
    marginColor: previous.marginColor ?? marginColor,
    marginOffset: previous.marginOffset ?? marginOffset,
    hand: handId(previous.hand),
  } as Settings
  for (const key of Object.keys(defaults) as (keyof Settings)[]) {
    if (typeof s[key] !== typeof defaults[key] || (typeof s[key] === 'number' && !Number.isFinite(s[key])))
      throw invalid
  }
  if (
    !Object.hasOwn(sizes, s.format) ||
    !papers[s.paper] ||
    s.line < 78 ||
    s.line > 165 ||
    s.size < 14 ||
    s.size > 48 ||
    s.space < 10 ||
    s.tracking < -2 ||
    s.natural < 0 ||
    s.natural > 100 ||
    !Object.hasOwn(instruments, s.instrument)
  )
    throw invalid
  for (const n of d.sketches) {
    if (
      !n ||
      !Number.isInteger(n.page) ||
      !Array.isArray(n.points) ||
      !n.points.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) ||
      (n.note != null && typeof n.note !== 'string')
    )
      throw invalid
  }
  return { ...d, s: allowedSettings(s) }
}
export const empty = (): Doc => ({
  id: crypto.randomUUID(),
  title: 'Новый конспект',
  body: { type: 'doc', content: [{ type: 'paragraph' }] },
  s: preferences(),
  sketches: [],
  time: Date.now(),
})
export const sample = `<h1>Разделы философии</h1>
<h2>1. Онтология (Учение о бытии)</h2>
<ul><li><p><strong>Истоки:</strong> Первым историческим разделом философии считается онтология (учение о бытии).</p></li>
<li><p><strong>Эволюция вопроса:</strong> В греческой мифологии вопрос звучал как «Кто создал мир?», а в античной философии переформулирован в «Из чего всё произошло?». Это привело к становлению умозрительного способа постижения реальности.</p></li>
<li><p><strong>Объективный и субъективный идеализм:</strong></p>
<ul><li><p>Объективный идеализм утверждает, что мир существует независимо от сознания субъекта (первично сознание, Бог, идея).</p></li>
<li><p>Субъективный идеализм исходит из того, что сознание субъекта первично по отношению к внешнему миру.</p></li></ul></li>
<li><p><strong>Философия Хайдеггера:</strong> Главный вопрос ставится иначе: <strong>«В чем смысл бытия?»</strong>. Акцент смещается на проблему смысла жизни человека.</p></li></ul>
<h2>2. Гносеология (Теория познания)</h2>
<ul><li><p><strong>Античность:</strong> Софисты (основоположники прагматической теории истины) и Сократ (основоположник корреспондентской теории истины).</p></li>
<li><p><strong>Новое время (XVII в.):</strong> Противопоставление двух подходов к познанию:</p>
<ul><li><p><strong>Эмпиризм:</strong> Истинное знание выводится из опыта и чувственных данных.</p></li>
<li><p><strong>Рационализм:</strong> Истинное знание выводится из разума (априорные идеи).</p></li></ul></li>
<li><p><strong>Немецкая классическая философия (XVIII в.):</strong> Иммануил Кант создает критицизм, пытаясь объединить эмпиризм и рационализм. Его тезис: «Разум без опыта бесполезен, а опыт без разума бессилен». Теория Канта легла в основу когерентной теории истины.</p></li></ul>
<h2>3. Философская антропология (Учение о человеке)</h2>
<ul><li><p><strong>Термин:</strong> введен Аристотелем (IV в. до н.э.) для обозначения области знаний о духовной стороне человека.</p></li></ul>
<p>В зависимости от ракурса изучения выделяют несколько направлений:</p>
<ul><li><p><strong>Религиозная антропология:</strong> Возникла в период Средневековья под влиянием двух мировых религий (христианства и ислама). Представляет собой религиозное учение о человеке.</p></li>
<li><p><strong>Физическая антропология:</strong> Сформировалась в XIX веке с развитием науки. Изучает происхождение и эволюцию физической организации человека (выросла из биологии).</p></li>
<li><p><strong>Социальная (культурная) антропология:</strong> Изучает человека в контексте социальной организации и культурных ценностей (выросла из социологии).</p></li>
<li><p><strong>Философская антропология:</strong> Появилась в начале XX века. Задача — связать философские, религиозные и научные концепции в единую теорию о человеке.</p></li></ul>`
