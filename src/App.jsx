import { useEffect, useRef, useState } from 'react'
import { Editor } from 'ketcher-react'
import { StandaloneStructServiceProvider } from 'ketcher-standalone'
import { Upload, FolderOpen, Download, Copy, ScanLine, Plus, Check, Image, FileJson, Search } from 'lucide-react'
import 'ketcher-react/dist/index.css'
import { emptyProject, editedProject, filename, loadDraft, saveDraft, validateProject } from './project.mjs'
import ReaxysDialog from './ReaxysDialog'
import { reviewedSnapshotMatches } from './reaxys.mjs'

const provider = new StandaloneStructServiceProvider()
const readFile = file => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(new Error('Could not read the file.'))
  reader.readAsDataURL(file)
})
function download(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function App() {
  const [project, setProject] = useState(emptyProject)
  const current = useRef(project)
  const editor = useRef(null)
  const readyResolve = useRef(null)
  const readyPromise = useRef(null)
  if (!readyPromise.current) readyPromise.current = new Promise(resolve => { readyResolve.current = resolve })
  const generation = useRef(0)
  const revision = useRef(0)
  const applying = useRef(false)
  const controller = useRef(null)
  const busyRef = useRef(false)
  const captureTimer = useRef(null)
  const imageInput = useRef(null)
  const projectInput = useRef(null)
  const [ready, setReady] = useState(false)
  const [hydrated, setHydrated] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [saveStatus, setSaveStatus] = useState('Opening workspace')
  const [smilesInput, setSmilesInput] = useState('')
  const [engine, setEngine] = useState('Checking recognizer')
  const [collectFeedback, setCollectFeedback] = useState(true)
  const [feedbackCount, setFeedbackCount] = useState(null)
  const [handoff, setHandoff] = useState(null)
  const [preparingSearch, setPreparingSearch] = useState(false)

  function update(next) {
    const value = typeof next === 'function' ? next(current.current) : next
    current.current = { ...value, updatedAt: new Date().toISOString() }
    setProject(current.current)
    setHandoff(previous => reviewedSnapshotMatches(current.current, previous) ? previous : null)
  }
  function editMetadata(field, value) {
    revision.current++
    update(p => ({ ...p, [field]: value, feedbackId: '', reviewed: false, reviewedAt: null }))
  }
  async function capture() {
    const rev = revision.current, gen = generation.current
    const [smiles, ket] = await Promise.all([editor.current.getSmiles(), editor.current.getKet()])
    if (gen !== generation.current || rev !== revision.current) return null
    update(p => editedProject(p, smiles, ket))
    return current.current
  }
  function changed() {
    if (applying.current) return
    revision.current++
    update(p => ({ ...p, reviewed: false, reviewedAt: null }))
    clearTimeout(captureTimer.current)
    captureTimer.current = setTimeout(() => capture().catch(e => setMessage(e.message)), 200)
  }
  async function applyStructure(structure) {
    applying.current = true
    revision.current++
    try { await editor.current.setMolecule(structure || '') }
    finally { applying.current = false }
    return capture()
  }
  useEffect(() => {
    let stopped = false
    async function restore() {
      try {
        const saved = await loadDraft()
        await readyPromise.current
        if (stopped) return
        if (saved) {
          const restored = { ...validateProject(saved), recognitionId: saved.recognitionId || '', model: saved.model || null }
          update(restored)
          await applyStructure(restored.ket || restored.smiles)
        }
      } catch (e) { setMessage(`Draft could not be restored: ${e.message}`) }
      finally { if (!stopped) setHydrated(true) }
    }
    restore()
    return () => { stopped = true; controller.current?.abort(); clearTimeout(captureTimer.current) }
  }, [])
  useEffect(() => {
    if (!hydrated) return
    let active = true
    setSaveStatus('Saving locally')
    saveDraft(project).then(() => { if (active) setSaveStatus('Saved on this browser') })
      .catch(() => { if (active) setSaveStatus('Local save failed. Export project.') })
    return () => { active = false }
  }, [project, hydrated])
  useEffect(() => {
    async function health() {
      try {
        const response = await fetch('/api/health')
        const data = await response.json()
        setEngine(data.status === 'ready' ? 'Recognizer ready' : data.status === 'loading' ? 'Recognizer loading' : data.status === 'error' ? 'Recognizer unavailable' : 'Recognizer on demand')
        const counts = await (await fetch('/api/feedback/summary')).json()
        setFeedbackCount(counts.images)
      } catch { setEngine('Recognizer offline') }
    }
    health()
    const interval = setInterval(health, 10000)
    return () => clearInterval(interval)
  }, [])
  useEffect(() => {
    const paste = event => {
      if (busyRef.current || !hydrated) return
      const image = [...(event.clipboardData?.items || [])].find(item => item.type.startsWith('image/'))
      if (image) { event.preventDefault(); acceptImage(image.getAsFile()) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [hydrated])

  async function acceptImage(file) {
    if (!file || busyRef.current) return
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPEG or WebP image.')
      if (file.size > 10 * 1024 * 1024) throw new Error('Image must be smaller than 10 MB.')
      const gen = ++generation.current
      const image = await readFile(file)
      if (gen !== generation.current) return
      update(p => ({ ...p, image, imageName: file.name || 'clipboard.png', originalSmiles: '', recognizedAt: null, engine: null, recognitionId: '', model: null, feedbackId: '', reviewed: false, reviewedAt: null }))
      setMessage('Image ready for recognition.')
    } catch (e) { setMessage(e.message) }
  }
  async function recognize() {
    if (busyRef.current || !current.current.image) return
    busyRef.current = true; setBusy(true); setMessage('Recognizing structure. First use may download and load model weights.')
    const gen = generation.current, rev = revision.current
    controller.current = new AbortController()
    try {
      const blob = await (await fetch(current.current.image)).blob()
      const body = new FormData(); body.append('file', blob, current.current.imageName)
      const response = await fetch('/api/recognize', { method: 'POST', body, signal: controller.current.signal })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Recognition failed.')
      if (gen !== generation.current || rev !== revision.current) { setMessage('Structure changed during recognition. Result was not applied.'); return }
      update(p => ({ ...p, originalSmiles: data.smiles, recognizedAt: new Date().toISOString(), engine: data.engine, recognitionId: data.recognition_id || '', model: data.model || null, feedbackId: '', reviewed: false, reviewedAt: null }))
      await applyStructure(data.smiles)
      setMessage('Recognition complete. Compare the editable structure with the source image.')
    } catch (e) { setMessage(e.name === 'AbortError' ? 'Recognition cancelled.' : e.message) }
    finally { busyRef.current = false; setBusy(false) }
  }
  async function newProject() {
    if (!window.confirm('Start a new structure? Export the current project first if you need to keep it.')) return
    generation.current++
    controller.current?.abort()
    update(emptyProject()); setSmilesInput('')
    await applyStructure(''); setMessage('New structure')
  }
  async function importProject(file) {
    if (!file) return
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('Project file exceeds 20 MB.')
      const incoming = validateProject(JSON.parse(await file.text()))
      if (!window.confirm('Open this project and replace the current draft?')) return
      generation.current++; controller.current?.abort()
      update(incoming); await applyStructure(incoming.ket || incoming.smiles)
      setMessage('Project opened. Please confirm the structure before reviewed export.')
    } catch (e) { setMessage(e.message) }
  }
  async function confirmStructure() {
    if (busyRef.current) return
    busyRef.current = true; setBusy(true)
    try {
      const value = await capture()
      if (!value?.smiles.trim()) throw new Error('The structure is empty or changed. Try again.')
      const gen = generation.current, rev = revision.current
      let feedbackId = ''
      if (collectFeedback && value.image) {
        const response = await fetch('/api/feedback', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: value.image, smiles: value.smiles, ket: value.ket,
            recognition_id: value.recognitionId, original_smiles: value.originalSmiles,
            name: value.name, source: value.source, reviewer: value.reviewer, notes: value.notes, human_confirmed: true }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'Could not save the correction. Your draft is retained.')
        feedbackId = result.event_id
        const counts = await (await fetch('/api/feedback/summary')).json()
        setFeedbackCount(counts.images)
      }
      if (gen !== generation.current || rev !== revision.current) { setMessage('The confirmed snapshot was saved; the current structure has changed and needs review.'); return }
      update(p => ({ ...p, reviewed: true, reviewedAt: new Date().toISOString(), feedbackId }))
      setMessage(feedbackId ? 'Structure confirmed and saved to the local correction dataset.' : 'Marked as visually checked.')
    } catch (e) { setMessage(e.message) }
    finally { busyRef.current = false; setBusy(false) }
  }
  async function exportProject() {
    try {
      const value = await capture()
      if (!value) throw new Error('Structure changed. Please export again.')
      download(JSON.stringify(value, null, 2), 'application/json', `${filename(value.name)}.structure.json`)
    } catch (e) { setMessage(e.message) }
  }
  async function exportSmiles(copy = false) {
    try {
      const value = await capture()
      if (!value?.smiles) throw new Error('No structure to export.')
      if (copy) { await navigator.clipboard.writeText(value.smiles); setMessage('SMILES copied.') }
      else download(value.smiles + '\n', 'chemical/x-daylight-smiles', `${filename(value.name)}.${value.reviewed ? 'reviewed' : 'draft'}.smi`)
    } catch (e) { setMessage(e.message) }
  }
  async function prepareReaxys() {
    if (busyRef.current || !current.current.reviewed) return
    busyRef.current = true; setPreparingSearch(true)
    try {
      const value = await capture()
      if (!value?.reviewed) throw new Error('Confirm the current structure before searching Reaxys.')
      const gen = generation.current, rev = revision.current
      let molfile = ''
      try { molfile = await editor.current.getMolfile() } catch { /* SMILES remains a valid handoff option. */ }
      if (gen !== generation.current || rev !== revision.current || !reviewedSnapshotMatches(current.current, value)) throw new Error('Structure changed. Confirm it again before searching.')
      setHandoff({ ...value, molfile })
    } catch (e) { setMessage(e.message) }
    finally { busyRef.current = false; setPreparingSearch(false) }
  }
  const disabled = !ready || !hydrated || busy || preparingSearch
  return <div className="workbench">
    <header><div><h1>Structure SMILES Workbench</h1><span className="save-status" role="status">{saveStatus}</span></div>
      <nav aria-label="Project"><button onClick={newProject} disabled={disabled}><Plus size={16}/>New</button><button onClick={() => projectInput.current.click()} disabled={disabled}><FolderOpen size={16}/>Open</button><button onClick={exportProject} disabled={disabled}><FileJson size={16}/>Export project</button></nav>
    </header>
    <div className="metadata"><label>Structure name<input value={project.name} onChange={e => editMetadata('name', e.target.value)}/></label><label>Source / DOI<input value={project.source} onChange={e => editMetadata('source', e.target.value)}/></label><span className="engine">{engine}</span></div>
    <main>
      <section className="source"><div className="section-title"><h2>Source image</h2><button title="Upload image" aria-label="Upload image" disabled={disabled} onClick={() => imageInput.current.click()}><Upload size={17}/></button></div>
        <div className="image-area" tabIndex={0} aria-label="Source image drop area" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!disabled) acceptImage(e.dataTransfer.files[0]) }}>
          {project.image ? <img src={project.image} alt="Original chemical structure"/> : <button className="empty-image" disabled={disabled} onClick={() => imageInput.current.click()}><Image size={32}/><span>Add structure image</span></button>}
        </div>
        <div className="image-actions"><span title={project.imageName}>{project.imageName || 'No image selected'}</span><button className="primary" disabled={disabled || !project.image} onClick={recognize}><ScanLine size={16}/>{busy ? 'Recognizing...' : 'Recognize'}</button></div>
        <label className="notes">Review notes<textarea value={project.notes} onChange={e => editMetadata('notes', e.target.value)}/></label>
        <div className="feedback"><label>Reviewer<input value={project.reviewer} onChange={e => editMetadata('reviewer', e.target.value)}/></label><label className="checkbox"><input type="checkbox" checked={collectFeedback} onChange={e => { setCollectFeedback(e.target.checked); revision.current++; update(p => ({ ...p, reviewed: false, reviewedAt: null })) }}/>Save confirmed image / SMILES pair locally</label><a href="/api/feedback/export">Export corrections{feedbackCount !== null ? ` (${feedbackCount} images)` : ''}</a></div>
      </section>
      <section className="structure"><div className="section-title"><h2>Editable structure</h2><span className={project.reviewed ? 'reviewed' : 'unreviewed'}>{project.reviewed ? 'Visually checked' : 'Not reviewed'}</span></div>
        <div className="editor"><Editor staticResourcesUrl="" structServiceProvider={provider} onInit={ketcher => { editor.current = ketcher; ketcher.editor.subscribe('change', changed); setReady(true); readyResolve.current() }}/></div>
      </section>
    </main>
    <footer><div className="result"><label>SMILES<textarea aria-label="Result SMILES" readOnly value={project.smiles}/></label><div className="export-actions"><button title="Copy SMILES" aria-label="Copy SMILES" disabled={disabled || !project.smiles} onClick={() => exportSmiles(true)}><Copy size={16}/></button><button disabled={disabled || !project.smiles} onClick={() => exportSmiles(false)}><Download size={16}/>Export SMILES</button><button className="primary" disabled={disabled || !project.smiles || project.reviewed} onClick={confirmStructure}><Check size={16}/>Confirm structure</button><button disabled={disabled || !project.reviewed || !project.smiles} title={project.reviewed ? 'Search the reviewed structure in Reaxys' : 'Confirm the structure before searching'} onClick={prepareReaxys}><Search size={16}/>Search Reaxys</button></div></div>
      <div className="message" role="status">{message}</div>
      <details><summary>SMILES input &amp; recognition details</summary><div className="details-grid"><div><label>Import SMILES<textarea aria-label="Import SMILES" value={smilesInput} onChange={e => setSmilesInput(e.target.value)}/></label><button disabled={disabled || !smilesInput.trim()} onClick={() => applyStructure(smilesInput).catch(e => setMessage(e.message))}>Load structure</button></div><label>Original recognition<textarea readOnly value={project.originalSmiles}/><span>{project.engine || 'No recognition recorded'}</span></label></div></details>
    </footer>
    {handoff && <ReaxysDialog snapshot={handoff} onClose={() => setHandoff(null)} isCurrent={value => reviewedSnapshotMatches(current.current, value)} onDownload={value => download(value.molfile, 'chemical/x-mdl-molfile', `${filename(value.name)}.reviewed.mol`)}/>}
    <input ref={imageInput} data-testid="image-file" type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => { acceptImage(e.target.files[0]); e.target.value = '' }}/>
    <input ref={projectInput} data-testid="project-file" type="file" accept=".json" hidden onChange={e => { importProject(e.target.files[0]); e.target.value = '' }}/>
  </div>
}
