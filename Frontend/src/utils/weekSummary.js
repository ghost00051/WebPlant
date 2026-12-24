import { addDays, monthGenitive, toDate, toISODate } from './date.js'
import { zonedIsoDay } from './wateringNeeds.js'
import { t } from '../i18n/ui.js'

export const WEEK_SUMMARY_DAYS = 7

const WEEK_WORD_FORMS = ['день', 'дня', 'дней']

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

function pluralEn(count, one, many) {
  return Math.abs(Number(count)) === 1 ? one : many
}

export function pluralRu(count, forms) {
  const value = Math.abs(Number(count))
  if (!Number.isFinite(value)) return forms[2]
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return forms[0]
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
  return forms[2]
}

export function weekSummaryWindow(now = new Date(), timeZone) {
  const todayIso = zonedIsoDay(now, timeZone)
  if (!todayIso) return null
  const start = toDate(todayIso)
  const end = addDays(start, WEEK_SUMMARY_DAYS - 1)
  return {
    startIso: todayIso,
    endIso: toISODate(end),
    start,
    end
  }
}

export function weekSummaryDateLabel(window) {
  if (!window) return ''
  return t(
    `${window.start.getDate()} ${monthGenitive(window.start)} — ${window.end.getDate()} ${monthGenitive(window.end)}`,
    `${EN_MONTHS[window.start.getMonth()]} ${window.start.getDate()} – ${EN_MONTHS[window.end.getMonth()]} ${window.end.getDate()}`
  )
}

function careCounts(items, window) {
  const counts = {
    feedings: 0,
    inspections: 0,
    sprays: 0,
    other: 0,
    otherTitles: []
  }

  for (const item of Array.isArray(items) ? items : []) {
    const iso = typeof item?.date === 'string' ? item.date : null
    if (!iso || iso < window.startIso || iso > window.endIso) continue
    const code = item.action_code ?? item.actionCode
    if (code === 'fertilize') counts.feedings += 1
    else if (code === 'pest_check') counts.inspections += 1
    else if (code === 'spray') counts.sprays += 1
    else if (code) {
      counts.other += 1
      const title = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : ''
      if (title && !counts.otherTitles.includes(title)) counts.otherTitles.push(title)
    }
  }

  return counts
}

function wateringCount(items, window) {
  let count = 0
  for (const item of Array.isArray(items) ? items : []) {
    const iso = typeof item?.date === 'string' ? item.date : null
    if (!iso || iso < window.startIso || iso > window.endIso) continue
    for (const plant of Array.isArray(item.plants) ? item.plants : []) {
      if (plant?.is_missed === true) continue
      count += 1
    }
  }
  return count
}

export function buildWeekSummary({
  schedule = [],
  careItems = [],
  now = new Date(),
  timeZone
} = {}) {
  const window = weekSummaryWindow(now, timeZone)
  if (!window) {
    return {
      window: null,
      dateLabel: '',
      waterings: 0,
      feedings: 0,
      inspections: 0,
      sprays: 0,
      other: 0,
      total: 0,
      extraText: '',
      summaryText: t('Планов на неделю нет', 'No plans for the week')
    }
  }

  const waterings = wateringCount(schedule, window)
  const care = careCounts(careItems, window)

  const extraParts = []
  if (care.sprays > 0) {
    extraParts.push(
      t(
        `${care.sprays} ${pluralRu(care.sprays, ['опрыскивание', 'опрыскивания', 'опрыскиваний'])}`,
        `${care.sprays} ${pluralEn(care.sprays, 'spraying', 'sprayings')}`
      )
    )
  }
  if (care.other > 0) {
    extraParts.push(
      t(
        `${care.other} ${pluralRu(care.other, ['уход', 'ухода', 'уходов'])}`,
        `${care.other} ${pluralEn(care.other, 'other care', 'other care')}`
      )
    )
  }

  const total = waterings + care.feedings + care.inspections + care.sprays + care.other
  const summaryText = [
    t(
      `${waterings} ${pluralRu(waterings, ['полив', 'полива', 'поливов'])}`,
      `${waterings} ${pluralEn(waterings, 'watering', 'waterings')}`
    ),
    t(
      `${care.feedings} ${pluralRu(care.feedings, ['подкормка', 'подкормки', 'подкормок'])}`,
      `${care.feedings} ${pluralEn(care.feedings, 'feeding', 'feedings')}`
    ),
    t(
      `${care.inspections} ${pluralRu(care.inspections, ['осмотр', 'осмотра', 'осмотров'])}`,
      `${care.inspections} ${pluralEn(care.inspections, 'inspection', 'inspections')}`
    )
  ].join(' · ')

  return {
    window,
    dateLabel: weekSummaryDateLabel(window),
    waterings,
    feedings: care.feedings,
    inspections: care.inspections,
    sprays: care.sprays,
    other: care.other,
    otherTitles: care.otherTitles,
    total,
    extraText: extraParts.length
      ? t(
          `Ещё на неделе: ${extraParts.join(' и ')}`,
          `Also this week: ${extraParts.join(' and ')}`
        )
      : '',
    summaryText
  }
}

export function weekSummaryAriaLabel(summary) {
  if (!summary || !summary.total) {
    return t('На неделю планов нет', 'No plans for the week')
  }
  return t(
    `На неделю: ${summary.summaryText}`,
    `This week: ${summary.summaryText}`
  )
}

export function weekSummaryDaysCount(window) {
  if (!window) return 0
  return WEEK_SUMMARY_DAYS
}

export function pluralDays(count) {
  return t(
    pluralRu(count, WEEK_WORD_FORMS),
    pluralEn(count, 'day', 'days')
  )
}
