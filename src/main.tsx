import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { useEditor } from '@tiptap/react'
import {
  BookOpen,
  ChevronDown,
  CircleHelp,
  Download,
  FileDown,
  FolderOpen,
  Keyboard,
  LoaderCircle,
  PanelLeft,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import './style.css'
import { type Doc, empty, sample, readBackup, savePreferences } from './model'
import { loadHand } from './handwriting'
import { layout, type Page } from './layout'
import { About, ExportPanel, Modal, Tool } from './ui'
import { Input, extensions, cleanHTML, pasteText, type Menu } from './Editor'
import { Preview } from './Preview'
import { download, imageURL, importDoc, save } from './files'

function Workspace({
  initial,
  open,
  notify,
  legacy,
  removeLegacy,
}: {
  initial: Doc
  open: (doc: Doc) => void
  notify: (s: string) => void
  legacy: boolean
  removeLegacy: () => void
}) {
  const [doc, setDoc] = useState(initial),
    [savedTime, setSavedTime] = useState(initial.time),
    [busy, progress] = useState('')
  const [modal, show] = useState(''),
    [menu, display] = useState<Menu>(null),
    [tab, switchTo] = useState('input'),
    [draw, setDraw] = useState(false)
  const [layoutResult, setLayout] = useState<{ body: Doc['body']; s: Doc['s']; pages: Page[] }>(),
    [index, go] = useState(0),
    [failure, error] = useState('')
  const upload = useRef<HTMLInputElement>(null),
    backup = useRef<HTMLInputElement>(null),
    latest = useRef(doc),
    running = useRef(false),
    pendingHand = useRef(0)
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
  const pages = layoutResult?.pages ?? []
  const refreshing = layoutResult?.body !== doc.body || layoutResult?.s !== doc.s
  const page = Math.min(index, Math.max(0, pages.length - 1)),
    isEmpty = !!editor?.isEmpty && !doc.sketches.length,
    dirty =
      doc.time !== savedTime &&
      (!isEmpty || initial.body.content?.some((node) => node.content?.length) || initial.sketches.length > 0)
  async function run(job: () => Promise<void>) {
    if (running.current) return
    running.current = true
    try {
      progress('Подготовка…')
      await job()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Не удалось выполнить действие')
    } finally {
      running.current = false
      progress('')
    }
  }
  function saveBackup() {
    const d = latest.current,
      name = (d.title.trim() || 'Конспект').replace(/[<>:"/\\|?*]/g, '_')
    save(new Blob([JSON.stringify(d)], { type: 'application/json' }), name + '.json')
    setSavedTime(d.time)
  }
  useEffect(() => {
    savePreferences(doc.s)
  }, [doc.s])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  useEffect(() => {
    const controller = new AbortController()
    error('')
    const id = setTimeout(async () => {
      try {
        const result = await layout(doc.body, doc.s, controller.signal)
        if (!controller.signal.aborted) {
          setLayout({ body: doc.body, s: doc.s, pages: result })
          go((n) => Math.min(n, result.length - 1))
        }
      } catch (e) {
        if (!controller.signal.aborted) error(e instanceof Error ? e.message : 'Ошибка предпросмотра')
      }
    }, 80)
    return () => {
      controller.abort()
      clearTimeout(id)
    }
  }, [doc.body, doc.s])
  function files() {
    close()
    show('files')
  }
  function canReplace() {
    return (
      !dirty || confirm('Заменить текущий конспект? Если нужна редактируемая копия, сначала сохраните JSON.')
    )
  }
  function change(d: Doc) {
    if (canReplace()) open(d)
  }
  async function selectHand(hand: number) {
    const request = ++pendingHand.current
    try {
      await loadHand(hand)
      if (request === pendingHand.current) {
        setDoc((current) => ({ ...current, s: { ...current.s, hand }, time: Date.now() }))
      }
    } catch (e) {
      if (request === pendingHand.current) notify((e as Error).message)
    }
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
        if (e.code === 'KeyS') saveBackup()
        else if (e.code === 'KeyO') backup.current?.click()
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
    if (!canReplace()) return
    editor.commands.setContent(sample)
    update({ title: 'Разделы философии' })
    go(0)
  }
  return (
    <>
      <header>
        <div className="container head">
          <div className="brand">
            <img alt="" src={`${import.meta.env.BASE_URL}pen.svg`} />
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
        {legacy && (
          <button className="link legacyNotice" onClick={() => show('legacy')}>
            В браузере есть конспекты из старой версии
          </button>
        )}
        <div className={'workspace ' + tab}>
          <div className="topbar">
            <button className="documents" onClick={files}>
              <FolderOpen /> JSON <ChevronDown size={14} />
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
              layoutSettings={layoutResult?.s}
              index={page}
              go={go}
              update={update}
              menu={menu}
              toggle={toggle}
              close={close}
              refreshing={refreshing && !failure}
              draw={draw}
              setDraw={setDraw}
              empty={isEmpty}
              example={example}
              selectHand={selectHand}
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
              change({ ...d, id: crypto.randomUUID(), time: Date.now() })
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
      {modal === 'files' && (
        <Modal title="Редактируемый файл" close={() => show('')}>
          <p>Конспект открыт только в этой вкладке. Сохраните JSON, чтобы позже продолжить редактирование.</p>
          <div className="row wrap">
            <button className="pill" onClick={saveBackup}>
              <FileDown /> Сохранить JSON
            </button>
            <button className="pill" onClick={() => backup.current?.click()}>
              <Upload /> Открыть JSON
            </button>
          </div>
        </Modal>
      )}
      {modal === 'legacy' && (
        <Modal title="Конспекты из старой версии" close={() => show('')}>
          <p>
            Редактор больше не сохраняет конспекты. Скачайте архив с прежними документами и их версиями,
            прежде чем очищать хранилище.
          </p>
          <div className="row wrap">
            <button
              className="pill"
              disabled={!!busy}
              onClick={() =>
                void run(async () => {
                  const { archiveLegacyDocuments } = await import('./legacy')
                  await archiveLegacyDocuments()
                })
              }
            >
              <FileDown /> Скачать архив JSON
            </button>
            <button
              className="pill"
              disabled={!!busy}
              onClick={() => {
                if (
                  confirm(
                    'Удалить прежние конспекты и их версии из этого браузера? Восстановить их можно будет только из скачанного архива.',
                  )
                ) {
                  void run(async () => {
                    const { clearLegacyDocuments } = await import('./legacy')
                    await clearLegacyDocuments()
                    show('')
                    removeLegacy()
                    notify('Прежние конспекты удалены из браузера')
                  })
                }
              }}
            >
              <Trash2 /> Удалить старые данные
            </button>
          </div>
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
  const [current, open] = useState(empty),
    [toast, notify] = useState(''),
    [legacy, setLegacy] = useState(false)
  useEffect(() => {
    void (async () => {
      try {
        if (
          typeof indexedDB.databases === 'function' &&
          !(await indexedDB.databases()).some((database) => database.name === 'keyval-store')
        )
          return
        const { hasLegacyDocuments } = await import('./legacy')
        setLegacy(await hasLegacyDocuments())
      } catch {
        // The current document never needs IndexedDB.
      }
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
      <Workspace
        key={current.id}
        initial={current}
        open={open}
        notify={notify}
        legacy={legacy}
        removeLegacy={() => setLegacy(false)}
      />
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
