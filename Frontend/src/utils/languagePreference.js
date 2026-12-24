import { getCounterpartPath, isEnglishPath } from '../data/seoAlternates.js'

export const LANG_STORAGE_KEY = 'leika-lang'

export function getStoredLang() {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(LANG_STORAGE_KEY)
    return value === 'ru' || value === 'en' ? value : null
  } catch {
    return null
  }
}

export function setStoredLang(lang) {
  if (typeof window === 'undefined') return
  if (lang !== 'ru' && lang !== 'en') return
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang)
  } catch {
    return
  }
}

export function clearStoredLang() {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(LANG_STORAGE_KEY)
  } catch {
    return
  }
}

const RU_TIMEZONES = /^(Europe\/(Moscow|Samara|Volgograd|Saratov|Astrakhan|Ulyanovsk|Kaliningrad|Kirov|Simferopol)|Asia\/(Yekaterinburg|Novosibirsk|Krasnoyarsk|Irkutsk|Yakutsk|Vladivostok|Omsk|Barnaul|Tomsk|Kemerovo|Novokuznetsk|Sakhalin|Magadan|Kamchatka|Anadyr)|Europe\/Minsk|Europe\/Chisinau)$/

export function detectPreferredLang() {
  if (typeof navigator === 'undefined') return 'ru'
  const languages = Array.isArray(navigator.languages) && navigator.languages.length
    ? navigator.languages
    : [navigator.language || '']
  for (const raw of languages) {
    const lang = String(raw || '').toLowerCase()
    if (lang === 'ru' || lang.startsWith('ru-')) return 'ru'
    if (lang === 'en' || lang.startsWith('en-')) return 'en'
  }
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    if (RU_TIMEZONES.test(timeZone)) return 'ru'
    if (timeZone) return 'en'
  } catch {
    return 'ru'
  }
  return 'ru'
}

function isBotUserAgent() {
  if (typeof navigator === 'undefined') return true
  const ua = navigator.userAgent || ''
  return /Googlebot|YandexBot|Bingbot|Mail\.RU_Bot|DuckDuckBot|Slurp|Baiduspider|Sogou|Exabot|facebookexternalhit|Twitterbot|TelegramBot|WhatsApp|Discordbot|Applebot|PetalBot|HeadlessChrome|Lighthouse/i.test(ua)
}

export function shouldAutoRedirectToEnglish(pathname) {
  if (typeof window === 'undefined') return false
  if (!pathname || isEnglishPath(pathname)) return false
  const target = getCounterpartPath(pathname)
  if (!target || !isEnglishPath(target)) return false
  if (isBotUserAgent()) return false
  const stored = getStoredLang()
  if (stored === 'ru') return false
  if (stored === 'en') return true
  return detectPreferredLang() === 'en'
}
