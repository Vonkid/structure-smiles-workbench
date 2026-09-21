import test from 'node:test'
import assert from 'node:assert/strict'
import { buildReaxysLink, reviewedSnapshotMatches } from '../src/reaxys.mjs'

test('link uses substance context, explicit exact/stereo options and required terminator', () => {
  const url = new URL(buildReaxysLink('CCO'))
  assert.equal(url.origin, 'https://www.reaxys.com')
  assert.equal(url.pathname, '/reaxys/secured/hopinto.do')
  assert.equal(url.searchParams.get('context'), 'S')
  assert.equal(url.searchParams.get('query'), "SMILES='CCO'")
  assert.equal(url.searchParams.get('options'), 'exact,stereo_absolute')
  assert.equal(url.searchParams.get('origin'), 'Structure SMILES Workbench')
  assert.ok(url.href.endsWith('&ln='))
})

test('reserved SMILES characters survive URL encoding without becoming parameters or fragments', () => {
  for (const smiles of ['N#CC=C', 'F/C=C\\F', '[NH4+].[Cl-]', 'C[C@@H](O)C(=O)O', 'C%12CCCCC%12']) {
    const url = new URL(buildReaxysLink(smiles, 'substructure', false))
    assert.equal(url.searchParams.get('query'), `SMILES='${smiles}'`)
    assert.equal(url.searchParams.get('options'), 'substructure')
    assert.equal(url.hash, '')
    assert.equal([...url.searchParams].length, 5)
  }
})

test('rejects blank, query expressions, CXSMILES and oversized URLs', () => {
  for (const smiles of ['', "CCO' OR IDE.MW>0", 'CCO\n', 'CCO |name:test|']) assert.throws(() => buildReaxysLink(smiles))
  assert.throws(() => buildReaxysLink('C'.repeat(2000)), /length limit/)
  assert.throws(() => buildReaxysLink('CCO', 'similarity'), /Unsupported/)
})

test('handoff is invalid after structure edits, review reset or a different confirmation', () => {
  const p = { reviewed: true, smiles: 'CCO', ket: '{}', reviewedAt: '2026-09-21' }
  assert.ok(reviewedSnapshotMatches(p, { ...p }))
  for (const change of [{ smiles: 'CCN' }, { ket: '{"changed":true}' }, { reviewed: false }, { reviewedAt: 'later' }]) {
    assert.equal(reviewedSnapshotMatches({ ...p, ...change }, p), false)
  }
  assert.equal(reviewedSnapshotMatches(p, null), false)
})
