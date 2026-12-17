import { useRef, useState, type ReactNode, type MouseEvent } from 'react'
import { Mark, EditorContent, type Editor, type JSONContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle, Color } from '@tiptap/extension-text-style'
import Highlight from '@tiptap/extension-highlight'
import { TableKit } from '@tiptap/extension-table'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import TextAlign from '@tiptap/extension-text-align'
import { Markdown } from '@tiptap/markdown'
import {
  AlignCenter,
  AlignRight,
  AlignLeft,
  BetweenHorizontalStart,
  Bold,
  ClipboardPaste,
  Ellipsis,
  Eraser,
  FileUp,
  Highlighter,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  PenLine,
  Redo2,
  Sigma,
  Sparkles,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  Unlink,
} from 'lucide-react'
import { down, Modal, Palette, Popup, Tool } from './ui'
import { imageURL } from './files'

const Annotation = Mark.create({
  name: 'annotation',
  addAttributes() {
    return { kind: { default: 'circle' } }
  },
  parseHTML() {
    return [{ tag: 'span[data-note]', getAttrs: (el) => ({ kind: el.getAttribute('data-note') }) }]
  },
  renderHTML({ mark }) {
    return ['span', { 'data-note': mark.attrs.kind }, 0]
  },
})
export const extensions = [
  StarterKit.configure({ link: false, heading: { levels: [1, 2, 3] } }),
  Annotation,
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  TableKit,
  Image.configure({ allowBase64: true }),
  TextAlign.configure({ types: ['paragraph', 'heading'] }),
  Placeholder.configure({ placeholder: 'Начните печатать или вставьте текст…' }),
  Markdown,
]
export function cleanHTML(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc
    .querySelectorAll('script,style,iframe,object,embed,svg,video,audio,link,meta,source')
    .forEach((el) => el.remove())
  doc.querySelectorAll('img').forEach((img) => {
    if (!/^data:image\/(png|jpeg|gif|webp);base64,/i.test(img.src)) img.remove()
  })
  doc.querySelectorAll('*').forEach((el) => {
    for (const a of Array.from(el.attributes))
      if (/^on/i.test(a.name) || a.name === 'srcset') el.removeAttribute(a.name)
    if (el instanceof HTMLElement) {
      el.style.color = ''
      el.style.background = ''
      el.style.backgroundImage = ''
    }
  })
  return doc.body.innerHTML
}
export function pasteText(e: Editor, text: string, md = false) {
  if (md || /^(#{1,3} |[-*] |\d+\. |\|.+\|)|\*\*[^*]+\*\*/m.test(text)) {
    // Protect LaTeX before Markdown processes subscripts, stars and backslashes.
    const math: string[] = []
    const source = text.replace(
      /\$\$[\s\S]+?\$\$|\$[^$\n]+\$|\\\([^\n]+?\\\)|\\\[[\s\S]+?\\\]/g,
      (part) => `\uE000${math.push(part.replace(/\r?\n/g, ' ')) - 1}\uE001`,
    )
    const parsed = e.markdown!.parse(source)
    function restore(node: JSONContent) {
      if (node.text) node.text = node.text.replace(/\uE000(\d+)\uE001/g, (token, i) => math[i] ?? token)
      if (node.content) {
        node.content = node.content.filter(
          (n) => n.type !== 'image' || /^data:image\/(png|jpeg|gif|webp);base64,/i.test(n.attrs?.src),
        )
        node.content.forEach(restore)
      }
    }
    restore(parsed)
    e.chain().focus().insertContent(parsed).run()
  } else {
    e.view.pasteText(text)
  }
}
export type Menu = { id: string; anchor: DOMRect } | null
export function Input({
  e,
  menu,
  toggle,
  close,
  upload,
  example,
  toast,
  run,
}: {
  e: Editor
  menu: Menu
  toggle: (id: string, ev: MouseEvent) => void
  close: () => void
  upload: () => void
  example: () => void
  toast: (s: string) => void
  run: (job: () => Promise<void>) => void
}) {
  const image = useRef<HTMLInputElement>(null)
  const [tex, setTex] = useState(''),
    [math, setMath] = useState(false)
  const [rows, setRows] = useState(3),
    [cols, setCols] = useState(3)
  const chain = () => e.chain().focus(),
    empty = e.isEmpty
  const heading = e.getAttributes('heading').level
  const level = ['Обычный', 'Заголовок 1', 'Заголовок 2', 'Заголовок 3']
  function option(title: string, fn: () => unknown, icon?: ReactNode) {
    return (
      <button
        className="option"
        onMouseDown={(ev) => ev.preventDefault()}
        key={title}
        onClick={() => {
          fn()
          close()
        }}
      >
        {icon}
        {title}
      </button>
    )
  }
  function btn(id: string, title: string, node: ReactNode, cls = '') {
    return (
      <button
        className={'tool ' + cls + (menu?.id === id ? ' active' : '')}
        onMouseDown={(ev) => ev.preventDefault()}
        title={title}
        aria-label={title}
        data-menu
        onClick={(ev) => toggle(id, ev)}
      >
        {node}
      </button>
    )
  }
  const options: Record<string, ReactNode> = {
    paragraph: (
      <>
        {level.map((v, i) =>
          option(
            v,
            () =>
              i
                ? chain()
                    .setHeading({ level: i as 1 | 2 | 3 })
                    .run()
                : chain().setParagraph().run(),
            <b className="muted">{i ? 'H' + i : '¶'}</b>,
          ),
        )}
      </>
    ),
    color: (
      <>
        <h3>Цвет текста</h3>
        <Palette
          color={e.getAttributes('textStyle').color || ''}
          change={(v) => {
            chain().setColor(v).run()
            close()
          }}
        />
        {option('Цвет ручки', () => chain().unsetColor().run())}
        <hr />
        <h3>Маркер</h3>
        <Palette
          highlight
          color={e.getAttributes('highlight').color || ''}
          change={(v) => {
            chain().setHighlight({ color: v }).run()
            close()
          }}
        />
        {option('Убрать выделение', () => chain().unsetHighlight().run())}
      </>
    ),
    table: e.isActive('table') ? (
      <>
        {option('Вставить строку', () => chain().addRowAfter().run())}
        {option('Вставить столбец', () => chain().addColumnAfter().run())}
        {option('Удалить строку', () => chain().deleteRow().run())}
        {option('Удалить столбец', () => chain().deleteColumn().run())}
        {option('Удалить таблицу', () => chain().deleteTable().run())}
      </>
    ) : (
      <>
        <h3>Таблица</h3>
        <label className="toggle">
          Строки
          <input
            type="number"
            min={1}
            max={50}
            value={rows || ''}
            onChange={(ev) => setRows(Math.min(50, +ev.target.value))}
          />
        </label>
        <label className="toggle">
          Столбцы
          <input
            type="number"
            min={1}
            max={8}
            value={cols || ''}
            onChange={(ev) => setCols(Math.min(8, +ev.target.value))}
          />
        </label>
        <button
          className="primary full"
          onClick={() => {
            chain()
              .insertTable({ rows: Math.max(1, rows), cols: Math.max(1, cols), withHeaderRow: true })
              .run()
            close()
          }}
        >
          Вставить
        </button>
      </>
    ),
    more: (
      <>
        <div className="row">
          {[AlignLeft, AlignCenter, AlignRight].map((Icon, i) => (
            <Tool
              key={i}
              name={['По левому краю', 'По центру', 'По правому краю'][i]}
              action={() => {
                chain().setTextAlign(['left', 'center', 'right'][i]).run()
                close()
              }}
            >
              <Icon />
            </Tool>
          ))}
          <Tool name="Курсив" action={() => chain().toggleItalic().run()}>
            <Italic />
          </Tool>
          <Tool name="Отменить" action={() => chain().undo().run()}>
            <Undo2 />
          </Tool>
          <Tool name="Вернуть" action={() => chain().redo().run()}>
            <Redo2 />
          </Tool>
        </div>
        <hr />
        {option('Импортировать файл', upload, <FileUp />)}
        {option('Разрыв страницы', () => chain().setHorizontalRule().run(), <BetweenHorizontalStart />)}
        {option('Снять форматирование', () => chain().unsetAllMarks().clearNodes().run(), <Eraser />)}
        <hr />
        <h3>Пометки на листе</h3>
        {Object.entries({
          circle: 'Обвести',
          box: 'Рамка',
          wave: 'Волнистая линия',
          double: 'Двойная линия',
          dash: 'Пунктир',
          cross: 'Перечеркнуть',
          root: 'Корень слова',
          prefix: 'Приставка',
        }).map(([kind, name]) =>
          option(name, () => chain().setMark('annotation', { kind }).run(), <PenLine />),
        )}
        {option('Снять пометку', () => chain().unsetMark('annotation').run(), <Unlink />)}
      </>
    ),
  }
  return (
    <section className="inputPane">
      <div className="toolbar inputTools">
        {btn(
          'paragraph',
          'Стиль абзаца',
          <>
            {level[heading || 0]}
            {down}
          </>,
          'styleSelect',
        )}
        <i />
        <Tool name="Жирный (Ctrl+B)" active={e.isActive('bold')} action={() => chain().toggleBold().run()}>
          <Bold />
        </Tool>
        <Tool
          name="Курсив (Ctrl+I)"
          cls="optional"
          active={e.isActive('italic')}
          action={() => chain().toggleItalic().run()}
        >
          <Italic />
        </Tool>
        <Tool
          name="Подчёркнутый (Ctrl+U)"
          active={e.isActive('underline')}
          action={() => chain().toggleUnderline().run()}
        >
          <Underline />
        </Tool>
        <Tool name="Зачёркнутый" active={e.isActive('strike')} action={() => chain().toggleStrike().run()}>
          <Strikethrough />
        </Tool>
        {btn(
          'color',
          'Цвет текста и маркер',
          <span className="letter" style={{ borderColor: e.getAttributes('textStyle').color || '#3155de' }}>
            A
          </span>,
        )}
        <i />
        <Tool
          name="Маркированный список"
          active={e.isActive('bulletList')}
          action={() => chain().toggleBulletList().run()}
        >
          <List />
        </Tool>
        <Tool
          name="Нумерованный список"
          active={e.isActive('orderedList')}
          action={() => chain().toggleOrderedList().run()}
        >
          <ListOrdered />
        </Tool>
        <i />
        {btn('table', 'Таблица', <Table2 />)}
        <Tool
          name="Формула (LaTeX)"
          action={() => {
            setTex(
              e.state.doc.textBetween(e.state.selection.from, e.state.selection.to).replace(/^\$+|\$+$/g, ''),
            )
            setMath(true)
          }}
        >
          <Sigma />
        </Tool>
        <Tool name="Вставить изображение" action={() => image.current?.click()}>
          <ImagePlus />
        </Tool>
        <Tool name="Импортировать файл" cls="optional" action={upload}>
          <FileUp />
        </Tool>
        {btn('more', 'Ещё', <Ellipsis />)}
      </div>
      <input
        type="file"
        ref={image}
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          ev.target.value = ''
          if (f)
            run(async () => {
              const src = await imageURL(f)
              chain().setImage({ src }).run()
            })
        }}
      />
      <div
        className="editorArea"
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) e.commands.focus('end')
        }}
      >
        <EditorContent editor={e} />
        {empty && (
          <div className="emptyActions">
            <button
              className="pill"
              onClick={async () => {
                try {
                  const text = await navigator.clipboard.readText()
                  if (text) pasteText(e, text)
                  else toast('Буфер обмена пуст')
                } catch {
                  e.commands.focus()
                  toast('Нажмите Ctrl+V для вставки')
                }
              }}
            >
              <ClipboardPaste /> Вставить
            </button>
            <button className="pill" onClick={example}>
              <Sparkles /> Открыть пример
            </button>
            <button className="pill" onClick={upload}>
              <FileUp /> Импортировать файл
            </button>
            <p className="muted">
              Можно вставить текст из Word или ChatGPT с заголовками, списками и таблицами.
            </p>
          </div>
        )}
      </div>
      <div className="footer">
        <small>
          {empty
            ? 'Текст пока не введён'
            : `${e.state.doc.textContent.length.toLocaleString('ru')} симв.  ·  ${e.getText().trim().split(/\s+/).length.toLocaleString('ru')} сл.`}
        </small>
        <div className="row">
          <Tool name="Импорт файла" action={upload}>
            <FileUp /> Импорт
          </Tool>
          <i />
          <Tool name="Отменить" action={() => chain().undo().run()} disabled={!e.can().undo()}>
            <Undo2 />
          </Tool>
          <Tool name="Повторить" action={() => chain().redo().run()} disabled={!e.can().redo()}>
            <Redo2 />
          </Tool>
        </div>
      </div>
      {menu && options[menu.id] && (
        <Popup anchor={menu.anchor} close={close}>
          {options[menu.id]}
        </Popup>
      )}
      {math && (
        <Modal title="Вставить формулу" close={() => setMath(false)}>
          <label className="field">
            LaTeX
            <input
              autoFocus
              value={tex}
              placeholder="x^2 + y^2 = z^2"
              onChange={(ev) => setTex(ev.target.value)}
            />
          </label>
          <div className="row wrap">
            {['\\frac{a}{b}', '\\sqrt{x}', 'x^{2}', '\\sum_{i=1}^{n} i', '\\pi'].map((v) => (
              <button className="pill" key={v} onClick={() => setTex(tex + v)}>
                {v}
              </button>
            ))}
          </div>
          <button
            disabled={!tex.trim()}
            className="primary full"
            onClick={() => {
              chain()
                .insertContent({ type: 'text', text: '$' + tex.trim() + '$' })
                .run()
              setMath(false)
            }}
          >
            Вставить
          </button>
        </Modal>
      )}
    </section>
  )
}
