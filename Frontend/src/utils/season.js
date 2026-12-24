import { DEFAULT_TIME_ZONE } from './timeZone.js'
import { getUiLang, t } from '../i18n/ui.js'

export const SEASON_LABELS = Object.freeze({
  get winter() { return t('зима', 'winter') },
  get spring() { return t('весна', 'spring') },
  get summer() { return t('лето', 'summer') },
  get autumn() { return t('осень', 'autumn') }
})

const SEASON_BY_MONTH = Object.freeze({
  1: 'winter',
  2: 'winter',
  3: 'spring',
  4: 'spring',
  5: 'spring',
  6: 'summer',
  7: 'summer',
  8: 'summer',
  9: 'autumn',
  10: 'autumn',
  11: 'autumn',
  12: 'winter'
})

const MONTH_NAME_RU = Object.freeze({
  winter: 'зимой',
  spring: 'весной',
  summer: 'летом',
  autumn: 'осенью'
})

const MONTH_NAME_EN = Object.freeze({
  winter: 'in winter',
  spring: 'in spring',
  summer: 'in summer',
  autumn: 'in autumn'
})

const BADGE_TEXT_RU = Object.freeze({
  winter: 'Сейчас зима: поливайте реже и уберите растения от батарей',
  spring: 'Сейчас весна: растения просыпаются — проверяйте грунт чаще',
  summer: 'Сейчас лето: поливайте чаще, особенно в жару',
  autumn: 'Сейчас осень: поливайте реже'
})

const BADGE_TEXT_EN = Object.freeze({
  winter: "It's winter now: water less often and keep plants away from radiators",
  spring: "It's spring now: plants are waking up — check the soil more often",
  summer: "It's summer now: water more often, especially in hot weather",
  autumn: "It's autumn now: water less often"
})

const WATERING_HINT_RU = Object.freeze({
  winter: 'Зимой короткий день — растение пьёт меньше. Поливайте, когда грунт просох на 2–3 см, и не подкармливайте до весны.',
  spring: 'Весной начинается рост: грунт просыхает быстрее, пора вернуть подкормки.',
  summer: 'Летом жара и активный рост — проверяйте грунт чаще, особенно у крупных кашпо.',
  autumn: 'Осенью световой день короче — растение пьёт меньше. Поливайте реже и сократите подкормки.'
})

const WATERING_HINT_EN = Object.freeze({
  winter: 'In winter the days are short, so the plant drinks less. Water when the top 2–3 cm of soil is dry, and do not fertilize until spring.',
  spring: 'Growth starts in spring: the soil dries faster, so it is time to resume feeding.',
  summer: 'In summer, heat and active growth mean you should check the soil more often, especially in large planters.',
  autumn: 'In autumn the days get shorter and the plant drinks less. Water less often and cut back on fertilizing.'
})

const INTERVAL_NOTE_RU = Object.freeze({
  winter: 'зимой интервал обычно на 30–80% длиннее летнего',
  spring: 'весной интервал постепенно сокращается',
  summer: 'летом интервал обычно самый короткий',
  autumn: 'осенью интервал постепенно удлиняется'
})

const INTERVAL_NOTE_EN = Object.freeze({
  winter: 'in winter the interval is usually 30–80% longer than in summer',
  spring: 'in spring the interval gradually gets shorter',
  summer: 'in summer the interval is usually the shortest',
  autumn: 'in autumn the interval gradually gets longer'
})

function toSafeDate(value) {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : new Date()
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value)
    if (Number.isFinite(parsed.getTime())) return parsed
  }
  return new Date()
}

export function readMonthNumber(date, timeZone = DEFAULT_TIME_ZONE) {
  const safeDate = toSafeDate(date)
  const zone = timeZone || DEFAULT_TIME_ZONE
  try {
    const parts = new Intl.DateTimeFormat('ru-RU', {
      timeZone: zone,
      month: 'numeric'
    }).formatToParts(safeDate)
    const raw = parts.find(part => part.type === 'month')?.value
    const month = Number(raw)
    if (Number.isInteger(month) && month >= 1 && month <= 12) return month
  } catch {
    return safeDate.getMonth() + 1
  }
  return safeDate.getMonth() + 1
}

export function seasonForMonth(month) {
  const value = Math.trunc(Number(month))
  return SEASON_BY_MONTH[value] ?? null
}

export function getSeasonInfo(now = new Date(), timeZone = DEFAULT_TIME_ZONE) {
  const safeDate = toSafeDate(now)
  const zone = timeZone || DEFAULT_TIME_ZONE
  const month = readMonthNumber(safeDate, zone)
  const season = seasonForMonth(month) ?? 'autumn'

  let monthName
  try {
    monthName = new Intl.DateTimeFormat(getUiLang() === 'en' ? 'en-US' : 'ru-RU', {
      timeZone: zone,
      month: 'long'
    }).format(safeDate)
  } catch {
    monthName = ''
  }

  return {
    season,
    seasonLabel: SEASON_LABELS[season],
    monthLabel: t(MONTH_NAME_RU[season], MONTH_NAME_EN[season]),
    month,
    monthName,
    year: safeDate.getFullYear(),
    growingSeason: season === 'spring' || season === 'summer'
  }
}

export function seasonBadgeText(seasonInfo) {
  const season = typeof seasonInfo === 'string' ? seasonInfo : seasonInfo?.season
  return t(
    BADGE_TEXT_RU[season] ?? BADGE_TEXT_RU.autumn,
    BADGE_TEXT_EN[season] ?? BADGE_TEXT_EN.autumn
  )
}

export function seasonWateringHint(seasonInfo) {
  const season = typeof seasonInfo === 'string' ? seasonInfo : seasonInfo?.season
  return t(
    WATERING_HINT_RU[season] ?? WATERING_HINT_RU.autumn,
    WATERING_HINT_EN[season] ?? WATERING_HINT_EN.autumn
  )
}

export function seasonIntervalNote(seasonInfo) {
  const season = typeof seasonInfo === 'string' ? seasonInfo : seasonInfo?.season
  const key = season === 'winter' || season === 'summer' || season === 'spring' ? season : 'autumn'
  return t(INTERVAL_NOTE_RU[key], INTERVAL_NOTE_EN[key])
}
