import { PLANTS } from '../data/plants.js'
import { PLANTS_EN } from '../data/plantsEn.js'
import { monthGenitive, toDate, toISODate } from './date.js'
import { seasonIntervalNote, seasonWateringHint } from './season.js'
import { getUiLang, t } from '../i18n/ui.js'

const MS_PER_HOUR = 3_600_000
const DAY_WORD_FORMS = ['день', 'дня', 'дней']
const PLANTS_EN_BY_SLUG = new Map(PLANTS_EN.map(plant => [plant.slug, plant]))

function plural(count, forms) {
  const value = Math.abs(Number(count))
  if (!Number.isFinite(value)) return forms[2]
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return forms[0]
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
  return forms[2]
}

function pluralEn(count, one, many) {
  return Math.abs(Number(count)) === 1 ? one : many
}

function toInstant(value) {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value)
    return Number.isFinite(date.getTime()) ? date : null
  }
  return null
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function matchGuidePlant(input = {}) {
  const { name, species } = input || {}
  const plantName = normalizeText(name)
  const plantSpecies = normalizeText(species)
  if (!plantName && !plantSpecies) return null
  const english = getUiLang() === 'en'

  return (
    PLANTS.find(item => {
      const latin = normalizeText(item.latin)
      if (plantSpecies && latin && plantSpecies === latin) return true
      const title = normalizeText(item.name)
      if (plantName && title && plantName === title) return true
      if (plantName && title && (plantName.includes(title) || title.includes(plantName))) {
        return true
      }
      if (english) {
        const en = PLANTS_EN_BY_SLUG.get(item.slug)
        const enTitle = normalizeText(en?.name)
        if (enTitle && plantName && (plantName === enTitle || plantName.includes(enTitle) || enTitle.includes(plantName))) {
          return true
        }
        if (enTitle && plantSpecies && plantSpecies === enTitle) return true
      }
      if (plantSpecies && latin) {
        const genus = latin.split(' ')[0]
        if (genus && plantSpecies.startsWith(genus)) return true
      }
      return false
    }) ?? null
  )
}

export function daysSinceCreated(plant, now = new Date()) {
  const created = toInstant(plant?.createdAt ?? plant?.created_at)
  const current = toInstant(now)
  if (!created || !current) return null
  return Math.floor((current.getTime() - created.getTime()) / MS_PER_HOUR / 24)
}

export function selectFirstDayPlant(plants, { now = new Date(), maxAgeHours = 24 } = {}) {
  if (!Array.isArray(plants) || plants.length === 0) return null
  const current = toInstant(now)
  if (!current) return null

  let newest = null
  let newestTime = -Infinity

  for (const plant of plants) {
    const created = toInstant(plant?.createdAt ?? plant?.created_at)
    if (!created) continue
    const age = current.getTime() - created.getTime()
    if (age < 0 || age > maxAgeHours * MS_PER_HOUR) continue
    if (created.getTime() > newestTime) {
      newest = plant
      newestTime = created.getTime()
    }
  }

  return newest
}

export function firstDayDismissKey(plantId, now = new Date()) {
  if (plantId === null || plantId === undefined) return ''
  return `webplant.firstDayDismissed.${plantId}.${toISODate(now)}`
}

function intervalDaysOf(plant) {
  const value = Math.round(Number(plant?.watering_interval_days ?? plant?.wateringIntervalDays))
  return Number.isInteger(value) && value >= 1 ? value : null
}

function formatShortDate(date) {
  return `${date.getDate()} ${monthGenitive(date)}`
}

function dueLabel(date, now) {
  const target = toDate(date)
  const today = toDate(now)
  const diff = Math.round((target.getTime() - today.getTime()) / 86_400_000)
  if (diff === 0) return t('сегодня', 'today')
  if (diff === 1) return t('завтра', 'tomorrow')
  if (diff > 1) {
    return t(
      `через ${diff} ${plural(diff, DAY_WORD_FORMS)}`,
      `in ${diff} ${pluralEn(diff, 'day', 'days')}`
    )
  }
  if (diff === -1) return t('просрочен на 1 день', 'overdue by 1 day')
  const late = Math.abs(diff)
  return t(
    `просрочен на ${late} ${plural(late, DAY_WORD_FORMS)}`,
    `overdue by ${late} ${pluralEn(late, 'day', 'days')}`
  )
}

