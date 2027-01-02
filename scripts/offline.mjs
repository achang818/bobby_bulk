import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

const files = ['index.html', 'manifest.webmanifest', 'favicon.svg', 'icons.svg',
  'icon-180.png', 'icon-192.png', 'icon-512.png',
  ...readdirSync('dist/assets').sort().map(name => 'assets/' + name)]
const hash = createHash('sha256')
const worker = readFileSync('scripts/worker.js', 'utf8')
for (const name of files) hash.update(name).update(readFileSync('dist/' + name))
const version = hash.update(worker).digest('hex').slice(0, 20)
writeFileSync('dist/sw.js', worker.replace('__VERSION__', version).replace('["__ASSETS__"]', JSON.stringify(files)))
