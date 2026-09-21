export const REAXYS_HOME = 'https://www.reaxys.com/'
export const REAXYS_LINK_IN = 'https://www.reaxys.com/reaxys/secured/hopinto.do'
export const MAX_LINK_LENGTH = 2000

export function reviewedSnapshotMatches(project, snapshot) {
  return Boolean(project?.reviewed && snapshot?.reviewed && project.smiles &&
    project.smiles === snapshot.smiles && project.ket === snapshot.ket &&
    project.reviewedAt === snapshot.reviewedAt)
}

export function buildReaxysLink(smiles, mode = 'exact', stereo = true) {
  if (typeof smiles !== 'string' || !smiles.trim()) throw new Error('A structure is required.')
  // Accept plain SMILES only, not embedded query expressions or CXSMILES metadata.
  if (/[\s'"<>|\x00-\x1f\x7f]/.test(smiles)) throw new Error('Use plain SMILES or import a MOL file in Reaxys.')
  if (!['exact', 'substructure'].includes(mode)) throw new Error('Unsupported search mode.')
  const url = new URL(REAXYS_LINK_IN)
  url.search = new URLSearchParams({
    context: 'S', query: `SMILES='${smiles}'`,
    options: [mode, ...(stereo ? ['stereo_absolute'] : [])].join(','),
    origin: 'Structure SMILES Workbench', ln: '',
  }).toString()
  if (url.href.length > MAX_LINK_LENGTH) throw new Error('Structure exceeds the link length limit. Copy SMILES or download MOL for manual import.')
  return url.href
}
