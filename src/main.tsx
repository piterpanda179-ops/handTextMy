import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { useEditor, generateJSON } from '@tiptap/react'
import { get, del, keys, setMany } from 'idb-keyval'
import {
  BookOpen,
  Check,
  ChevronDown,
  CircleHelp,
  CloudCheck,
  Download,
  FileDown,
  FilePlus2,
  FileText,
  FolderOpen,
  History,
  Keyboard,
  LoaderCircle,
  PanelLeft,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import '@fontsource-variable/onest'
import './style.css'
import { type Doc, empty, sample, readBackup } from './model'
import { layout, type Page } from './layout'
import { About, ExportPanel, Modal, Tool } from './ui'
import { Input, extensions, cleanHTML, pasteText, type Menu } from './Editor'
import { Preview } from './Preview'
import { download, imageURL, importDoc, save } from './files'

const key = (id: string) => 'doc:' + id
const historyKey = (id: string) => 'history:' + id
const demo = () => ({ ...empty(), body: generateJSON(sample, extensions), title: 'Разделы философии' })
async function persist(d: Doc, checkpoint = false) {
  const data: [string, unknown][] = [
    [key(d.id), d],
    ['current', d.id],
  ]
  if (checkpoint) {
    const versions = (await get<Doc[]>(historyKey(d.id))) || []
    if (versions[0]?.time !== d.time) data.push([historyKey(d.id), [d, ...versions].slice(0, 8)])
  }
  await setMany(data)
}
function Workspace({
  initial,
  open,
  notify,
}: {
  initial: Doc
  open: (doc: Doc) => void
  notify: (s: string) => void
}) {
  const [doc, setDoc] = useState(initial),
    [saved, status] = useState('Сохранение…'),
    [busy, progress] = useState('')
  const [list, showList] = useState<Doc[]>([]),
    [versions, history] = useState<Doc[]>([])
  const [modal, show] = useState(''),
    [menu, display] = useState<Menu>(null),
    [tab, switchTo] = useState('input'),
    [draw, setDraw] = useState(false)
  const [pages, setPages] = useState<Page[]>([]),
    [index, go] = useState(0),
    [refreshing, refresh] = useState(true),
    [failure, error] = useState('')
  const upload = useRef<HTMLInputElement>(null),
    backup = useRef<HTMLInputElement>(null),
    lastCheckpoint = useRef(0),
    latest = useRef(doc)
  const update = useCallback((v: Partial<Doc>) => {
    setDoc((d) => ({ ...d, ...v, time: Date.now() }))
  }, [])
  const editor = useEditor({
    extensions,
    content: initial.body,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { 'aria-label': 'Текст конспекта', role: 'textbox', spellcheck: 'false' },
      transformPastedHTML: cleanHTML,
      handlePaste(_, ev) {
        const clip = ev.clipboardData,
          text = clip?.getData('text/plain') || '',
          file = clip?.files[0]
        if (file?.type.startsWith('image/') && !text) {
          void run(async () => {
            const src = await imageURL(file)
            editor?.chain().focus().setImage({ src }).run()
          })
          return true
        }
        if (!clip?.getData('text/html') && /^(#{1,3} |[-*] |\d+\. |\|.+\|)|\*\*[^*]+\*\*/m.test(text)) {
          if (editor) pasteText(editor, text, true)
          return true
        }
        return false
      },
      handleDrop(_, ev) {
        const f = ev.dataTransfer?.files[0]
        if (!f) return false
        void load(f)
        return true
      },
    },
    onUpdate({ editor: e }) {
      update({ body: e.getJSON() })
    },
  })
  latest.current = doc
  const close = useCallback(() => display(null), [])
  function toggle(id: string, ev: MouseEvent) {
    display(menu?.id === id ? null : { id, anchor: ev.currentTarget.getBoundingClientRect() })
  }
  const page = Math.min(index, Math.max(0, pages.length - 1)),
    isEmpty = !!editor?.isEmpty && !doc.sketches.length
  async function run(job: () => Promise<void>) {
    try {
      progress('Подготовка…')
      await job()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось выполнить действие')
    } finally {
      progress('')
    }
  }
  async function store(manual = false) {
    const d = latest.current,
      checkpoint = manual || Date.now() - lastCheckpoint.current > 120000
    try {
      await persist(d, checkpoint)
      if (checkpoint) lastCheckpoint.current = Date.now()
      if (latest.current === d) status('Сохранено')
      if (manual) notify('Версия сохранена в браузере')
    } catch {
      status('Не сохранено')
      if (manual) notify('Не удалось сохранить. Скачайте копию в меню «Документы».')
    }
  }
  useEffect(() => {
    status('Сохранение…')
    const id = setTimeout(() => void store(), 430)
    return () => clearTimeout(id)
  }, [doc])
  useEffect(() => {
    const hide = () => {
      if (document.hidden) void store()
    }
    document.addEventListener('visibilitychange', hide)
    return () => document.removeEventListener('visibilitychange', hide)
  }, [])
  useEffect(() => {
    let alive = true
    refresh(true)
    error('')
    const id = setTimeout(async () => {
      try {
        const result = await layout(doc.body, doc.s)
        if (alive) {
          setPages(result)
          go((n) => Math.min(n, result.length - 1))
        }
      } catch (e) {
        if (alive) error(e instanceof Error ? e.message : 'Ошибка предпросмотра')
      } finally {
        if (alive) refresh(false)
      }
    }, 80)
    return () => {
      alive = false
      clearTimeout(id)
    }
  }, [doc.body, doc.s])
  async function files() {
    close()
    await store()
    try {
      const docs = await Promise.all(
        (await keys<string>()).filter((k) => k.startsWith('doc:')).map((k) => get<Doc>(k)),
      )
      showList(docs.filter((d): d is Doc => !!d).sort((a, b) => b.time - a.time))
      history((await get<Doc[]>(historyKey(doc.id))) || [])
    } catch {
      showList([doc])
    }
    show('files')
  }
  async function change(d: Doc) {
    await store()
    open(d)
  }
  function exportPanel() {
    close()
    if (isEmpty) {
      notify('Введите текст или откройте пример')
      return
    }
    if (refreshing || failure) {
      notify(failure || 'Дождитесь обновления страниц')
      return
    }
    show('export')
  }
  async function load(f: File) {
    if (!editor) return
    await run(async () => {
      progress('Чтение файла…')
      if (/\.md$/i.test(f.name)) pasteText(editor, await f.text(), true)
      else {
        const html = cleanHTML(await importDoc(f, progress))
        if (!html.replace(/<[^>]*>/g, '').trim() && !html.includes('<img'))
          throw Error('В файле не найден текст')
        editor.chain().focus().insertContent(html).run()
      }
      if (latest.current.title === 'Новый конспект') update({ title: f.name.replace(/\.[^.]*$/, '') })
      notify('Файл добавлен')
    })
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (modal || busy) return
      if (e.key === 'Escape') {
        close()
        setDraw(false)
        return
      }
      const mod = e.ctrlKey || e.metaKey
      if (mod && ['KeyS', 'KeyO', 'Enter'].includes(e.code)) {
        e.preventDefault()
        if (e.code === 'KeyS') void store(true)
        else if (e.code === 'KeyO') void files()
        else exportPanel()
        return
      }
      if ((e.target as HTMLElement)?.closest('input,textarea,[contenteditable],select')) return
      if (e.key === '?') show('about')
      if (e.key === 'ArrowLeft' && page > 0) go(page - 1)
      if (e.key === 'ArrowRight' && page < pages.length - 1) go(page + 1)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
  if (!editor) return null
  const example = () => {
    editor.commands.setContent(sample)
    update({ title: 'Разделы философии' })
    go(0)
  }
  return (
    <>
      <header>
        <div className="container head">
          <div className="brand">
            <img alt="" src="/pen.svg" />
            Handtext
          </div>
          <i />
          <label className="titleWrap">
            <input
              aria-label="Название документа"
              value={doc.title}
              placeholder="Без названия"
              maxLength={75}
              onChange={(e) => update({ title: e.target.value })}
            />
            <Pencil />
          </label>
          <div className="spacer" />
          <button
            className="saved"
            aria-label="Сохранить версию (Ctrl+S)"
            onClick={() => store(true)}
            title="Сохранить версию (Ctrl+S)"
          >
            {saved === 'Сохранено' ? <CloudCheck /> : <Save />}
            <span>{saved}</span>
          </button>
          <i />
          <button className="help" onClick={() => show('about')}>
            <CircleHelp />
            <span>Помощь</span>
          </button>
        </div>
      </header>
      <main className="container">
        <div className="intro">
          <h1>Напечатанный текст — в рукописные страницы</h1>
        </div>
        <div className={'workspace ' + tab}>
          <div className="topbar">
            <button className="documents" onClick={files}>
              <FolderOpen /> Документы <ChevronDown size={14} />
            </button>
            <i />
            <Tool cls="new" name="Новый документ" action={() => change(empty())}>
              <Plus />
              <span>Новый</span>
            </Tool>
            <div className="spacer" />
            <Tool name="Горячие клавиши" cls="keys" action={() => show('about')}>
              <Keyboard />
            </Tool>
            <button className="primary" onClick={exportPanel}>
              <Download />
              Скачать
              <i />
              <ChevronDown size={14} />
            </button>
          </div>
          <div className="mobileTabs seg">
            <button className={tab === 'input' ? 'on' : ''} onClick={() => switchTo('input')}>
              <PanelLeft />
              Текст
            </button>
            <button className={tab === 'preview' ? 'on' : ''} onClick={() => switchTo('preview')}>
              <BookOpen />
              Просмотр
            </button>
          </div>
          <div className="panes">
            <Input
              e={editor}
              menu={menu}
              toggle={toggle}
              close={close}
              upload={() => upload.current?.click()}
              example={example}
              toast={notify}
              run={run}
            />
            <Preview
              doc={doc}
              pages={pages}
              index={page}
              go={go}
              update={update}
              menu={menu}
              toggle={toggle}
              close={close}
              refreshing={refreshing}
              draw={draw}
              setDraw={setDraw}
              empty={isEmpty}
              example={example}
            />
            {failure && <div className="failure">{failure}</div>}
          </div>
        </div>
      </main>
      <input
        hidden
        ref={upload}
        type="file"
        accept=".docx,.pdf,.pptx,.txt,.md,.png,.jpg,.jpeg,.webp"
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          ev.target.value = ''
          if (f) void load(f)
        }}
      />
      <input
        hidden
        ref={backup}
        type="file"
        accept=".json"
        onChange={(ev) => {
          const f = ev.target.files?.[0]
          ev.target.value = ''
          if (f)
            void run(async () => {
              show('')
              const d = readBackup(await f.text())
              editor.schema.nodeFromJSON(d.body).check()
              await change({ ...d, id: crypto.randomUUID(), time: Date.now() })
            })
        }}
      />
      {modal === 'export' && (
        <ExportPanel
          doc={doc}
          page={page}
          count={pages.length}
          close={() => show('')}
          start={(o) => {
            show('')
            void run(() => download(doc, pages, o, progress))
          }}
        />
      )}
      {modal === 'about' && <About close={() => show('')} />}
      {(modal === 'files' || modal === 'history') && (
        <Modal title={modal === 'files' ? 'Документы' : 'Версии документа'} close={() => show('')}>
          <div className="seg">
            <button className={modal === 'files' ? 'on' : ''} onClick={() => show('files')}>
              <FolderOpen />
              Мои документы
            </button>
            <button className={modal === 'history' ? 'on' : ''} onClick={() => show('history')}>
              <History />
              Версии
            </button>
          </div>
          <div className="doclist">
            {(modal === 'files' ? list : versions).map((v, i) => (
              <div key={i} className="docrow">
                <button
                  onClick={() => {
                    if (modal === 'history')
                      void change({
                        ...v,
                        id: crypto.randomUUID(),
                        title: v.title + ' (версия)',
                        time: Date.now(),
                      })
                    else if (v.id === doc.id) show('')
                    else void change(v)
                  }}
                >
                  <FileText />
                  <span>
                    {v.title || 'Без названия'}
                    <small>{new Date(v.time).toLocaleString('ru')}</small>
                  </span>
                </button>
                {modal === 'files' &&
                  (v.id === doc.id ? (
                    <Check />
                  ) : (
                    <Tool
                      name="Удалить документ"
                      action={async () => {
                        if (confirm(`Удалить «${v.title}» и его версии?`)) {
                          await del(key(v.id))
                          await del(historyKey(v.id))
                          showList(list.filter((x) => x.id !== v.id))
                        }
                      }}
                    >
                      <Trash2 />
                    </Tool>
                  ))}
              </div>
            ))}
          </div>
          {modal === 'files' ? (
            <>
              <div className="row wrap">
                <button
                  className="pill"
                  onClick={() =>
                    save(new Blob([JSON.stringify(doc)], { type: 'application/json' }), doc.title + '.json')
                  }
                >
                  <FileDown />
                  Сохранить JSON
                </button>
                <button className="pill" onClick={() => backup.current?.click()}>
                  <Upload />
                  Открыть JSON
                </button>
              </div>
              <p className="muted">
                Конспекты хранятся в этом браузере. Для переноса на другое устройство сохраните JSON.
              </p>
              <button className="primary full" onClick={() => change(empty())}>
                <FilePlus2 />
                Новый документ
              </button>
            </>
          ) : (
            <p className="muted">
              Нажмите на дату, чтобы открыть копию. Хранятся последние 8 версий. Ctrl+S сохраняет версию
              вручную.
            </p>
          )}
        </Modal>
      )}
      {busy && (
        <div className="busy">
          <div>
            <LoaderCircle />
            {busy}
          </div>
        </div>
      )}
    </>
  )
}
function App() {
  const [current, open] = useState<Doc>(),
    [toast, notify] = useState('')
  useEffect(() => {
    void (async () => {
      try {
        const id = await get<string>('current')
        if (id) {
          const d = await get<Doc>(key(id))
          if (d) {
            open(d)
            return
          }
        }
      } catch {
        notify('Хранилище браузера недоступно')
      }
      open(demo())
    })()
  }, [])
  useEffect(() => {
    if (toast) {
      const handle = setTimeout(() => notify(''), 5200)
      return () => clearTimeout(handle)
    }
  }, [toast])
  return (
    <>
      {current && <Workspace key={current.id} initial={current} open={open} notify={notify} />}
      {toast && (
        <div role="status" className="toast">
          {toast}
          <button onClick={() => notify('')}>
            <X />
          </button>
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
