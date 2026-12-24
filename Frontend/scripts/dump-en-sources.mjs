import { writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { PLANTS } from '../src/data/plants.js'
import { ARTICLES } from '../src/data/careArticles.js'

const outDir = resolve(import.meta.dirname, '../../state/tmp/en-source')
mkdirSync(resolve(outDir, 'plants'), { recursive: true })
mkdirSync(resolve(outDir, 'articles'), { recursive: true })

for (const p of PLANTS) {
  writeFileSync(resolve(outDir, 'plants', `${p.slug}.json`), JSON.stringify(p, null, 2), 'utf8')
}
for (const a of ARTICLES) {
  writeFileSync(resolve(outDir, 'articles', `${a.slug}.json`), JSON.stringify(a, null, 2), 'utf8')
}
console.log('dumped', PLANTS.length, 'plants and', ARTICLES.length, 'articles to', outDir)
