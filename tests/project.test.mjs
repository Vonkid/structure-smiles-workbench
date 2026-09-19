import test from 'node:test'
import assert from 'node:assert/strict'
import { emptyProject, editedProject, validateProject, filename } from '../src/project.mjs'

test('structure edits revoke human confirmation', () => {
  const project = { ...emptyProject(), smiles: 'CC', ket: '{}', reviewed: true, reviewedAt: 'today' }
  assert.equal(editedProject(project, 'CC', '{}').reviewed, true)
  assert.equal(editedProject(project, 'CCC', '{}').reviewed, false)
  assert.equal(editedProject(project, 'CC', '{"changed":true}').reviewedAt, null)
})
test('import keeps evidence but never trusts an external review flag', () => {
  const project = { ...emptyProject(), originalSmiles: 'CC', smiles: 'CCC', source: 'Example', reviewed: true }
  const loaded = validateProject(project)
  assert.equal(loaded.originalSmiles, 'CC')
  assert.equal(loaded.smiles, 'CCC')
  assert.equal(loaded.source, 'Example')
  assert.equal(loaded.reviewed, false)
})
test('rejects malformed and active image content', () => {
  assert.throws(() => validateProject({}))
  assert.throws(() => validateProject({ ...emptyProject(), image: 'data:image/svg+xml,<svg></svg>' }))
  assert.throws(() => validateProject({ ...emptyProject(), ket: '{broken' }))
  assert.equal(filename('../my molecule'), '-my-molecule')
})
