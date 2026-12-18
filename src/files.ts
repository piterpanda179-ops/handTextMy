import { strFromU8, unzipSync, Zip, ZipPassThrough } from 'fflate'
import { dimensions, type Doc } from './model'
import { render } from './render'
import type { Page } from './layout'

declare const __OCR_BASE__: string

export function save(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
export function range(str: string, count: number) {
  if (!str.trim()) return Array.from({ length: count }, (_, i) => i)
  const set = new Set<number>()
  for (const part of str.split(',')) {
    const m = part.match(/^\s*(\d+)\s*(?:[-–—]\s*(\d+))?\s*$/)
    if (!m || +m[1] < 1 || +(m[2] || m[1]) > count || +m[2] < +m[1])
      throw Error(
        count === 1
          ? 'В документе только одна страница. Укажите 1 или очистите поле.'
          : `Укажите номера страниц от 1 до ${count}`,
      )
    for (let i = +m[1]; i <= +(m[2] || m[1]); i++) set.add(i - 1)
  }
  return [...set]
}
export const exportDefaults = { format: 'JPG', quality: 3069, zip: true, transparent: false, selection: '' }
type Progress = (text: string) => void
export async function download(doc: Doc, pages: Page[], options: typeof exportDefaults, progress: Progress) {
  const { s, sketches } = doc,
    { w, h } = dimensions(s),
    ids = range(options.selection, pages.length)
  const name = (doc.title.trim() || 'Конспект').replace(/[<>:"/\\|?*]/g, '_')
  const pdf = options.format === 'PDF' ? await (await import('pdf-lib')).PDFDocument.create() : null
  const img = options.format === 'PNG' ? 'png' : 'jpeg'
  const chunks: BlobPart[] = []
  const archive =
    !pdf && ids.length > 1 && options.zip
      ? new Zip((error, chunk) => {
          if (error) throw error
          chunks.push(
            chunk.buffer instanceof ArrayBuffer && chunk.byteLength === chunk.buffer.byteLength
              ? chunk.buffer
              : new Uint8Array(chunk),
          )
        })
      : null
  const canvas = document.createElement('canvas')
  try {
    for (const [i, n] of ids.entries()) {
      progress(`Создание страниц: ${i + 1} из ${ids.length}`)
      render(canvas, pages[n], s, n, sketches, options.quality, img === 'png' && options.transparent)
      const blob = await new Promise<Blob>((ok, fail) =>
        canvas.toBlob(
          (b) =>
            b ? ok(b) : fail(Error('Не удалось создать страницу. Попробуйте выгрузить документ частями.')),
          `image/${img}`,
          0.96,
        ),
      )
      const label = `${name}-${n + 1}.${img === 'jpeg' ? 'jpg' : 'png'}`
      if (pdf) {
        const picture = await pdf.embedJpg(await blob.arrayBuffer()),
          width = (w * 72) / 25.4,
          height = (h * 72) / 25.4
        pdf.addPage([width, height]).drawImage(picture, { width, height, x: 0, y: 0 })
      } else if (archive) {
        const entry = new ZipPassThrough(label)
        archive.add(entry)
        entry.push(new Uint8Array(await blob.arrayBuffer()), true)
      } else save(blob, label)
    }
  } finally {
    canvas.width = canvas.height = 0
  }
  if (pdf) {
    const bytes = await pdf.save()
    save(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), name + '.pdf')
  }
  if (archive) {
    archive.end()
    save(new Blob(chunks, { type: 'application/zip' }), name + '.zip')
  }
}

const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const paragraphs = (s: string) =>
  s
    .split(/\r?\n/)
    .map((l) => `<p>${escaped(l)}</p>`)
    .join('')
export async function imageURL(f: Blob) {
  const bitmap = await createImageBitmap(f),
    c = document.createElement('canvas'),
    z = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height))
  c.width = bitmap.width * z
  c.height = bitmap.height * z
  c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height)
  try {
    return c.toDataURL('image/png')
  } finally {
    bitmap.close()
    c.width = c.height = 0
  }
}
export async function importDoc(f: File, progress: Progress) {
  const ext = f.name.split('.').pop()!.toLowerCase()
  if (f.size > 50 * 1024 * 1024) throw Error('Размер файла превышает 50 МБ')
  if (ext === 'docx')
    return (await (await import('mammoth')).convertToHtml({ arrayBuffer: await f.arrayBuffer() })).value
  if (ext === 'txt') return paragraphs(await f.text())
  if (ext === 'pptx') {
    const slides = unzipSync(new Uint8Array(await f.arrayBuffer()), {
      filter: (x) => /^ppt\/slides\/slide\d+\.xml$/.test(x.name),
    })
    return Object.keys(slides)
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .map((file) => {
        const xml = new DOMParser().parseFromString(strFromU8(slides[file]), 'application/xml')
        return Array.from(xml.getElementsByTagNameNS('*', 'p'))
          .map((p, i) => {
            const tag = i ? 'p' : 'h2'
            return `<${tag}>${escaped(p.textContent || '')}</${tag}>`
          })
          .join('')
      })
      .join('')
  }
  let worker: import('tesseract.js').Worker | undefined
  async function ocr(src: File | HTMLCanvasElement) {
    if (!worker) {
      const { createWorker } = await import('tesseract.js')
      const base = new URL(`${import.meta.env.BASE_URL}${__OCR_BASE__}`, location.origin).href
      worker = await createWorker('rus+eng', 1, {
        workerPath: base + '/worker.min.js',
        corePath: base,
        langPath: base,
        logger: (e) => {
          if (e.status === 'recognizing text') progress(`Распознавание: ${Math.round(100 * e.progress)}%`)
        },
      })
    }
    return paragraphs((await worker.recognize(src)).data.text.trim())
  }
  try {
    if (f.type.startsWith('image/')) return await ocr(f)
    if (ext === 'pdf') {
      const pdfjs = await import('pdfjs-dist')
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
      const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer(), useSystemFonts: true }).promise
      let html = ''
      try {
        for (let i = 1; i <= pdf.numPages; i++) {
          progress(`Чтение PDF: ${i} из ${pdf.numPages}`)
          const page = await pdf.getPage(i),
            data = await page.getTextContent()
          const text = data.items
            .map((t) => ('str' in t ? t.str + (t.hasEOL ? '\n' : '') : ''))
            .join('')
            .trim()
          try {
            if (text) html += paragraphs(text)
            else {
              const canvas = document.createElement('canvas'),
                viewport = page.getViewport({ scale: 2 })
              canvas.width = viewport.width
              canvas.height = viewport.height
              try {
                await page.render({ canvas, viewport }).promise
                html += await ocr(canvas)
              } finally {
                canvas.width = canvas.height = 0
              }
            }
          } finally {
            page.cleanup()
          }
        }
      } finally {
        await pdf.destroy()
      }
      return html
    }
    throw Error('Выберите PDF, DOCX, PPTX, TXT, Markdown или изображение')
  } finally {
    await worker?.terminate()
  }
}
