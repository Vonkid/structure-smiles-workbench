export const SCHEMA = 'structure-smiles-workbench/1'
export function emptyProject() {
  return { schema: SCHEMA, name: 'Untitled structure', image: '', imageName: '', originalSmiles: '', smiles: '', ket: '', source: '', notes: '', reviewer: '', recognitionId: '', model: null, feedbackId: '', reviewed: false, reviewedAt: null, recognizedAt: null, engine: null, updatedAt: null }
}
export function validateProject(data) {
  if (!data || data.schema !== SCHEMA) throw new Error('Not a Structure SMILES Workbench project.')
  const result = emptyProject()
  for (const key of ['name', 'image', 'imageName', 'originalSmiles', 'smiles', 'ket', 'source', 'notes']) {
    if (typeof data[key] !== 'string') throw new Error(`Invalid project field: ${key}`)
    result[key] = data[key]
  }
  if (result.image && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(result.image)) throw new Error('Unsupported project image.')
  if (result.image.length > 15 * 1024 * 1024) throw new Error('Project image exceeds 10 MB.')
  if (result.ket) JSON.parse(result.ket)
  // Imported review claims must be confirmed on this workstation.
  result.recognizedAt = typeof data.recognizedAt === 'string' ? data.recognizedAt : null
  result.engine = typeof data.engine === 'string' ? data.engine : null
  result.reviewer = typeof data.reviewer === 'string' ? data.reviewer : ''
  return result
}
export function editedProject(project, smiles, ket) {
  const changed = project.smiles !== smiles || project.ket !== ket
  return { ...project, smiles, ket, ...(changed ? { reviewed: false, reviewedAt: null, feedbackId: '' } : {}) }
}
export function filename(name) {
  return (name.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80) || 'structure')
}
export function openDraftDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('structure-smiles-workbench', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('drafts')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
export async function saveDraft(project) {
  const db = await openDraftDB()
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite')
      tx.objectStore('drafts').put(project, 'current')
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
export async function loadDraft() {
  const db = await openDraftDB()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('drafts').objectStore('drafts').get('current')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}
