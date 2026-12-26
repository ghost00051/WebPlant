import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { socialImagePath } from '../src/utils/socialImage.js'

const art = {
  'kak-ponyat-pora-polivat': 'zamioculcas',
  'poliv-zimoy-i-letom': 'jade-plant',
  'pochemu-zhelteyut-listya': 'spathiphyllum',
  'kak-chasto-polivat': 'ficus-benjamina',
  'poliv-v-otpuske': 'sansevieria',
  'peresadka-posle-pokupki': 'orchid-phalaenopsis',
  'vlazhnost-vozduha': 'calathea',
  'osveshchenie-dlya-rasteniy': 'aloe-vera',
  'letniy-uhod': 'anthurium',
  'vesennyaya-obrabotka': 'begonia',
  'kak-vesti-dnevnik-uhoda': 'monstera',
  'kak-chasto-polivat-hlorofitum': 'chlorophytum',
  'poliv-draceny-zimoy': 'dracaena'
}

function wrap(ctx, title) {
  for (let size = 68; size >= 36; size -= 2) {
    ctx.font = size + 'px GuideSans'
    const lines = []
    for (const word of title.split(/\s+/)) {
      const current = lines.at(-1)
      if (!current || ctx.measureText(current + ' ' + word).width > 590) lines.push(word)
      else lines[lines.length - 1] += ' ' + word
    }
    const leading = size * 1.15
    if (lines.length * leading <= 330 && lines.every(t => ctx.measureText(t).width <= 590)) {
      return { lines, leading }
    }
  }
  throw Error('Title does not fit the social image: ' + title)
}

export async function renderCovers(output, pages) {
  await mkdir(resolve(output, 'og'), { recursive: true })
  const font = resolve(import.meta.dirname, '../src/fonts/ofont.ru_Open Sans.ttf')
  if (!GlobalFonts.registerFromPath(font, 'GuideSans')) throw Error('Open Sans unavailable')
  const illustrations = new Map()
  for (const { path, title, lang } of pages) {
    const en = lang === 'en'
    const route = path.replace(/^\/en(?=\/|$)/, '') || '/'
    const category = route.startsWith('/care') ? 'care' : route.startsWith('/plants') ? 'plants' : 'home'
    const slug = route.split('/')[2]
    const plant = (category === 'plants' ? slug : art[slug]) ||
      { care: 'anthurium', plants: 'ficus-benjamina', home: 'monstera' }[category]
    if (!illustrations.has(plant)) {
      illustrations.set(plant, await loadImage(resolve(output, 'plants', plant + '.svg')))
    }
    const canvas = createCanvas(1200, 630)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#faf8f5'
    ctx.fillRect(0, 0, 1200, 630)
    ctx.drawImage(illustrations.get(plant), 524, 30, 760, 570)
    ctx.fillStyle = category === 'care' ? '#223f46' : '#203e35'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(705, 0)
    ctx.bezierCurveTo(645, 200, 752, 410, 696, 630)
    ctx.lineTo(0, 630)
    ctx.fill()
    ctx.fillStyle = '#c9e6d3'
    ctx.font = '32px GuideSans'
    ctx.fillText(en ? 'Watered' : 'Лейка', 64, 86)
    ctx.fillStyle = '#c4de8d'
    ctx.fillRect(64, 124, 68, 5)
    const { lines, leading } = wrap(ctx, title)
    ctx.fillStyle = ctx.strokeStyle = '#fffdf5'
    ctx.lineWidth = 1.5
    ctx.lineJoin = 'round'
    lines.forEach((line, i) => {
      const y = 322 + (i - (lines.length - 1) / 2) * leading + leading * 0.28
      ctx.fillText(line, 64, y)
      ctx.strokeText(line, 64, y)
    })
    ctx.font = '25px GuideSans'
    ctx.fillStyle = '#c9e6d3'
    ctx.fillText('checktheplants.ru' + (en ? '/en' : ''), 64, 563)
    await writeFile(resolve(output, socialImagePath(path).slice(1)), canvas.toBuffer('image/png'))
  }
}
