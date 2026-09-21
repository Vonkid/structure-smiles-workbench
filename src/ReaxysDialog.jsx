import { useEffect, useRef, useState } from 'react'
import { Copy, Download, ExternalLink, X } from 'lucide-react'
import { buildReaxysLink, REAXYS_HOME } from './reaxys.mjs'

export default function ReaxysDialog({ snapshot, onClose, isCurrent, onDownload }) {
  const dialog = useRef(null)
  const [mode, setMode] = useState('exact')
  const [stereo, setStereo] = useState(true)
  const [notice, setNotice] = useState('')
  let href = '', linkError = ''
  try { href = buildReaxysLink(snapshot.smiles, mode, stereo) }
  catch (error) { linkError = error.message }
  useEffect(() => {
    dialog.current.showModal()
    return () => dialog.current?.close()
  }, [])
  function guard(event) {
    if (isCurrent(snapshot)) return true
    event?.preventDefault()
    onClose()
    return false
  }
  async function copy() {
    if (!guard()) return
    try { await navigator.clipboard.writeText(snapshot.smiles); setNotice('Reviewed SMILES copied.') }
    catch { setNotice('Clipboard access was denied. Select and copy the SMILES below.') }
  }
  return <dialog ref={dialog} className="reaxys-dialog" aria-labelledby="reaxys-title" onCancel={onClose}>
    <div className="dialog-heading"><h2 id="reaxys-title">Search Reaxys</h2><button onClick={onClose} title="Close" aria-label="Close Reaxys search"><X size={18}/></button></div>
    <p className="sharing-notice">The reviewed SMILES and search options will be sent to Reaxys and may appear in browser history. Your image, notes and reviewer details stay here. Reaxys access is required.</p>
    <label>Reviewed SMILES<textarea readOnly value={snapshot.smiles}/></label>
    <div className="search-options"><label htmlFor="reaxys-match">Structure match<select id="reaxys-match" aria-label="Structure match" value={mode} onChange={e => setMode(e.target.value)}><option value="exact">Exact structure</option><option value="substructure">Substructure</option></select></label><label className="checkbox"><input type="checkbox" checked={stereo} onChange={e => setStereo(e.target.checked)}/>Match specified stereochemistry</label></div>
    {linkError && <p role="alert" className="handoff-error">{linkError}</p>}
    <div className="handoff-actions">
      {href ? <a className="button-link primary" href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" onClick={e => { if (guard(e)) setNotice('Search link opened. Complete any institutional login in Reaxys; results stay there.') }}><ExternalLink size={16}/>Continue to Reaxys</a> : <button disabled><ExternalLink size={16}/>Continue to Reaxys</button>}
      <button onClick={copy}><Copy size={16}/>Copy SMILES</button>
      <button disabled={!snapshot.molfile} onClick={() => { if (guard()) onDownload(snapshot) }}><Download size={16}/>Download MOL</button>
    </div>
    {!snapshot.molfile && <p className="handoff-error">MOL export unavailable for this structure. SMILES is still available.</p>}
    <div className="handoff-fallback"><a href={REAXYS_HOME} target="_blank" rel="noopener noreferrer">Open Reaxys home</a><a href="https://www.elsevier.support/reaxys/answer/can-i-use-an-external-structure-editor" target="_blank" rel="noopener noreferrer">Import help</a></div>
    <p className="handoff-status" role="status">{notice}</p>
  </dialog>
}
