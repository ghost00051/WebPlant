import { monthGenitive, toDate } from './date.js'
import { zonedIsoDay } from './wateringNeeds.js'
import { t } from '../i18n/ui.js'

const MAX_NAMED_PLANTS = 2

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

const SEASON_PLANT_TIPS = Object.freeze({
  autumn: {
    ru: 'осенью пьют меньше: поливайте реже и сокращайте подкормки до весны',
    enPlural: 'drink less in autumn: water less often and cut back feeding until spring',
    enSingular: 'drinks less in autumn: water it less often and cut back feeding until spring'
  },
  winter: {
    ru: 'зимой лучше держать подальше от батарей: воздух сухой, а полив — реже',
    enPlural: 'are better kept away from radiators in winter: the air is dry, so water less often',
    enSingular: 'is better kept away from radiators in winter: the air is dry, so water it less often'
  },
  spring: {
    ru: 'весной просыпаются: проверяйте грунт на 2–3 см и возвращайте подкормки',
    enPlural: 'wake up in spring: check the soil at 2–3 cm and bring back feeding',
    enSingular: 'wakes up in spring: check the soil at 2–3 cm and bring back feeding'
  },
  summer: {
    ru: 'летом пьют больше: проверяйте грунт чаще и притеняйте от полуденного солнца',
    enPlural: 'drink more in summer: check the soil more often and shade them from the midday sun',
    enSingular: 'drinks more in summer: check the soil more often and shade it from the midday sun'
  }
})

const BASE_CARE_TIPS = Object.freeze([
  {
    id: 'soil-check',
    title: [
      'Проверьте грунт',
      'Check the soil'
    ],
    text: [
      'Календарь — ориентир, а не приказ. Погрузите палец или палочку на 2–3 см: если сухо — можно поливать.',
      'The calendar is a guide, not an order. Push a finger or a stick 2–3 cm into the soil: if it’s dry, you can water.'
    ]
  },
  {
    id: 'leaf-clean',
    title: [
      'Протрите листья',
      'Wipe the leaves'
    ],
    text: [
      'Пыль мешает фотосинтезу и прячет вредителей. Протрите листья влажной тканью — заодно осмотрите нижнюю сторону.',
      'Dust blocks photosynthesis and hides pests. Wipe the leaves with a damp cloth — and check their underside while you’re at it.'
    ]
  },
  {
    id: 'light-turn',
    title: [
      'Поверните к свету',
      'Turn toward the light'
    ],
    text: [
      'Раз в неделю поворачивайте горшок на четверть оборота — крона будет расти ровнее.',
      'Turn the pot a quarter turn once a week — the crown will grow more evenly.'
    ]
  },
  {
    id: 'humidity',
    title: [
      'Влажность воздуха',
      'Air humidity'
    ],
    text: [
      'Отопление сушит воздух: опрыскайте листья утром мягкой водой или поставьте рядом ёмкость с водой.',
      'Heating dries the air: mist the leaves in the morning with soft water or place a container of water nearby.'
    ]
  }
])

const SEASON_CARE_TIPS = Object.freeze({
  autumn: {
    id: 'autumn-fertilize',
    title: [
      'Подкормки — по расписанию',
      'Feeding on schedule'
    ],
    text: [
      'Осенью рост замедляется: подкармливайте реже или не подкармливайте до весны, особенно если растение в прохладе.',
      'Growth slows in autumn: feed less often or skip feeding until spring, especially if the plant is in a cool spot.'
    ]
  },
  winter: {
    id: 'winter-light',
    title: [
      'Больше света',
      'More light'
    ],
    text: [
      'Зимой света мало: переставьте растения ближе к окну и не поливайте холодной водой.',
      'There’s little light in winter: move plants closer to the window and don’t water with cold water.'
    ]
  },
  spring: {
    id: 'spring-repot',
    title: [
      'Пора пересадки',
      'Time to repot'
    ],
    text: [
      'Весна — лучшее время пересадить растение, если корни показались из дренажных отверстий.',
      'Spring is the best time to repot a plant if roots are showing through the drainage holes.'
    ]
  },
  summer: {
    id: 'summer-shade',
    title: [
      'Притените от солнца',
      'Shade from the sun'
    ],
    text: [
      'В полдень солнце может оставить ожоги: притените окно тюлем или переставьте растение в полутень.',
      'The midday sun can cause burns: shade the window with a sheer curtain or move the plant into partial shade.'
    ]
  }
})

