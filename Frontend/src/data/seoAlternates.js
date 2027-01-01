import { PLANTS } from './plants.js'
import { ARTICLES } from './careArticles.js'

const SITE = 'https://checktheplants.ru'

export const EN_HOME_PATH = '/en'
export const EN_PLANTS_PATH = '/en/plants'
export const EN_CARE_PATH = '/en/care'

export function isEnglishPath(pathname) {
  return typeof pathname === 'string' && (pathname === '/en' || pathname.startsWith('/en/'))
}

function cleanPath(pathname) {
  if (!pathname || pathname === '/') return '/'
  return pathname.replace(/\/+$/, '') || '/'
}

const PAIRS = [
  { ru: '/', en: '/en' },
  { ru: '/plants', en: '/en/plants' },
  { ru: '/care', en: '/en/care' },
  ...PLANTS.map(plant => ({ ru: `/plants/${plant.slug}`, en: `/en/plants/${plant.slug}` })),
  ...ARTICLES.map(article => ({ ru: `/care/${article.slug}`, en: `/en/care/${article.slug}` }))
]

export function findAlternatePair(pathname) {
  const path = cleanPath(pathname)
  return PAIRS.find(pair => pair.ru === path || pair.en === path) ?? null
}

export function getAlternates(pathname) {
  const pair = findAlternatePair(pathname)
  if (!pair) return []
  return [
    { hreflang: 'ru', href: `${SITE}${pair.ru === '/' ? '/' : pair.ru}` },
    { hreflang: 'en', href: `${SITE}${pair.en}` },
    { hreflang: 'x-default', href: `${SITE}${pair.ru === '/' ? '/' : pair.ru}` }
  ]
}

export function getLanguageForPath(pathname) {
  return isEnglishPath(pathname) ? 'en' : 'ru'
}

export function getAlternateForPath(pathname, lang) {
  const pair = findAlternatePair(pathname)
  if (!pair) return null
  if (lang === 'en') return pair.en
  if (lang === 'ru') return pair.ru
  return null
}

export function getCounterpartPath(pathname) {
  const path = cleanPath(pathname)
  const pair = findAlternatePair(path)
  if (!pair) return null
  return isEnglishPath(path) ? pair.ru : pair.en
}
