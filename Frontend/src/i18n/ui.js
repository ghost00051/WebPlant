import { getStoredLang, detectPreferredLang } from '../utils/languagePreference.js'

export function getUiLang() {
  if (typeof window === 'undefined') return 'ru'
  const pathname = window.location && typeof window.location.pathname === 'string'
    ? window.location.pathname
    : ''
  if (!pathname) return 'ru'
  if (pathname === '/en' || pathname.startsWith('/en/')) return 'en'
  return getStoredLang() || detectPreferredLang()
}

export function t(ru, en) {
  return getUiLang() === 'en' ? en : ru
}
