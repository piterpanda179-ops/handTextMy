import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  ChevronDown,
  Check,
  X,
  ArrowRight,
  Download,
  FileImage,
  FileText,
  FileArchive,
  SlidersHorizontal,
} from 'lucide-react'
import { colors, defaults, papers, sizes, type Settings, type Doc } from './model'
import { exportDefaults, range } from './files'

export function Tool({
  name,
  children,
  active = false,
  action,
  disabled = false,
  cls = '',
}: {
  name: string
  children: ReactNode
  active?: boolean
  action: () => void
  disabled?: boolean
  cls?: string
}) {
  return (
    <button
      type="button"
      className={`tool ${active ? 'active' : ''} ${cls}`}
      onMouseDown={(e) => e.preventDefault()}
      title={name}
      aria-label={name}
      disabled={disabled}
      onClick={action}
    >
      {children}
    </button>
  )
}
export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return createPortal(
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onMouseDown={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="row spread">
          <h2>{title}</h2>
          <Tool name="Закрыть" action={close}>
            <X />
          </Tool>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
export function Popup({
  children,
  close,
  anchor,
  wide = false,
}: {
  children: ReactNode
  close: () => void
  anchor: DOMRect
  wide?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node) && !(e.target as Element).closest('[data-menu]')) close()
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('resize', close)
    }
  }, [close])
  const width = wide ? 352 : 258,
    top = Math.min(anchor.bottom + 7, innerHeight * 0.5)
  return createPortal(
    <div
      ref={ref}
      className="popup"
      style={{
        top,
        left: Math.max(9, Math.min(innerWidth - width - 12, anchor.left)),
        width,
        maxHeight: innerHeight - top - 10,
      }}
    >
      {children}
    </div>,
    document.body,
  )
}
export function Palette({
  color,
  change,
  highlight = false,
}: {
  color: string
  change: (color: string) => void
  highlight?: boolean
}) {
  return (
    <div className="colors">
      {(highlight ? ['#ffe785', '#a0eabc', '#ffc0d7', '#a3d6fe', '#d0b5f9'] : colors).map((v) => (
        <button key={v} aria-label={v} title={v} style={{ background: v }} onClick={() => change(v)}>
          {v === color && <Check />}
        </button>
      ))}
      <label className="rainbow" title="Выбрать свой цвет">
        <input
          aria-label="Свой цвет"
          type="color"
          value={color.startsWith('#') ? color : '#254285'}
          onChange={(e) => change(e.target.value)}
        />
      </label>
    </div>
  )
}
export function SettingsPanel({
  tab,
  s,
  set,
}: {
  tab: string
  s: Settings
  set: (part: Partial<Settings>) => void
}) {
  const [section, select] = useState('Реализм')
  function slider(key: keyof Settings, name: string, min: number, max: number, step = 1, suffix = '') {
    return (
      <label className="slider">
        <span>{name}</span>
        <input
          aria-label={name}
          type="range"
          min={min}
          max={max}
          step={step}
          value={Number(s[key])}
          onChange={(e) => set({ [key]: +e.target.value })}
        />
        <output>
          {String(s[key])}
          {suffix}
        </output>
      </label>
    )
  }
  function toggle(key: keyof Settings, name: string) {
    return (
      <label className="toggle">
        {name}
        <input type="checkbox" checked={!!s[key]} onChange={(e) => set({ [key]: e.target.checked })} />
      </label>
    )
  }
  if (tab === 'ink')
    return (
      <>
        <h3>Чернила</h3>
        <Palette color={s.color} change={(color) => set({ color })} />
        {slider('weight', 'Толщина пера', 1.5, 6, 0.1)}
        <hr />
        <div className="selectedFont">
          <span className="handDemo">Шрифт № 1</span>
          <Check />
        </div>
        <p className="muted">Рукописный почерк по образцам конспектов. Кириллица, латиница и цифры.</p>
      </>
    )
  if (tab === 'size')
    return (
      <>
        <h3>Размер и интервалы</h3>
        {slider('size', 'Размер букв', 14, 48)}
        {slider('line', 'Высота строки', 78, 165)}
        {slider('tracking', 'Между буквами', -2, 10, 0.5)}
        {slider('space', 'Между словами', 10, 55)}
        {slider('gap', 'Между абзацами', 0, 120)}
        {slider('indent', 'Красная строка', 0, 25, 1, ' мм')}
        <button
          className="link"
          onClick={() => set({ size: 26, line: 101, tracking: 0, space: 22, gap: 0, indent: 0 })}
        >
          Сбросить интервалы
        </button>
      </>
    )
  if (tab === 'paper')
    return (
      <>
        <h3>Бумага</h3>
        <div className="papers">
          {papers.map((name, i) => (
            <button key={i} className={s.paper === i ? 'chosen' : ''} onClick={() => set({ paper: i })}>
              <i className={`paper p${i}`} />
              {name}
            </button>
          ))}
        </div>
        {s.paper !== 6 && (
          <label className="toggle">
            Цвет листа
            <input type="color" value={s.paperColor} onChange={(e) => set({ paperColor: e.target.value })} />
          </label>
        )}
        {s.paper > 0 && (
          <label className="toggle">
            Цвет разметки
            <input type="color" value={s.ruleColor} onChange={(e) => set({ ruleColor: e.target.value })} />
          </label>
        )}
        {s.paper !== 0 && s.paper !== 5 && (
          <>
            {toggle('ruled', 'Писать по линейкам')}
            {s.ruled && slider('skip', 'Шаг в строках', 1, 4)}
          </>
        )}
      </>
    )
  return (
    <>
      <div className="seg">
        {['Реализм', 'Поля', 'Формат'].map((v) => (
          <button key={v} className={v === section ? 'on' : ''} onClick={() => select(v)}>
            {v}
          </button>
        ))}
      </div>
      {section === 'Реализм' ? (
        <>
          {slider('movement', 'Движение руки', 0, 2, 0.1)}
          {slider('tilt', 'Наклон букв', -20, 30, 1, '%')}
          {toggle('flow', 'Переменный нажим')}
          {toggle('variation', 'Разный размер букв')}
          {toggle('texture', 'Текстура бумаги')}
          {toggle('shadow', 'Затенение листа')}
          {toggle('soft', 'Мягкий фокус')}
          <button className="link" onClick={() => set({ seed: s.seed + 1 })}>
            Новый вариант почерка
          </button>
        </>
      ) : section === 'Поля' ? (
        <>
          {slider('left', 'Слева', 3, 40, 1, ' мм')}
          {slider('right', 'Справа', 3, 40, 1, ' мм')}
          {slider('top', 'Сверху', 2, 45, 1, ' мм')}
          {slider('bottom', 'Снизу', 3, 45, 1, ' мм')}
          <button
            className="link"
            onClick={() =>
              set({ top: defaults.top, bottom: defaults.bottom, left: defaults.left, right: defaults.right })
            }
          >
            Сбросить поля
          </button>
        </>
      ) : (
        <>
          <h3>Формат страницы</h3>
          {Object.entries(sizes).map(([v, d]) => (
            <button key={v} className="option" onClick={() => set({ format: v as Settings['format'] })}>
              {v}
              <small>{d.join(' × ')} мм</small>
              {s.format === v && <Check />}
            </button>
          ))}
          {toggle('landscape', 'Альбомная ориентация')}
        </>
      )}
    </>
  )
}
export function ExportPanel({
  doc,
  count,
  page,
  close,
  start,
}: {
  doc: Doc
  count: number
  page: number
  close: () => void
  start: (o: typeof exportDefaults) => void
}) {
  const [o, set] = useState({ ...exportDefaults, zip: count > 1 })
  let invalid = ''
  try {
    range(o.selection, count)
  } catch (e) {
    invalid = (e as Error).message
  }
  return (
    <Modal title="Скачать конспект" close={close}>
      <div className="summary">
        <FileText />
        {doc.title}{' '}
        <small>
          {doc.s.format} · стр. {count}
        </small>
      </div>
      <h3>Формат файла</h3>
      <div className="seg">
        {['JPG', 'PNG', 'PDF'].map((v) => (
          <button key={v} onClick={() => set({ ...o, format: v })} className={o.format === v ? 'on' : ''}>
            {v === 'PDF' ? <FileText /> : <FileImage />}
            {v}
          </button>
        ))}
      </div>
      <label className="field">
        Качество
        <select value={o.quality} onChange={(e) => set({ ...o, quality: +e.target.value })}>
          <option value="1600">Стандарт · 1600 px</option>
          <option value="2160">HD · 2160 px</option>
          <option value="3069">Как в образцах · 3069 px</option>
          <option value="4096">4K · 4096 px</option>
        </select>
      </label>
      <label className="field">
        Страницы
        <input
          value={o.selection}
          onChange={(e) => set({ ...o, selection: e.target.value })}
          placeholder={`Все (${count})`}
        />
      </label>
      <div className="row">
        <button className="link" onClick={() => set({ ...o, selection: '' })}>
          Все
        </button>
        <button className="link" onClick={() => set({ ...o, selection: String(page + 1) })}>
          Текущая
        </button>
        <small>Или диапазон: 1–3, 5</small>
      </div>
      {invalid && (
        <p role="alert" style={{ color: '#ad3036' }}>
          {invalid}
        </p>
      )}
      {o.format === 'PNG' && (
        <label className="toggle">
          Прозрачный фон
          <input
            type="checkbox"
            checked={o.transparent}
            onChange={(e) => set({ ...o, transparent: e.target.checked })}
          />
        </label>
      )}
      {o.format !== 'PDF' && count > 1 && (
        <label className="toggle">
          <span>
            <FileArchive /> Собрать в ZIP-архив
          </span>
          <input type="checkbox" checked={o.zip} onChange={(e) => set({ ...o, zip: e.target.checked })} />
        </label>
      )}
      <button className="primary full" disabled={!!invalid} onClick={() => start(o)}>
        <Download /> Скачать {o.format}
      </button>
    </Modal>
  )
}
export function About({ close }: { close: () => void }) {
  return (
    <Modal title="Как пользоваться" close={close}>
      <p>
        Введите текст, вставьте его из Word или откройте файл. Текст с заголовками, списками и таблицами
        появится на листе справа.
      </p>
      <p>
        В меню «Шрифт 1» меняются чернила и толщина пера. Кнопка <SlidersHorizontal /> открывает настройки
        реализма, полей и формата листа.
      </p>
      <p>
        Формулы пишите внутри <code>$…$</code> или вставляйте через Σ. Для перехода на чистую страницу
        используйте «Ещё» <ArrowRight /> «Разрыв страницы».
      </p>
      <p>
        Конспекты сохраняются в этом браузере. Чтобы перенести редактируемый файл, откройте «Документы» и
        сохраните копию .json. Рисунки привязаны к номеру листа.
      </p>
      <h3>Горячие клавиши</h3>
      {[
        ['Ctrl + S', 'Сохранить'],
        ['Ctrl + O', 'Документы'],
        ['Ctrl + Enter', 'Скачать'],
        ['Ctrl + Z / Y', 'Отменить / повторить'],
        ['Tab / Shift + Tab', 'Вложенность списка'],
        ['← / →', 'Листать вне редактора'],
        ['Esc', 'Закрыть панель'],
      ].map(([k, t]) => (
        <div className="row spread shortcut" key={k}>
          {t}
          <kbd>{k}</kbd>
        </div>
      ))}
    </Modal>
  )
}
export const down = <ChevronDown size={12} />
