import { createStore, delMany, getMany, keys } from 'idb-keyval'
import { strToU8, zip } from 'fflate'
import { save } from './files'
import type { Doc } from './model'

// The previous version stored documents in idb-keyval's default store.
const store = createStore('keyval-store', 'keyval')

async function legacyKeys() {
  return (await keys(store)).filter(
    (key): key is string => typeof key === 'string' && (key.startsWith('doc:') || key.startsWith('history:')),
  )
}

export async function hasLegacyDocuments() {
  return (await legacyKeys()).length > 0
}

export async function archiveLegacyDocuments() {
  const oldKeys = await legacyKeys()
  const values = await getMany<Doc | Doc[]>(oldKeys, store)
  const files: Record<string, Uint8Array> = {}
  for (const [i, value] of values.entries()) {
    const entries = Array.isArray(value) ? value : value ? [value] : []
    const folder = oldKeys[i].startsWith('history:') ? 'versions' : 'documents'
    for (const [j, doc] of entries.entries()) {
      const title = (doc.title || 'Конспект').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 75)
      files[`${folder}/${i + 1}-${j + 1}-${title}.json`] = strToU8(JSON.stringify(doc))
    }
  }
  if (!Object.keys(files).length) throw Error('Прежние конспекты не найдены')
  const archive = await new Promise<Uint8Array>((resolve, reject) => {
    zip(files, (error, data) => (error ? reject(error) : resolve(data)))
  })
  save(new Blob([new Uint8Array(archive)], { type: 'application/zip' }), 'handtext-backup.zip')
}

export async function clearLegacyDocuments() {
  await delMany(['current', ...(await legacyKeys())], store)
}