const FEATURE_TIPS = Object.freeze([
  {
    id: 'feature-missed',
    title: [
      'Пропущенный полив',
      'Missed watering'
    ],
    text: [
      'Если не отметили полив вовремя, во вкладке «Пропущено» можно ответить «Полил(а) позже» — день не потеряется.',
      'If you didn’t mark a watering in time, you can answer “Watered later” in the “Missed” tab — the day won’t be lost.'
    ]
  },
  {
    id: 'feature-care-tab',
    title: [
      'Уход рядом',
      'Care nearby'
    ],
    text: [
      'Подкормка, опрыскивание и осмотр теперь во вкладке «Уход» — отмечайте их так же просто, как полив.',
      'Feeding, spraying and inspection are now in the “Care” tab — mark them as easily as watering.'
    ]
  },
  {
    id: 'feature-first-day',
    title: [
      'Первый день',
      'First day'
    ],
    text: [
      'После добавления растения блок «Первый день» подскажет свет, сезон и дату первого полива.',
      'After you add a plant, the “First day” block will suggest light, season and the date of the first watering.'
    ]
  },
  {
    id: 'feature-week',
    title: [
      'Неделя вперёд',
      'A week ahead'
    ],
    text: [
      'Панель «На неделю» под календарём покажет, сколько поливов, подкормок и осмотров впереди.',
      'The “This week” panel under the calendar shows how many waterings, feedings and inspections are coming up.'
    ]
  },
  {
    id: 'feature-streak',
    title: [
      'Серия ухода',
      'Care streak'
    ],
    text: [
      'Если серия прервалась, в карточке серии будет видна причина, а заморозка поможет сохранить счёт.',
      'If a streak breaks, the reason will show on the streak card, and a freeze can help keep the count.'
    ]
  },
  {
    id: 'feature-today',
    title: [
      'Один тап на полив',
      'One tap to water'
    ],
    text: [
      'В сводке дня есть одна кнопка «Полить»: она отмечает все растения, которым нужен полив сегодня.',
      'The day summary has a single “Water” button: it marks every plant that needs watering today.'
    ]
  }
])

function localizeTip(tip) {
  if (!tip) return null
  return {
    id: tip.id,
    title: t(tip.title[0], tip.title[1]),
    text: t(tip.text[0], tip.text[1])
  }
}

function plantLabel(plants) {
  const names = (Array.isArray(plants) ? plants : [])
    .map(plant => (typeof plant?.name === 'string' ? plant.name.trim() : ''))
    .filter(Boolean)
    .slice(0, MAX_NAMED_PLANTS)

  if (names.length === 0) {
    return { text: t('Ваши растения', 'Your plants'), singular: false }
  }
  if (names.length === 1) {
    return { text: t(`«${names[0]}»`, `“${names[0]}”`), singular: true }
  }
  return {
    text: t(`«${names[0]}» и «${names[1]}»`, `“${names[0]}” and “${names[1]}”`),
    singular: false
  }
}

function dayIndex(date, timeZone) {
  const iso = zonedIsoDay(date, timeZone)
  if (!iso) return 0
  const parsed = toDate(iso)
  return Math.floor(parsed.getTime() / 86_400_000)
}

function pick(list, index) {
  if (!Array.isArray(list) || list.length === 0) return null
  const safeIndex = Math.abs(Math.trunc(index)) % list.length
  return list[safeIndex]
}

export function homeInsightSeenKey(now = new Date(), timeZone) {
  const iso = zonedIsoDay(now, timeZone)
  return iso ? `webplant.homeInsightSeen.${iso}` : 'webplant.homeInsightSeen'
}

export function buildDailyInsight({
  plants = [],
  seasonInfo = null,
  now = new Date(),
  timeZone
} = {}) {
  const season = seasonInfo?.season ?? 'autumn'
  const label = plantLabel(plants)
  const seasonTip = SEASON_PLANT_TIPS[season] ?? SEASON_PLANT_TIPS.autumn
  const index = dayIndex(now, timeZone)
  const careTip = localizeTip(SEASON_CARE_TIPS[season] ?? pick(BASE_CARE_TIPS, index))
  const featureTip = localizeTip(pick(FEATURE_TIPS, index))

  const items = [
    {
      id: `season-${season}`,
      title: t('Сезонный совет', 'Seasonal tip'),
      text: t(
        `${label.text} ${seasonTip.ru}.`,
        `${label.text} ${label.singular ? seasonTip.enSingular : seasonTip.enPlural}.`
      )
    },
    careTip,
    featureTip
  ].filter(Boolean)

  const iso = zonedIsoDay(now, timeZone)
  const parsed = iso ? toDate(iso) : new Date()

  return {
    key: iso || '',
    title: t('Что нового', 'What’s new'),
    dateLabel: t(
      `${parsed.getDate()} ${monthGenitive(parsed)}`,
      `${EN_MONTHS[parsed.getMonth()]} ${parsed.getDate()}`
    ),
    items
  }
}

export function homeInsightAriaLabel(insight) {
  if (!insight || !Array.isArray(insight.items) || insight.items.length === 0) {
    return t('Что нового', 'What’s new')
  }
  return t(
    `Что нового: ${insight.items.map(item => item.title).join(', ')}`,
    `What’s new: ${insight.items.map(item => item.title).join(', ')}`
  )
}