export function resolveNextWateringAt(plant) {
  const planned = toInstant(plant?.next_watering_at ?? plant?.nextWateringAt)
  if (planned) return planned

  const interval = intervalDaysOf(plant)
  const lastWatered = toInstant(plant?.last_watered_at ?? plant?.lastWateredAt)
  const base = lastWatered ?? toInstant(plant?.createdAt ?? plant?.created_at)
  if (!interval || !base) return null

  const next = new Date(base.getTime())
  next.setDate(next.getDate() + interval)
  return Number.isFinite(next.getTime()) ? next : null
}

export function buildFirstDayFacts(input = {}) {
  const { plant, now = new Date(), seasonInfo = null } = input || {}
  if (!plant || typeof plant !== 'object') return []
  const interval = intervalDaysOf(plant)
  const guide = matchGuidePlant({ name: plant.name, species: plant.species })
  const english = getUiLang() === 'en'
  const guideEn = guide ? PLANTS_EN_BY_SLUG.get(guide.slug) ?? null : null
  const guideName = english ? (guideEn?.name || guide?.name || '') : (guide?.name || '')
  const guideIntervalLabel = english
    ? (guideEn?.intervalLabel || '')
    : (guide?.intervalLabel || '')
  const guideLight = english ? (guideEn?.light || '') : (guide?.light || '')
  const hasWatered = Boolean(toInstant(plant.last_watered_at ?? plant.lastWateredAt))
  const nextWatering = resolveNextWateringAt(plant)
  const facts = []

  if (nextWatering) {
    const due = dueLabel(nextWatering, now)
    const shortDate = formatShortDate(nextWatering)
    facts.push({
      id: 'watering',
      title: hasWatered ? t('Следующий полив', 'Next watering') : t('Первый полив', 'First watering'),
      text: hasWatered
        ? t(
            `Следующий полив — ${shortDate} (${due}).`,
            `Next watering — ${shortDate} (${due}).`
          )
        : t(
            `Первый полив — ${due}. Отметьте его во вкладке «Полив», и «Лейка» начнёт считать серию.`,
            `First watering — ${due}. Mark it in the “Watering” tab and Watered will start counting your streak.`
          )
    })
  }

  if (interval) {
    const reference = guideIntervalLabel
      ? (english
          ? `The guide for “${guideName}” recommends ${guideIntervalLabel}.`
          : `Справочник для «${guide.name}» советует ${guideIntervalLabel}.`)
      : t(
          'Столько «Лейка» советует для растения такого типа.',
          'That is what Watered recommends for this type of plant.'
        )
    facts.push({
      id: 'interval',
      title: t(
        `Почему раз в ${interval} ${plural(interval, DAY_WORD_FORMS)}`,
        `Why every ${interval} ${pluralEn(interval, 'day', 'days')}`
      ),
      text: `${reference} ${capitalize(seasonIntervalNote(seasonInfo))}. ${t(
        'Проверяйте грунт на 2–3 см: если просох — можно полить раньше.',
        'Check the top 2–3 cm of soil: if it is dry, you can water earlier.'
      )}`
    })
  } else if (seasonInfo?.season) {
    facts.push({
      id: 'season',
      title: t('Сезон', 'Season'),
      text: seasonWateringHint(seasonInfo)
    })
  }

  if (guideLight) {
    facts.push({
      id: 'light',
      title: t('Свет', 'Light'),
      text: `${capitalize(guideLight.toLowerCase())}. ${t(
        'Поставьте горшок без прямых лучей в полдень и проверяйте листья первые дни.',
        'Place the pot out of direct midday sun and check the leaves for the first few days.'
      )}`
    })
  } else {
    facts.push({
      id: 'light',
      title: t('Свет', 'Light'),
      text: t(
        'Выберите место у окна без прямых лучей в полдень. Если листья бледнеют — переставьте ближе к свету.',
        'Choose a spot by a window without direct midday sun. If the leaves look pale, move the plant closer to the light.'
      )
    })
  }

  return facts.slice(0, 3)
}

function capitalize(value) {
  const text = typeof value === 'string' ? value : ''
  if (!text) return ''
  return text.charAt(0).toUpperCase() + text.slice(1)
}
