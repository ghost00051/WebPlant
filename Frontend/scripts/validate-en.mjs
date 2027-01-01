import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const base = resolve(import.meta.dirname, '..', 'src', 'data', 'en')
const srcBase = resolve(import.meta.dirname, '..', '..', 'state', 'tmp', 'en-source')
const problems = []

function load (p) { return JSON.parse(readFileSync(p, 'utf8')) }

function checkPlants () {
  const en = [...load(resolve(base, 'plants-en-1.json')), ...load(resolve(base, 'plants-en-2.json'))]
  const ruDir = resolve(srcBase, 'plants')
  const ruSlugs = readdirSync(ruDir).map(f => f.replace('.json', ''))
  console.log('EN plants:', en.map(p => p.slug).join(', '))
  for (const slug of ruSlugs) {
    const ru = load(resolve(ruDir, `${slug}.json`))
    const e = en.find(p => p.slug === slug)
    if (!e) { problems.push(`plants: нет EN для ${slug}`); continue }
    for (const k of Object.keys(ru)) {
      if (!(k in e)) problems.push(`plant ${slug}: нет поля ${k}`)
    }
    for (const k of ['metaTitle', 'metaDescription']) if (!e[k]) problems.push(`plant ${slug}: нет ${k}`)
    if (e.metaTitle.length < 20 || e.metaTitle.length > 60) problems.push(`plant ${slug}: metaTitle ${e.metaTitle.length}`)
    if (e.metaDescription.length < 50 || e.metaDescription.length > 200) problems.push(`plant ${slug}: metaDescription ${e.metaDescription.length}`)
    if (ru.problems && e.problems.length !== ru.problems.length) problems.push(`plant ${slug}: problems ${e.problems.length} != ${ru.problems.length}`)
    if (ru.faq && e.faq.length !== ru.faq.length) problems.push(`plant ${slug}: faq ${e.faq.length} != ${ru.faq.length}`)
    if (ru.wateringTable && JSON.stringify(Object.keys(e.wateringTable || {})) !== JSON.stringify(['caption', 'columns', 'rows'])) problems.push(`plant ${slug}: wateringTable пропал/неверна форма`)
    if (ru.wateringTable && e.wateringTable && e.wateringTable.rows.length !== ru.wateringTable.rows.length) problems.push(`plant ${slug}: wateringTable rows`)
    if (/[А-Яа-яЁё]/.test(JSON.stringify(e))) problems.push(`plant ${slug}: кириллица в EN`)
  }
  console.log('EN plants total:', en.length, 'expected', ruSlugs.length)
  return en
}

function checkArticles () {
  let files = []
  try { files = ['articles-en-1.json', 'articles-en-2.json'].map(f => load(resolve(base, f))).flat() } catch (e) { console.log('articles not ready:', e.message); return [] }
  const ruDir = resolve(srcBase, 'articles')
  const ruSlugs = readdirSync(ruDir).map(f => f.replace('.json', ''))
  console.log('EN articles:', files.map(a => a.slug).join(', '))
  for (const slug of ruSlugs) {
    const ru = load(resolve(ruDir, `${slug}.json`))
    const e = files.find(a => a.slug === slug)
    if (!e) { problems.push(`article: нет EN для ${slug}`); continue }
    if (e.sections.length !== ru.sections.length) problems.push(`article ${slug}: sections ${e.sections.length} != ${ru.sections.length}`)
    if (e.faq.length !== ru.faq.length) problems.push(`article ${slug}: faq ${e.faq.length} != ${ru.faq.length}`)
    for (let i = 0; i < ru.sections.length; i++) {
      const rs = ru.sections[i]; const es = e.sections[i]
      if (rs.list && !es.list) problems.push(`article ${slug}: секция ${i} потеряла list`)
      if (rs.table) {
        if (!es.table) problems.push(`article ${slug}: секция ${i} потеряла table`)
        else {
          if (es.table.rows.length !== rs.table.rows.length) problems.push(`article ${slug}: table rows ${i}`)
          if (es.table.columns.length !== rs.table.columns.length) problems.push(`article ${slug}: table cols ${i}`)
        }
      }
    }
    for (const k of ['metaTitle', 'metaDescription']) if (!e[k]) problems.push(`article ${slug}: нет ${k}`)
    if (e.metaTitle.length < 20 || e.metaTitle.length > 60) problems.push(`article ${slug}: metaTitle ${e.metaTitle.length}`)
    if (e.metaDescription.length < 50 || e.metaDescription.length > 200) problems.push(`article ${slug}: metaDescription ${e.metaDescription.length}`)
    if (/[А-Яа-яЁё]/.test(JSON.stringify(e))) problems.push(`article ${slug}: кириллица в EN`)
  }
  console.log('EN articles total:', files.length, 'expected', ruSlugs.length)
  return files
}

checkPlants()
checkArticles()
console.log(problems.length ? '\nPROBLEMS:\n' + problems.join('\n') : '\nOK: schema checks passed')
