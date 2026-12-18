import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type MouseEvent } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  Highlighter,
  Maximize2,
  Minus,
  PenLine,
  Plus,
  RotateCcw,
  Slash,
  SlidersHorizontal,
  Square,
  Star,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import { defaults, dimensions, papers, type Doc, type Point, type Sketch, type Settings } from './model'
import { drawSketch, render } from './render'
import { type Page } from './layout'
import { down, Popup, SettingsPanel, Tool } from './ui'
import type { Menu } from './Editor'

export function Preview({
  doc,
  pages,
  layoutSettings,
  index,
  go,
  update,
  menu,
  toggle,
  close,
  refreshing,
  draw,
  setDraw,
  empty,
  example,
  selectHand,
}: {
  doc: Doc
  pages: Page[]
  layoutSettings?: Settings
  index: number
  go: (v: number) => void
  update: (v: Partial<Doc>) => void
  menu: Menu
  toggle: (id: string, e: MouseEvent) => void
  close: () => void
  refreshing: boolean
  draw: boolean
  setDraw: (v: boolean) => void
  empty: boolean
  example: () => void
  selectHand: (id: number) => Promise<void>
}) {
  const { s, sketches } = doc,
    { W, H } = dimensions(s),
    page = pages[index]
  const canvas = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null),
    scroll = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(100),
    [tool, select] = useState('pen'),
    [ink, setInk] = useState(s.color),
    [width, setWidth] = useState(5),
    [note, setNote] = useState('')
  const stroke = useRef<Sketch | null>(null),
    [box, setBox] = useState([500, 700]),
    [full, setFull] = useState(false)
  const settings = (p: Partial<Settings>) => update({ s: { ...s, ...p } })
  useEffect(() => {
    setInk(s.color)
  }, [s.color])
  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect
      setBox([width, height])
    })
    observer.observe(scroll.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [index])
  useEffect(() => {
    if (!full) return
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', exit)
    return () => window.removeEventListener('keydown', exit)
  }, [full])
  const pageWidth =
    (Math.max(160, Math.min(box[0] - 44, Math.max(440, (((box[1] - 22) * W) / H) * 1.27))) * zoom) / 100
  const pixels = Math.min(4096, Math.max(1700, Math.ceil(pageWidth * Math.max(H / W, 1) * 2)))
  useLayoutEffect(() => {
    if (page && layoutSettings && canvas.current)
      render(canvas.current, page, layoutSettings, index, sketches, pixels)
  }, [layoutSettings, page, index, sketches, pixels])
  const pos = (e: PointerEvent): Point => {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height]
  }
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    stroke.current = { page: index, points: [pos(e)], width, ink, tool, note }
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!stroke.current) return
    const d = stroke.current
    d.points.push(pos(e))
    const o = e.currentTarget,
      c = o.getContext('2d')!
    c.setTransform(o.width / W, 0, 0, o.height / H, 0, 0)
    c.clearRect(0, 0, W, H)
    drawSketch(c, d, s)
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    if (!stroke.current) return
    const d = stroke.current
    stroke.current = null
    d.points.push(pos(e))
    e.currentTarget.width = e.currentTarget.width
    if (tool !== 'note' || note) update({ sketches: [...sketches, d] })
  }
  const choices = [
    ['ink', `Шрифт ${s.hand}`],
    ['size', 'Размер ' + s.size],
    ['paper', papers[s.paper]],
    ['adjust', 'Другие настройки'],
  ]
  const prev = sketches.findLastIndex((d) => d.page === index)
  return (
    <section className={'previewPane' + (full ? ' fullscreen' : '')}>
      {!draw ? (
        <div className="toolbar settingsBar">
          {choices.map(([id, label]) => (
            <button
              data-menu
              key={id}
              title={label}
              className={'chip ' + (menu?.id === id ? 'current' : '') + (id === 'adjust' ? ' adjust' : '')}
              aria-label={label}
              onClick={(e) => toggle(id, e)}
            >
              {id === 'ink' && <b className="dot" style={{ background: s.color }} />}
              {id === 'adjust' ? (
                <SlidersHorizontal />
              ) : (
                <>
                  <span>{label}</span>
                  {down}
                </>
              )}
            </button>
          ))}
          <Tool cls="reset" name="Сбросить настройки" action={() => update({ s: { ...defaults } })}>
            <RotateCcw />
          </Tool>
        </div>
      ) : (
        <div className="toolbar drawing">
          <div className="drawingTools">
            {(
              [
                ['pen', 'Перо', PenLine],
                ['marker', 'Маркер', Highlighter],
                ['line', 'Линия', Slash],
                ['arrow', 'Стрелка', ArrowUpRight],
                ['circle', 'Овал', Circle],
                ['box', 'Рамка', Square],
                ['check', 'Галочка', Check],
                ['star', 'Звезда', Star],
                ['note', 'Заметка', Type],
              ] as const
            ).map(([id, name, I]) => (
              <Tool
                key={id}
                name={name}
                active={id === tool}
                action={() => {
                  select(id)
                  if (id === 'marker') setInk('#ffcc00')
                  else if (ink === '#ffcc00') setInk(s.color)
                }}
              >
                <I />
              </Tool>
            ))}
            <input aria-label="Цвет пера" type="color" value={ink} onChange={(e) => setInk(e.target.value)} />
            <input
              aria-label="Толщина линии"
              type="range"
              min={2}
              max={18}
              value={width}
              onChange={(e) => setWidth(+e.target.value)}
            />
          </div>
          <Tool
            name="Убрать последний рисунок"
            disabled={prev < 0}
            action={() => update({ sketches: sketches.filter((_, i) => i !== prev) })}
          >
            <Undo2 />
          </Tool>
          <Tool name="Готово" action={() => setDraw(false)}>
            <X />
          </Tool>
        </div>
      )}
      {tool === 'note' && draw && (
        <input
          className="note"
          autoFocus
          placeholder="Введите заметку и нажмите на лист"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      )}
      <div className="stage" ref={scroll}>
        <div className="sheet" style={{ width: pageWidth, aspectRatio: `${W}/${H}` }}>
          <canvas ref={canvas} aria-label={`Рукописная страница ${index + 1}`} />
          {draw && (
            <canvas
              ref={overlay}
              width={Math.round((pixels * W) / Math.max(W, H))}
              height={Math.round((pixels * H) / Math.max(W, H))}
              className="drawLayer"
              onPointerDown={start}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
            />
          )}
        </div>
        {empty && !draw && (
          <button className="demoButton" onClick={example}>
            Использовать пример
          </button>
        )}
        {refreshing && <div className="refresh">Обновление…</div>}
      </div>
      <div className="footer previewFoot">
        <div className="row">
          <Tool name="Предыдущая страница" action={() => go(index - 1)} disabled={!index}>
            <ChevronLeft />
          </Tool>
          <span className="pagecount">
            {index + 1} <em>/</em> {pages.length || 1}
          </span>
          <Tool name="Следующая страница" action={() => go(index + 1)} disabled={index >= pages.length - 1}>
            <ChevronRight />
          </Tool>
        </div>
        <Tool name="Рисовать" cls="drawbutton" active={draw} action={() => setDraw(!draw)}>
          <PenLine />
          <span>Рисовать</span>
        </Tool>
        <div className="row">
          <Tool name="Уменьшить" action={() => setZoom(zoom - 10)} disabled={zoom <= 40}>
            <Minus />
          </Tool>
          <button className="zoom" title="Исходный масштаб" onClick={() => setZoom(100)}>
            {zoom}%
          </button>
          <Tool name="Увеличить" action={() => setZoom(zoom + 10)} disabled={zoom >= 250}>
            <Plus />
          </Tool>
          <i />
          <Tool
            name={full ? 'Выйти из полноэкранного режима' : 'На весь экран'}
            action={() => setFull(!full)}
          >
            {full ? <X /> : <Maximize2 />}
          </Tool>
        </div>
      </div>
      {menu && choices.some(([id]) => id === menu.id) && (
        <Popup anchor={menu.anchor} close={close} wide>
          <SettingsPanel tab={menu.id} s={s} set={settings} selectHand={selectHand} />
        </Popup>
      )}
    </section>
  )
}
