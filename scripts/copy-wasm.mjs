import { readdirSync, copyFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const targets = ['public', 'public/assets'].map(p => join(root, p))
targets.forEach(p => mkdirSync(p, { recursive: true }))
const copied = new Set()
for (const dir of ['ketcher-standalone/dist', 'ketcher-standalone/dist/binaryWasm', 'indigo-ketcher']) {
  const source = join(root, 'node_modules', dir)
  let files = []
  try { files = readdirSync(source) } catch { continue }
  for (const name of files) {
    if ((name.endsWith('.wasm') || name.startsWith('indigoWorker-')) && !copied.has(name)) {
      targets.forEach(dest => copyFileSync(join(source, name), join(dest, name)))
      copied.add(name)
    }
  }
}
if (!copied.size) throw new Error('Indigo runtime missing. Run npm ci first.')
console.log(`Prepared ${copied.size} Indigo runtime files`)
