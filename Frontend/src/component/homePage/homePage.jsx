import LogoMark from '../../assets/LogoMark.svg'
import Notification from '../../assets/NotifBtn.svg'
import LeafIcon from '../../assets/leaf.svg'
import MiniCalendar from '../MiniCalendar/MiniCalendar'
import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import check from '../../assets/check.svg'
import droplets from '../../assets/droplets.svg'
import VisionNextPlant from '../visionNextPlant/visionNextPlant'
import CareStreakCard from '../careStreak/CareStreakCard.jsx'
import CareActionSheet from '../careActions/CareActionSheet.jsx'
import DaySummary from './DaySummary.jsx'
import FirstDayCard from './FirstDayCard.jsx'
import MissedWateringCard from './MissedWateringCard.jsx'
import WeekSummary from './WeekSummary.jsx'
import CareTaskCard from './CareTaskCard.jsx'
import PlantDaySheet from './PlantDaySheet.jsx'
import { InsightButton, InsightPanel } from './DailyInsight.jsx'
import chevronleft from '../../assets/chevron-left.svg'
import IconTile from '../../assets/IconTile.svg'
import CalendarIcon from '../../assets/CalendarIcon.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import PlantPhoto from '../PlantPhoto/PlantPhoto'
import { API_URL } from '../../utils/api.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { trackEvent } from '../../utils/productEvents.js'
import { subscribeToNotificationChanges } from '../../utils/notificationSync.js'
import { setAppBadgeCount } from '../../utils/appBadge.js'
import { DEFAULT_TIME_ZONE } from '../../utils/timeZone.js'
import { TAB_ELEMENT_ID, TAB_PANEL_ID } from '../tools/tabs.js'
import { getSeasonInfo, seasonBadgeText } from '../../utils/season.js'
import {
  buildFirstDayFacts,
  firstDayDismissKey,
  selectFirstDayPlant
} from '../../utils/firstDayFacts.js'
import { buildWeekSummary } from '../../utils/weekSummary.js'
import {
  buildDailyInsight,
  homeInsightSeenKey
} from '../../utils/homeInsight.js'
import { buildPlantDayTasks } from '../../utils/plantDayTasks.js'
import {
  buildDayView,
  buildMissedDayEvents,
  dayOfMonth,
  diffInDays,
  monthGenitive,
  monthNominative,
  partitionScheduleDates,
  relativeDayLabel,
  toDate,
  toISODate,
  weekdayName
} from '../../utils/date.js'
import {
  splitNeedWateringPlants,
  zonedIsoDay
} from '../../utils/wateringNeeds.js'
import { isPushSupported } from '../../utils/pushNotifications.js'
import { PLANTS } from '../../data/plants.js'
import FirstPlantQuickAdd, {
  OnboardingChecklist
} from '../onboarding/onboarding.jsx'
import {
  buildQuickPlantPayload,
  clearFirstPlantPending,
  deriveOnboardingChecklist,
  describeCreatePlantError,
  parseIntervalDays,
  pickPopularPlants,
  readFirstPlantPending,
  saveFirstPlantPending
} from '../../utils/onboarding.js'
import { markWateredWithQueue } from '../../utils/offlineQueue.js'
import {
  careFutureMarkersFromSchedule,
  carePastMarkersFromTimeline,
  carePlannedEventsByDate
} from '../../utils/careEvents.js'
import { getUiLang, t } from '../../i18n/ui.js'

import './homePage.css'
import './homePage.desktop.css'
import './homeFeatures.css'
import './dark-theme.css'
import './notifications-button.css'

const EXIT_MS = 420
const POUR_ANIMATION_MS = 1200
const OFF_SCHEDULE_PREVIEW_COUNT = 3
const WATERING_NOTICE_TTL_MS = 8000

const POPULAR_PLANTS = pickPopularPlants(PLANTS)

const WATERING_TABS = [
  { id: 'today', labelRu: 'Полив', labelEn: 'Watering' },
  { id: 'care', labelRu: 'Уход', labelEn: 'Care' },
  { id: 'missed', labelRu: 'Пропущено', labelEn: 'Missed' }
]

const WATERING_TAB_ID = tabId => `homePageWateringTab-${tabId}`
const WATERING_PANEL_ID = 'homePageWateringPanel'

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]
const EN_WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
]
const EN_CARE_TITLES = {
  fertilize: 'Feeding',
  spray: 'Spraying',
  leaf_clean: 'Leaf wiping',
  rotate: 'Rotate toward light',
  pest_check: 'Pest check',
  humidity_support: 'Air humidity'
}

function pluralEn (count, one, many) {
  return Math.abs(Number(count)) === 1 ? one : many
}

function localWeekdayName (value) {
  return t(weekdayName(value), EN_WEEKDAYS[toDate(value).getDay()])
}

function localMonthNominative (value) {
  return t(monthNominative(value), EN_MONTHS[toDate(value).getMonth()])
}

function localRelativeDayLabel (value) {
  const difference = diffInDays(value, new Date())
  let english
  if (difference === 0) english = 'Today'
  else if (difference === -1) english = 'Yesterday'
  else if (difference === 1) english = 'Tomorrow'
  else {
    const amount = Math.abs(difference)
    const unit = pluralEn(amount, 'day', 'days')
    english = difference > 1 ? `In ${amount} ${unit}` : `${amount} ${unit} ago`
  }
  return t(relativeDayLabel(value), english)
}

function plantWordForm (count) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'растение'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
    return 'растения'
  return 'растений'
}

function plural (count, forms) {
  const value = Math.abs(Number(count))
  if (!Number.isFinite(value)) return forms[2]
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return forms[0]
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
  return forms[2]
}

const DAY_WORD_FORMS = ['день', 'дня', 'дней']

function pluralizeDays (count) {
  return plural(count, DAY_WORD_FORMS)
}

function wateringEveryLabel (intervalDays) {
  const value = Number(intervalDays)
  if (!Number.isInteger(value) || value < 1) return '—'
  if (value === 1) return t('Каждый день', 'Every day')
  return t(
    `Каждые ${value} ${pluralizeDays(value)}`,
    `Every ${value} ${pluralEn(value, 'day', 'days')}`
  )
}

function wateringIntervalLabel (intervalDays) {
  const value = Number(intervalDays)
  if (!Number.isInteger(value) || value < 1) return '—'
  if (value === 1) return t('Раз в день', 'Once a day')
  return t(
    `Раз в ${value} ${pluralizeDays(value)}`,
    `Once every ${value} ${pluralEn(value, 'day', 'days')}`
  )
}

function getZonedDateParts (date, timeZone) {
  const safeDate = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date()
  const preferredTimeZone = timeZone || DEFAULT_TIME_ZONE

  const readParts = tz => {
    try {
      const parts = new Intl.DateTimeFormat(getUiLang() === 'en' ? 'en-US' : 'ru-RU', {
        timeZone: tz,
        hour: '2-digit',
        hourCycle: 'h23',
        weekday: 'long',
        day: 'numeric',
        month: 'long'
      }).formatToParts(safeDate)
      const values = {}
      for (const part of parts) {
        if (part.type !== 'literal') values[part.type] = part.value
      }
      const hours = Number(values.hour)
      if (!Number.isFinite(hours)) return null
      return {
        hours: hours % 24,
        day: values.day || String(safeDate.getDate()),
        month: values.month || '',
        weekday: values.weekday || ''
      }
    } catch {
      return null
    }
  }

  const zoned =
    readParts(preferredTimeZone) ||
    (preferredTimeZone !== DEFAULT_TIME_ZONE ? readParts(DEFAULT_TIME_ZONE) : null)
  if (zoned) return zoned

  console.warn('Не удалось определить дату в часовом поясе профиля, используется локальное время')
  return {
    hours: safeDate.getHours(),
    day: String(safeDate.getDate()),
    month: '',
    weekday: ''
  }
}

function getGreeting (hours) {
  if (!Number.isFinite(hours)) return t('Добрый день!', 'Good afternoon!')
  if (hours < 5) return t('Доброй ночи!', 'Good night!')
  if (hours < 12) return t('Доброе утро!', 'Good morning!')
  if (hours < 18) return t('Добрый день!', 'Good afternoon!')
  return t('Добрый вечер!', 'Good evening!')
}

function badgeValue (count) {
  const value = Number(count) || 0
  if (value <= 0) return ''
  return value > 99 ? '99+' : String(value)
}

function readReminderState () {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  if (window.Notification.permission === 'granted') return 'granted'
  if (window.Notification.permission === 'denied') return 'denied'
  return isPushSupported() ? 'default' : 'unsupported'
}

function plantMainPhoto (plant) {
  return (
    plant?.photos?.find(photo => photo.is_main)?.url ??
    plant?.photos?.[0]?.url ??
    plant?.photo_url ??
    plant?.photo_thumb_url ??
    null
  )
}

function readStoredFlag (key) {
  if (!key) return false
  try {
    return window.localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function storeFlag (key) {
  if (!key) return
  try {
    window.localStorage.setItem(key, '1')
  } catch {
    return
  }
}

function HomePage ({
  user,
  onTabChange,
  onCollectionSummary,
  onRequestPushPrompt
}) {
  const navigate = useNavigate()
  const [plant, setPlant] = useState([])
  const [allPlants, setAllPlants] = useState([])
  const [wateringId, setWateringId] = useState(null)
  const [deletingWateringId, setDeletingWateringId] = useState(null)
  const [removingId, setRemovingId] = useState(null)
  const [selectedDate, setSelectedDate] = useState(null)
  const [missedWateringId, setMissedWateringId] = useState(null)
  const [skippingMissedId, setSkippingMissedId] = useState(null)
  const [schedule, setSchedule] = useState([])
  const [history, setHistory] = useState([])
  const [carePastTypes, setCarePastTypes] = useState(() => new Map())
  const [careFutureTypes, setCareFutureTypes] = useState(() => new Map())
  const [careScheduleItems, setCareScheduleItems] = useState([])
  const [now, setNow] = useState(new Date())
  const [isLoading, setIsLoading] = useState(true)
  const [dataError, setDataError] = useState('')
  const [actionError, setActionError] = useState('')
  const [badgeText, setBadgeText] = useState('')
  const [offScheduleTarget, setOffScheduleTarget] = useState(null)
  const [pouringOffSchedule, setPouringOffSchedule] = useState(null)
  const [offScheduleExpanded, setOffScheduleExpanded] = useState(false)
  const [wateringTab, setWateringTab] = useState('today')
  const [creatingPlantSlug, setCreatingPlantSlug] = useState(null)
  const [onboardingError, setOnboardingError] = useState('')
  const [onboarding, setOnboarding] = useState(null)
  const [reminderState, setReminderState] = useState('default')
  const [wateringNotice, setWateringNotice] = useState('')
  const [careRefreshKey, setCareRefreshKey] = useState(0)
  const [batchWatering, setBatchWatering] = useState(false)
  const [careMarkingKey, setCareMarkingKey] = useState('')
  const [plantSheet, setPlantSheet] = useState(null)
  const [careSheet, setCareSheet] = useState(null)
  const [sheetNotice, setSheetNotice] = useState('')
  const [insightOpen, setInsightOpen] = useState(false)
  const [insightSeen, setInsightSeen] = useState(false)
  const [firstDayDismissed, setFirstDayDismissed] = useState(false)

  const calendarRef = useRef(null)
  const wateringTabRefs = useRef(new Map())
  const pendingTimers = useRef(new Set())
  const currentDayRef = useRef(toISODate(new Date()))
  const lastRefreshAtRef = useRef(0)

  useEffect(
    () => () => {
      for (const timer of pendingTimers.current) clearTimeout(timer)
      pendingTimers.current.clear()
    },
    []
  )

  const scheduleTimeout = useCallback((callback, delay) => {
    const timer = setTimeout(() => {
      pendingTimers.current.delete(timer)
      callback()
    }, delay)
    pendingTimers.current.add(timer)
    return timer
  }, [])

  const setWateringTabRef = tabId => node => {
    if (node) {
      wateringTabRefs.current.set(tabId, node)
    } else {
      wateringTabRefs.current.delete(tabId)
    }
  }

  const handleWateringTabKeyDown = (event, index) => {
    let nextIndex = null

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = index + 1
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = index - 1
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = WATERING_TABS.length - 1
    }

    if (nextIndex === null) return

    event.preventDefault()
    const nextTab =
      WATERING_TABS[(nextIndex + WATERING_TABS.length) % WATERING_TABS.length]
    wateringTabRefs.current.get(nextTab.id)?.focus()
    setWateringTab(nextTab.id)
  }

  const scheduleMap = useMemo(() => {
    const map = new Map()
    for (const item of schedule) map.set(item.date, item.plants ?? [])
    return map
  }, [schedule])

  const historyMap = useMemo(() => {
    const map = new Map()
    for (const item of history) {
      map.set(item.date, item)
    }
    return map
  }, [history])

  const pastDatesSet = useMemo(
    () => new Set(history.filter(item => item.hasWatering).map(item => item.date)),
    [history]
  )

  const plannedCareByDate = useMemo(
    () => carePlannedEventsByDate(careScheduleItems),
    [careScheduleItems]
  )

  const { planned: plannedDates, missed: missedScheduleDates } = useMemo(
    () => partitionScheduleDates(schedule, now),
    [schedule, now]
  )

  const overdueDatesSet = useMemo(() => {
    const set = new Set(missedScheduleDates)
    for (const item of history) {
      if (item.hasOverdue) set.add(item.date)
    }
    return set
  }, [history, missedScheduleDates])

  const getWateringPlant = useCallback(async () => {
    const response = await fetchWithTimeout(`${API_URL}/plants/need-watering`, {
      method: 'GET',
      credentials: 'include'
    })
    if (!response.ok) {
      throw new Error(
        t(
          `Не удалось загрузить список полива: HTTP ${response.status}`,
          `Couldn’t load the watering list: HTTP ${response.status}`
        )
      )
    }
    const data = await response.json()
    if (!Array.isArray(data))
      throw new Error(t('Сервер вернул некорректный список полива', 'The server returned an invalid watering list'))
    setPlant(data)
  }, [])

  const getNotifications = useCallback(async () => {
    try {
      const response = await fetchWithTimeout(
        `${API_URL}/notifications/unread-count`,
        {
          method: 'GET',
          credentials: 'include'
        }
      )
      if (response.status === 401) {
        navigate('/login', { replace: true })
        return
      }
      if (!response.ok) {
        throw new Error(
          t(
            `Не удалось определить кол-во непрочитанных уведомлений ${response.status}`,
            `Couldn’t get the unread notification count (${response.status})`
          )
        )
      }
      const data = await response.json()
      if (Number.isInteger(data?.unreadCount)) {
        setBadgeText(data)
        setAppBadgeCount(data.unreadCount)
      }
    } catch (error) {
      console.warn('Не удалось загрузить уведомления:', error)
    }
  }, [navigate])

  const getAllPlants = useCallback(async () => {
    const response = await fetchWithTimeout(`${API_URL}/plants`, {
      method: 'GET',
      credentials: 'include'
    })
    if (!response.ok) {
      throw new Error(
        t(
          `Не удалось загрузить растения: HTTP ${response.status}`,
          `Couldn’t load plants: HTTP ${response.status}`
        )
      )
    }
    const data = await response.json()
    if (!Array.isArray(data))
      throw new Error(t('Сервер вернул некорректный список растений', 'The server returned an invalid plant list'))
    setAllPlants(data)
  }, [])

  const getPlantSchedule = useCallback(async () => {
    const response = await fetchWithTimeout(`${API_URL}/plants/schedule`, {
      method: 'GET',
      credentials: 'include'
    })
    if (!response.ok) {
      throw new Error(
        t(
          `Не удалось загрузить расписание: HTTP ${response.status}`,
          `Couldn’t load the schedule: HTTP ${response.status}`
        )
      )
    }
    const data = await response.json()
    if (!Array.isArray(data.items))
      throw new Error(t('Сервер вернул некорректное расписание', 'The server returned an invalid schedule'))
    setSchedule(data.items)
  }, [])

  const getPlantHistory = useCallback(async () => {
    const response = await fetchWithTimeout(`${API_URL}/plants/timeline`, {
      method: 'GET',
      credentials: 'include'
    })
    if (!response.ok) {
      throw new Error(
        t(
          `Не удалось загрузить историю полива: HTTP ${response.status}`,
          `Couldn’t load watering history: HTTP ${response.status}`
        )
      )
    }
    const data = await response.json()
    if (!Array.isArray(data.items))
      throw new Error(t('Сервер вернул некорректную историю полива', 'The server returned invalid watering history'))
    const normalized = data.items.map(item => {
      const events = Array.isArray(item.events) ? item.events : []
      const hasOverdue = events.some(
        e => e.kind === 'overdue' || e.kind === 'skipped'
      )
      const hasWatered = events.some(e => e.kind === 'watered')
      const hasWatering = events.some(e => e.kind !== 'care')
      return {
        date: item.date,
        events,
        hasOverdue,
        hasWatered,
        hasWatering
      }
    })

    setHistory(normalized)
    setCarePastTypes(carePastMarkersFromTimeline(data.items))
  }, [])

  const getCareSchedule = useCallback(async () => {
    try {
      const response = await fetchWithTimeout(
        `${API_URL}/plants/care-schedule?days=90`,
        {
          method: 'GET',
          credentials: 'include'
        }
      )
      if (!response.ok) {
        throw new Error(
          t(
            `Не удалось загрузить расписание ухода: HTTP ${response.status}`,
            `Couldn’t load the care schedule: HTTP ${response.status}`
          )
        )
      }
      const data = await response.json()
      if (!Array.isArray(data.items)) {
        throw new Error(t('Сервер вернул некорректное расписание ухода', 'The server returned an invalid care schedule'))
      }
      setCareScheduleItems(data.items)
      setCareFutureTypes(careFutureMarkersFromSchedule(data.items))
    } catch (error) {
      console.warn('Не удалось загрузить расписание ухода:', error)
    }
  }, [])

  const loadHomeData = useCallback(
    async ({ showLoading = false } = {}) => {
      setDataError('')
      setActionError('')
      if (showLoading) setIsLoading(true)

      const results = await Promise.allSettled([
        getWateringPlant(),
        getAllPlants(),
        getPlantSchedule(),
        getPlantHistory(),
        getCareSchedule()
      ])
      const errors = results
        .slice(0, -1)
        .filter(result => result.status === 'rejected')
        .map(result => result.reason)

      if (errors.length) {
        errors.forEach(error =>
          console.error('Ошибка загрузки главного экрана:', error)
        )
        setDataError(
          t(
            'Не удалось загрузить часть данных. Проверьте подключение и попробуйте ещё раз.',
            'Couldn’t load some of the data. Check your connection and try again.'
          )
        )
      } else {
        setDataError('')
      }
      setCareRefreshKey(value => value + 1)
      setIsLoading(false)
    },
    [
      getWateringPlant,
      getAllPlants,
      getPlantSchedule,
      getPlantHistory,
      getCareSchedule
    ]
  )

  useEffect(() => {
    loadHomeData()
    getNotifications()
  }, [loadHomeData, getNotifications])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  useEffect(
    () =>
      subscribeToNotificationChanges(() => {
        void getNotifications()
      }),
    [getNotifications]
  )

  useEffect(() => {
    const refreshReminderState = () => setReminderState(readReminderState())

    refreshReminderState()
    window.addEventListener('focus', refreshReminderState)
    document.addEventListener('visibilitychange', refreshReminderState)

    return () => {
      window.removeEventListener('focus', refreshReminderState)
      document.removeEventListener('visibilitychange', refreshReminderState)
    }
  }, [])

  useEffect(() => {
    const refresh = ({ force = false } = {}) => {
      const current = new Date()
      setNow(current)
      const dayKey = toISODate(current)
      const dayChanged = dayKey !== currentDayRef.current
      if (!dayChanged && !force) return
      currentDayRef.current = dayKey
      const timestamp = Date.now()
      if (timestamp - lastRefreshAtRef.current < 5000) return
      lastRefreshAtRef.current = timestamp
      void loadHomeData()
      void getNotifications()
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refresh({ force: true })
    }
    const handleFocus = () => refresh({ force: true })
    const handleOnline = () => refresh({ force: true })

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('focus', handleFocus)
    window.addEventListener('online', handleOnline)
    const dayTimer = setInterval(() => refresh(), 60_000)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('online', handleOnline)
      clearInterval(dayTimer)
    }
  }, [getNotifications, loadHomeData])

  useEffect(() => {
    if (!offScheduleTarget) return undefined

    const handleKeyDown = event => {
      if (event.key === 'Escape') setOffScheduleTarget(null)
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [offScheduleTarget])

  const showWateringNotice = useCallback(
    message => {
      setWateringNotice(message)
      scheduleTimeout(() => {
        setWateringNotice(current => (current === message ? '' : current))
      }, WATERING_NOTICE_TTL_MS)
    },
    [scheduleTimeout]
  )

  const collectionSummary = useMemo(
    () => ({
      plantCount: allPlants.length,
      hasWatering:
        history.some(item => item.hasWatered) ||
        Boolean(onboarding?.firstWateringDone)
    }),
    [allPlants, history, onboarding]
  )

  useEffect(() => {
    onCollectionSummary?.(collectionSummary)
  }, [onCollectionSummary, collectionSummary])

  useEffect(() => {
    if (onboarding || isLoading || allPlants.length === 0) return

    const pending = readFirstPlantPending()
    if (!pending) return

    const existing = allPlants.find(item => item.id === pending.id)
    if (!existing || existing.last_watered_at) {
      clearFirstPlantPending()
      return
    }

    setOnboarding({
      plant: {
        id: existing.id,
        name: existing.name || pending.name,
        intervalDays: parseIntervalDays(existing.watering_interval_days),
        image: ''
      },
      firstWateringDone: false,
      dismissed: false
    })
  }, [allPlants, isLoading, onboarding])

  const createFirstPlant = async popularPlant => {
    if (creatingPlantSlug || !popularPlant?.name) return

    const payload = buildQuickPlantPayload(popularPlant)
    if (!payload) {
      setOnboardingError(t(
        'Не удалось подготовить данные растения. Попробуйте другое.',
        'Couldn’t prepare the plant data. Try another one.'
      ))
      return
    }

    setCreatingPlantSlug(popularPlant.slug)
    setOnboardingError('')
    setWateringNotice('')

    try {
      const response = await fetchWithTimeout(`${API_URL}/plants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'include'
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(describeCreatePlantError({ status: response.status, data }))
      }
      if (!data || !data.id) {
        throw new Error(t(
          'Сервер не вернул созданное растение. Обновите страницу.',
          'The server didn’t return the created plant. Refresh the page.'
        ))
      }

      trackEvent('plant_created', {
        source: 'onboarding_quick_add',
        hasSpecies: Boolean(payload.species),
        intervalDays: payload.watering_interval_days
      })

      const createdName = data.name || payload.name
      setOnboarding({
        plant: {
          id: data.id,
          name: createdName,
          intervalDays: payload.watering_interval_days,
          image: popularPlant.image || ''
        },
        firstWateringDone: false,
        dismissed: false
      })
      setWateringTab('today')
      saveFirstPlantPending({
        id: data.id,
        name: createdName,
        intervalDays: payload.watering_interval_days
      })
      showWateringNotice(
        t(
          `«${createdName}» добавлено. Отметьте первый полив в блоке «Сегодня».`,
          `“${createdName}” was added. Mark the first watering in the “Today” section.`
        )
      )
      await loadHomeData()
    } catch (error) {
      console.error('Ошибка добавления первого растения:', error)
      const rawMessage = typeof error?.message === 'string' ? error.message : ''
      const isNetworkError =
        /failed to fetch|load failed|network|timeout|aborted|превышено/i.test(
          rawMessage
        )
      setOnboardingError(
        isNetworkError
          ? t('Нет сети. Проверьте подключение и попробуйте снова.', 'No connection. Check your network and try again.')
          : rawMessage || t('Не удалось добавить растение. Попробуйте ещё раз.', 'Couldn’t add the plant. Try again.')
      )
    } finally {
      setCreatingPlantSlug(null)
    }
  }

  const markFirstWatering = async () => {
    const firstPlant = onboarding?.plant
    if (!firstPlant || onboarding.firstWateringDone || wateringId) return

    const plantId = firstPlant.id
    setWateringId(plantId)

    try {
      const result = await markWateredWithQueue(plantId)
      const alreadyWatered = result?.status === 409

      if (!alreadyWatered && (!result || !result.ok)) {
        throw new Error(
          result?.data?.message ||
            t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
        )
      }

      trackEvent('watering_marked', { onTime: true })
      clearFirstPlantPending()

      if (!alreadyWatered && result.queued) {
        showWateringNotice(
          t(
            'Нет сети — отметка сохранена и отправится автоматически',
            'No connection — your mark was saved and will be sent automatically'
          )
        )
        setPlant(prev => prev.filter(item => item.id !== plantId))
      } else {
        showWateringNotice(
          alreadyWatered
            ? t('Полив уже отмечен — шаг засчитан.', 'Watering is already marked — the step counts.')
            : t(
                'Первый полив отмечен. Дальше подскажем, когда полить снова.',
                'First watering marked. We’ll let you know when to water again.'
              )
        )
        setRemovingId(plantId)
        scheduleTimeout(() => {
          setPlant(prev => prev.filter(item => item.id !== plantId))
          setRemovingId(null)
        }, EXIT_MS)
        if (!alreadyWatered) await loadHomeData()
      }

      setOnboarding(current =>
        current && current.plant.id === plantId
          ? { ...current, firstWateringDone: true }
          : current
      )
    } catch (error) {
      console.error('Ошибка отметки первого полива:', error)
      setActionError(
        error.message || t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
      )
    } finally {
      setWateringId(null)
    }
  }

  const handleChecklistAction = type => {
    if (type === 'mark-watering') {
      void markFirstWatering()
      return
    }
    if (type === 'enable-reminders') {
      const requested = onRequestPushPrompt?.()
      if (requested) {
        showWateringNotice(
          t(
            'Разрешите уведомления в появившемся окне — напомним о поливе.',
            'Allow notifications in the window that appears — we’ll remind you to water.'
          )
        )
      } else {
        showWateringNotice(
          t(
            'Уведомления можно включить позже в настройках профиля.',
            'You can turn on notifications later in your profile settings.'
          )
        )
      }
    }
  }

  const dismissOnboardingChecklist = () => {
    setOnboarding(current =>
      current ? { ...current, dismissed: true } : current
    )
  }

  const onboardingChecklist = useMemo(() => {
    if (!onboarding) return null
    return deriveOnboardingChecklist({
      plantName: onboarding.plant.name,
      reminderState,
      hasWatered: onboarding.firstWateringDone
    })
  }, [onboarding, reminderState])

  const waterPlant = async (plantId, { onTime = true } = {}) => {
    if (!plantId || wateringId) return false
    setActionError('')
    setWateringId(plantId)

    try {
      const result = await markWateredWithQueue(plantId)

      if (!result || !result.ok) {
        throw new Error(
          result?.data?.message ||
            t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
        )
      }

      trackEvent('watering_marked', { onTime })

      if (result.queued) {
        showWateringNotice(
          t(
            'Нет сети — отметка сохранена и отправится автоматически',
            'No connection — your mark was saved and will be sent automatically'
          )
        )
        setPlant(prev => prev.filter(p => p.id !== plantId))
        setWateringId(null)
        return true
      }

      setRemovingId(plantId)

      scheduleTimeout(() => {
        setPlant(prev => prev.filter(p => p.id !== plantId))
        setRemovingId(null)
        setWateringId(null)
      }, EXIT_MS)

      void loadHomeData()
      return true
    } catch (error) {
      console.error('Ошибка полива:', error)
      setActionError(
        error.message || t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
      )
      setWateringId(null)
      return false
    }
  }

  const deleteWatering = async (plantId, logId) => {
    if (deletingWateringId) return false

    setDeletingWateringId(logId)
    try {
      const response = await fetchWithTimeout(
        `${API_URL}/plants/${plantId}/water/${logId}`,
        { method: 'DELETE', credentials: 'include' }
      )
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(
          errorData.message ||
            t(
              `Не удалось удалить запись: HTTP ${response.status}`,
              `Couldn’t delete the entry: HTTP ${response.status}`
            )
        )
      }

      setSelectedDate(null)
      await loadHomeData()
      return true
    } catch (error) {
      console.error('Ошибка удаления записи о поливе:', error)
      setActionError(error.message || t('Не удалось удалить запись о поливе.', 'Couldn’t delete the watering entry.'))
      return false
    } finally {
      setDeletingWateringId(null)
    }
  }

  const deleteCareAction = async (plantId, logId) => {
    if (plantId === null || plantId === undefined) {
      return { ok: false, message: '' }
    }
    if (logId === null || logId === undefined) {
      return { ok: false, message: '' }
    }

    try {
      const response = await fetchWithTimeout(
        `${API_URL}/plants/${plantId}/care-actions/${logId}`,
        { method: 'DELETE', credentials: 'include' }
      )
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(
          errorData.message ||
            t(
              `Не удалось отменить действие ухода: HTTP ${response.status}`,
              `Couldn’t undo the care action: HTTP ${response.status}`
            )
        )
      }

      await loadHomeData()
      return { ok: true, message: '' }
    } catch (error) {
      console.error('Ошибка отмены действия ухода:', error)
      return {
        ok: false,
        message:
          error.message || t(
            'Не удалось отменить действие ухода. Попробуйте ещё раз.',
            'Couldn’t undo the care action. Try again.'
          )
      }
    }
  }

  const waterMissedPlant = async (plantId, scheduledFor) => {
    if (!plantId || missedWateringId) {
      return { ok: false, message: '' }
    }

    setMissedWateringId(plantId)
    let alreadyWatered = false
    try {
      const result = await markWateredWithQueue(plantId, { scheduledFor })
      alreadyWatered = result?.status === 409

      if (!alreadyWatered && (!result || !result.ok)) {
        throw new Error(
          result?.data?.message ||
            t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
        )
      }

      trackEvent('watering_marked', { onTime: false })

      if (!alreadyWatered && result.queued) {
        showWateringNotice(
          t(
            'Нет сети — отметка сохранена и отправится автоматически',
            'No connection — your mark was saved and will be sent automatically'
          )
        )
        return { ok: true, queued: true, convertedSkip: false }
      }

      await loadHomeData()
      return {
        ok: true,
        alreadyWatered,
        convertedSkip: Boolean(result?.data?.converted_skip)
      }
    } catch (error) {
      console.error('Ошибка отметки просроченного полива:', error)
      if (alreadyWatered) await loadHomeData()
      return {
        ok: false,
        message:
          error.message || t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
      }
    } finally {
      setMissedWateringId(null)
    }
  }

  const skipMissedPlant = async (plantId, intervalDays) => {
    if (!plantId || skippingMissedId) return

    setSkippingMissedId(plantId)
    try {
      const days = Number.isInteger(intervalDays) && intervalDays > 0 ? intervalDays : 1
      const response = await fetchWithTimeout(`${API_URL}/plants/${plantId}/skip`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ days })
      })

      if (response.status === 401) {
        navigate('/login', { replace: true })
        return
      }

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 404 || response.status === 501) {
          throw new Error(t(
            'Пропуск полива пока недоступен: сервер ещё не обновлён.',
            'Skipping a watering isn’t available yet: the server hasn’t been updated.'
          ))
        }
        throw new Error(data.message || t(
          `Не удалось пропустить полив: HTTP ${response.status}`,
          `Couldn’t skip the watering: HTTP ${response.status}`
        ))
      }

      showWateringNotice(t('Полив пропущен — следующий по графику.', 'Watering skipped — moving on to the next scheduled one.'))
      await loadHomeData()
    } catch (error) {
      console.error('Ошибка пропуска полива:', error)
      showWateringNotice(error.message || t('Не удалось пропустить полив. Попробуйте ещё раз.', 'Couldn’t skip the watering. Try again.'))
    } finally {
      setSkippingMissedId(null)
    }
  }

  const capitalize = value => value.charAt(0).toUpperCase() + value.slice(1)
  const timeZone = user?.timezone || DEFAULT_TIME_ZONE
  const zonedNow = useMemo(() => getZonedDateParts(now, timeZone), [now, timeZone])
  const greeting = getGreeting(zonedNow.hours)
  const todayLabel = t(
    `Сегодня, ${zonedNow.day} ${zonedNow.month}`,
    `Today, ${zonedNow.month} ${zonedNow.day}`
  ).trim()
  const displayName = user?.name || user?.username || t('садовод', 'gardener')

  const allPlantsMap = useMemo(() => {
    const map = new Map()
    for (const p of allPlants) map.set(p.id, p)
    return map
  }, [allPlants])

  const { today: todayPlants, missed: missedPlants } = useMemo(
    () => splitNeedWateringPlants(plant, { now, timeZone }),
    [plant, now, timeZone]
  )

  const missedCount = missedPlants.length
  const needWateringUnavailable =
    Boolean(dataError) && plant.length === 0 && allPlants.length === 0
  const collectionEmpty = plant.length === 0 && allPlants.length === 0

  const seasonInfo = useMemo(
    () => getSeasonInfo(now, timeZone),
    [now, timeZone]
  )
  const seasonBadge = seasonBadgeText(seasonInfo)
  const todayIso = useMemo(() => zonedIsoDay(now, timeZone), [now, timeZone])

  const careToday = useMemo(
    () =>
      careScheduleItems.filter(item => {
        if (!item || typeof item !== 'object') return false
        if (!item.date || item.date !== todayIso) return false
        return Boolean(item.action_code)
      }),
    [careScheduleItems, todayIso]
  )
  const careTodayCount = careToday.length

  const weekSummary = useMemo(
    () =>
      buildWeekSummary({
        schedule,
        careItems: careScheduleItems,
        now,
        timeZone
      }),
    [schedule, careScheduleItems, now, timeZone]
  )

  const dailyInsight = useMemo(
    () => buildDailyInsight({ plants: allPlants, seasonInfo, now, timeZone }),
    [allPlants, seasonInfo, now, timeZone]
  )
  const insightKey = useMemo(
    () => homeInsightSeenKey(now, timeZone),
    [now, timeZone]
  )

  const firstDayPlant = useMemo(
    () => selectFirstDayPlant(allPlants, { now }),
    [allPlants, now]
  )
  const firstDayFacts = useMemo(
    () =>
      firstDayPlant
        ? buildFirstDayFacts({ plant: firstDayPlant, now, seasonInfo })
        : [],
    [firstDayPlant, now, seasonInfo]
  )

  const daySummaryText = useMemo(() => {
    const count = todayPlants.length
    if (count === 0) return ''
    const names = todayPlants.map(item => item.name).filter(Boolean)
    const shown = names
      .slice(0, 2)
      .map(name => t(`«${name}»`, `“${name}”`))
      .join(', ')
    const rest = names.length > 2
      ? t(` и ещё ${names.length - 2}`, ` and ${names.length - 2} more`)
      : ''
    if (count === 1) {
      return t(
        `${shown} ждёт полива — отметьте, когда польёте.`,
        `${shown} needs water — mark it when you water it.`
      )
    }
    return t(
      `${shown}${rest} — ${count} ${plantWordForm(count)} ждут полива.`,
      `${shown}${rest} — ${count} ${pluralEn(count, 'plant', 'plants')} need water.`
    )
  }, [todayPlants])

  useEffect(() => {
    const key = firstDayPlant ? firstDayDismissKey(firstDayPlant.id, now) : ''
    if (!key) return
    setFirstDayDismissed(readStoredFlag(key))
  }, [firstDayPlant, now])

  useEffect(() => {
    setInsightSeen(readStoredFlag(insightKey))
  }, [insightKey])

  const firstPlantId = onboarding?.plant?.id ?? null
  const firstPlantIsDueToday =
    firstPlantId !== null &&
    (todayPlants.some(item => item.id === firstPlantId) ||
      missedPlants.some(entry => entry.plant?.id === firstPlantId))

  const buildDay = useCallback(
    date => {
      const target = toDate(date)
      const relative = localRelativeDayLabel(target)
      const iso = toISODate(target)
      const futurePlants = scheduleMap.get(iso) ?? []
      const pastItem = historyMap.get(iso) ?? null
      const pastEvents = pastItem?.events ?? []
      const careEvents = pastEvents.filter(event => event?.kind === 'care')
      const wateringEvents = pastEvents.filter(event => event?.kind !== 'care')
      const plannedCare = plannedCareByDate.get(iso) ?? []
      const plannedCareEvents = plannedCare.map(item => ({
        kind: 'care_planned',
        action_code: item.action_code,
        title: item.title,
        plant: { id: item.plant_id, name: item.plant_name }
      }))

      const view = buildDayView({
        date: target,
        now,
        plannedPlants: futurePlants,
        events: wateringEvents
      })

      const overdueTodayEvents = iso === todayIso
        ? buildMissedDayEvents(missedPlants, {
            excludePlantIds: [
              ...view.events.map(event => event?.plant?.id),
              ...view.plants.map(plant => plant?.id)
            ]
          }).map(event => {
            const fullPlant = allPlantsMap.get(event.plant.id)
            return fullPlant ? { ...event, plant: { ...fullPlant, ...event.plant } } : event
          })
        : []

      const events = [
        ...overdueTodayEvents,
        ...view.events,
        ...careEvents,
        ...plannedCareEvents
      ]
      const kind =
        view.kind === 'empty' && events.length
          ? view.isPastDay
            ? 'past'
            : 'future'
          : view.kind

      return {
        date: target,
        diffDays: diffInDays(target, now),
        relative,
        iso,
        kind,
        plants: view.plants,
        events,
        futurePlants,
        pastEvents,
        hasOverdue: pastItem?.hasOverdue ?? false,
        hasWatered: pastItem?.hasWatered ?? false,
        dayNumber: String(dayOfMonth(target)),
        dayOfWeek: capitalize(localWeekdayName(target)),
        month: capitalize(localMonthNominative(target)),
        year: String(target.getFullYear()),
        full: t(
          `${capitalize(weekdayName(target))}, ${dayOfMonth(target)} ${monthGenitive(target)}`,
          `${EN_WEEKDAYS[target.getDay()]}, ${EN_MONTHS[target.getMonth()]} ${dayOfMonth(target)}`
        )
      }
    },
    [scheduleMap, historyMap, plannedCareByDate, now, todayIso, missedPlants, allPlantsMap]
  )

  const selectedDay = useMemo(
    () => (selectedDate ? buildDay(selectedDate) : null),
    [selectedDate, buildDay]
  )

  const handleSelectDay = useCallback(date => {
    const target = toDate(date)
    setSelectedDate(prev =>
      prev && prev.getTime() === target.getTime() ? null : target
    )
  }, [])

  const nextWatering = useMemo(() => {
    if (!selectedDay) return null
    const fromIso = selectedDay.iso

    const upcoming = schedule
      .filter(
        item =>
          item.date > fromIso &&
          item.plants?.length &&
          plannedDates.has(item.date)
      )
      .sort((a, b) => a.date.localeCompare(b.date))

    if (!upcoming.length) return null

    const nextDate = toDate(upcoming[0].date)
    return {
      iso: upcoming[0].date,
      label: t(
        `${dayOfMonth(nextDate)} ${monthGenitive(nextDate)}`,
        `${EN_MONTHS[nextDate.getMonth()]} ${dayOfMonth(nextDate)}`
      )
    }
  }, [schedule, selectedDay, plannedDates])

  const handleGoToDate = useCallback(iso => {
    calendarRef.current?.scrollTo(iso)
    setSelectedDate(toDate(iso))
  }, [])

  const offSchedulePlants = useMemo(() => {
    const sorted = [...schedule].sort((a, b) => a.date.localeCompare(b.date))
    const plannedByPlant = new Map()
    const anyByPlant = new Map()

    for (const day of sorted) {
      for (const plant of day.plants ?? []) {
        const isPlanned =
          typeof plant.is_missed === 'boolean'
            ? !plant.is_missed
            : plannedDates.has(day.date)

        if (!anyByPlant.has(plant.id)) {
          anyByPlant.set(plant.id, { ...plant, nextDate: day.date })
        }
        if (isPlanned && !plannedByPlant.has(plant.id)) {
          plannedByPlant.set(plant.id, { ...plant, nextDate: day.date })
        }
      }
    }

    const source = plannedByPlant.size ? plannedByPlant : anyByPlant

    return [...source.values()].sort((a, b) =>
      a.nextDate.localeCompare(b.nextDate)
    )
  }, [schedule, plannedDates])

  const visibleOffSchedulePlants = useMemo(() => {
    const base = offScheduleExpanded
      ? offSchedulePlants
      : offSchedulePlants.slice(0, OFF_SCHEDULE_PREVIEW_COUNT)

    if (
      pouringOffSchedule &&
      !base.some(plant => plant.id === pouringOffSchedule.id)
    ) {
      return [...base, pouringOffSchedule]
    }

    return base
  }, [offSchedulePlants, offScheduleExpanded, pouringOffSchedule])

  const hiddenOffScheduleCount = Math.max(
    0,
    offSchedulePlants.length - OFF_SCHEDULE_PREVIEW_COUNT
  )

  const openOffScheduleConfirm = plant => {
    if (!plant || pouringOffSchedule || wateringId) return
    setOffScheduleTarget(plant)
  }

  const closeOffScheduleConfirm = () => {
    setOffScheduleTarget(null)
  }

  const confirmOffScheduleWater = async () => {
    const target = offScheduleTarget
    if (!target || pouringOffSchedule) return

    setOffScheduleTarget(null)
    setPouringOffSchedule(target)

    const startedAt = Date.now()
    await waterPlant(target.id)

    const elapsed = Date.now() - startedAt
    if (elapsed < POUR_ANIMATION_MS) {
      await new Promise(resolve => {
        scheduleTimeout(resolve, POUR_ANIMATION_MS - elapsed)
      })
    }

    setPouringOffSchedule(null)
  }

  const waterMissedCard = async (plantId, scheduledFor) => {
    const result = await waterMissedPlant(plantId, scheduledFor)
    if (!result || result.ok === false) {
      if (result?.message) showWateringNotice(result.message)
      return
    }
    if (result.queued) return
    showWateringNotice(
      result.alreadyWatered
        ? t('Полив за этот день уже отмечен — календарь обновлён.', 'Watering for this day is already marked — the calendar is updated.')
        : t('Полив отмечен — пропуск обновлён в календаре.', 'Watering marked — the missed watering is updated in the calendar.')
    )
  }

  const dismissFirstDay = () => {
    if (!firstDayPlant) return
    storeFlag(firstDayDismissKey(firstDayPlant.id, now))
    setFirstDayDismissed(true)
  }

  const toggleInsight = () => {
    if (insightOpen) {
      setInsightOpen(false)
      return
    }
    storeFlag(insightKey)
    setInsightSeen(true)
    setInsightOpen(true)
  }

  const waterAllToday = async () => {
    if (batchWatering || todayPlants.length === 0) return
    const targets = todayPlants.map(item => ({
      id: item.id,
      name: item.name || t('растение', 'plant')
    }))
    const count = targets.length

    setBatchWatering(true)
    setPlant(prev => prev.filter(item => !targets.some(target => target.id === item.id)))
    showWateringNotice(
      count === 1
        ? t(`Поливаем «${targets[0].name}»…`, `Watering “${targets[0].name}”…`)
        : t(
            `Отмечаем полив: ${count} ${plantWordForm(count)}…`,
            `Marking ${count} ${pluralEn(count, 'plant', 'plants')} as watered…`
          )
    )

    const failed = []
    for (const target of targets) {
      try {
        const result = await markWateredWithQueue(target.id)
        const alreadyWatered = result?.status === 409
        if (!alreadyWatered && (!result || !result.ok)) failed.push(target.name)
      } catch {
        failed.push(target.name)
      }
    }

    setBatchWatering(false)
    await loadHomeData()

    if (failed.length) {
      showWateringNotice(
        t(
          `Не удалось отметить: ${failed.join(', ')}. Попробуйте ещё раз.`,
          `Couldn’t mark: ${failed.join(', ')}. Try again.`
        )
      )
      return
    }
    showWateringNotice(
      count === 1
        ? t(
            `Полив отмечен: «${targets[0].name}». Хорошего дня!`,
            `Watering marked: “${targets[0].name}”. Have a good day!`
          )
        : t(
            `Полито: ${count} ${plantWordForm(count)}. Хорошего дня!`,
            `Watered: ${count} ${pluralEn(count, 'plant', 'plants')}. Have a good day!`
          )
    )
  }

  const wateringStateForPlant = plantId => {
    if (plantId === null || plantId === undefined) return null
    if (todayPlants.some(item => item.id === plantId)) return { kind: 'today' }
    const missedEntry = missedPlants.find(entry => entry.plant?.id === plantId)
    if (!missedEntry) return null
    const dueLabel = missedEntry.dueDay
      ? t(
          `${dayOfMonth(missedEntry.dueDay)} ${monthGenitive(missedEntry.dueDay)}`,
          `${EN_MONTHS[toDate(missedEntry.dueDay).getMonth()]} ${dayOfMonth(missedEntry.dueDay)}`
        )
      : ''
    return {
      kind: 'missed',
      scheduledFor: missedEntry.dueDay ?? null,
      description: dueLabel
        ? t(
            `Полив ${dueLabel} не отмечен — он ещё нужен?`,
            `Watering on ${dueLabel} wasn’t marked — is it still needed?`
          )
        : t(
            'Полив не отмечен — он ещё нужен?',
            'Watering wasn’t marked — is it still needed?'
          )
    }
  }

  const openPlantSheet = (item, watering = null) => {
    if (!item || item.id === null || item.id === undefined) return
    setSheetNotice('')
    setPlantSheet({ plant: item, watering })
  }

  const closePlantSheet = () => {
    setPlantSheet(null)
    setSheetNotice('')
  }

  const openCareSheet = (plantId = null, initialAction = 'fertilize') => {
    setCareSheet({ plantId, initialAction })
  }

  const closeCareSheet = () => {
    setCareSheet(null)
  }

  const openPlantSheetFromCareItem = item => {
    if (!item) return
    const plantId = item.plant_id
    const plantInfo = allPlantsMap.get(plantId) || {
      id: plantId,
      name: item.plant_name || t('Растение', 'Plant')
    }
    openPlantSheet(plantInfo, wateringStateForPlant(plantId))
  }

  const markCareTask = async (item, { product = '', dose = '' } = {}) => {
    if (!item?.plant_id || !item.action_code || careMarkingKey) return
    const key = `${item.plant_id}:${item.action_code}:${item.date || todayIso}`
    setCareMarkingKey(key)

    try {
      const payload = {
        action_code: item.action_code,
        plant_id: item.plant_id,
        performed_at: new Date().toISOString()
      }
      const productText = typeof product === 'string' ? product.trim() : ''
      const doseText = typeof dose === 'string' ? dose.trim() : ''
      if (productText) payload.product_name = productText
      if (doseText) payload.dose = doseText

      const response = await fetchWithTimeout(
        `${API_URL}/plants/${item.plant_id}/care-actions`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          credentials: 'include'
        }
      )

      if (response.status === 401) {
        navigate('/login', { replace: true })
        return
      }

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 404 || response.status === 501) {
          throw new Error(t(
            'Отметка ухода пока недоступна. Попробуйте позже.',
            'Marking care isn’t available yet. Try again later.'
          ))
        }
        throw new Error(
          data.message || t(
            `Не удалось сохранить уход: HTTP ${response.status}`,
            `Couldn’t save the care action: HTTP ${response.status}`
          )
        )
      }

      setCareScheduleItems(prev => prev.filter(entry => entry !== item))
      const label = item.title || t('уход', 'care')
      const actionLabel = EN_CARE_TITLES[item.action_code] ?? item.title ?? 'care'
      const plantName = item.plant_name || t('растение', 'plant')
      showWateringNotice(t(
        `Отмечено: ${label} · ${plantName}`,
        `Marked: ${actionLabel} · ${plantName}`
      ))
      setSheetNotice(t(`Отмечено: ${label}`, `Marked: ${actionLabel}`))
      await loadHomeData()
    } catch (error) {
      console.error('Ошибка отметки ухода:', error)
      const message =
        error?.message || t('Не удалось отметить уход. Попробуйте ещё раз.', 'Couldn’t mark the care action. Try again.')
      setActionError(message)
      setSheetNotice(message)
    } finally {
      setCareMarkingKey('')
    }
  }

  const plantSheetPlant = plantSheet?.plant ?? null
  const plantSheetPhoto = plantSheetPlant
    ? plantMainPhoto(allPlantsMap.get(plantSheetPlant.id)) ??
      plantMainPhoto(plantSheetPlant)
    : null
  const plantSheetTasks = useMemo(() => {
    if (!plantSheetPlant || !todayIso) return []
    return buildPlantDayTasks({
      plant: plantSheetPlant,
      iso: todayIso,
      watering: plantSheet?.watering ?? null,
      careItems: careScheduleItems
    }).tasks
  }, [plantSheetPlant, plantSheet?.watering, todayIso, careScheduleItems])

  const plantSheetWaterBusy =
    Boolean(plantSheetPlant) &&
    (wateringId === plantSheetPlant.id || missedWateringId === plantSheetPlant.id)

  const plantSheetCareBusyKey =
    plantSheetPlant && careMarkingKey
      ? careMarkingKey
      : ''

  const handleSheetWater = async plantId => {
    const ok = await waterPlant(plantId)
    if (!ok) {
      setSheetNotice(t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.'))
      return
    }
    setPlantSheet(current => (current ? { ...current, watering: null } : current))
    setSheetNotice(t('Полив отмечен', 'Watering marked'))
  }

  const handleSheetWaterLater = async (plantId, scheduledFor) => {
    const result = await waterMissedPlant(plantId, scheduledFor)
    if (!result || result.ok === false) {
      setSheetNotice(
        result?.message || t('Не удалось отметить полив. Попробуйте ещё раз.', 'Couldn’t mark the watering. Try again.')
      )
      return
    }
    setPlantSheet(current => (current ? { ...current, watering: null } : current))
    setSheetNotice(
      result.queued
        ? t('Нет сети — отметка отправится автоматически', 'No connection — your mark will be sent automatically')
        : t('Полив отмечен — пропуск обновлён', 'Watering marked — the missed watering is updated')
    )
  }

  const handleSheetMarkCare = task => {
    if (!plantSheetPlant || !task) return
    void markCareTask({
      plant_id: plantSheetPlant.id,
      plant_name: plantSheetPlant.name,
      action_code: task.actionCode,
      title: task.title,
      date: todayIso
    })
  }

  const renderWateringCard = item => {
    const fullInfo = allPlantsMap.get(item.id)
    const mainPhoto = plantMainPhoto(fullInfo) ?? plantMainPhoto(item)
    const isRemoving = removingId === item.id
    const isWatering = wateringId === item.id

    return (
      <div
        key={item.id}
        className={`plantRender ${isRemoving ? 'is-removing' : ''}`}
      >
        <Link
          to='/my-plants'
          className='description plantOpenLink'
          aria-label={t(`Открыть «${item.name}» в списке растений`, `Open “${item.name}” in the plant list`)}
        >
          {mainPhoto ? (
            <PlantPhoto src={mainPhoto} alt={item.name} />
          ) : (
            <div className='no-photo' />
          )}
          <div className='plant-info'>
            <p className='plant-name'>{item.name}</p>
            <div className='plant-details'>
              <span>{wateringEveryLabel(fullInfo?.watering_interval_days)}</span>
            </div>
            <div className='watering-badge'>
              <img src={droplets} alt='' />
              {t('Полить сегодня', 'Water today')}
            </div>
            {item.previousMissedWatering && (
              <div className='watering-badge watering-badge--overdue'>
                <img src={droplets} alt='' />
                {t('Предыдущий полив пропущен', 'Previous watering was missed')}
              </div>
            )}
          </div>
        </Link>
        <div className='plantCardActions'>
          <button
            type='button'
            className='plantCareButton'
            onClick={() => openPlantSheet(item, { kind: 'today' })}
            aria-label={t(`Задачи на сегодня: «${item.name}»`, `Tasks for today: “${item.name}”`)}
          >
            {t('Уход', 'Care')}
          </button>
          <button
            type='button'
            className={`check-button ${isWatering ? 'is-watering' : ''}`}
            onClick={() => waterPlant(item.id, { onTime: true })}
            disabled={Boolean(wateringId)}
            aria-busy={isWatering || undefined}
            aria-label={t(`Отметить, что «${item.name}» полит`, `Mark “${item.name}” as watered`)}
          >
            <img src={check} alt='' />
            <span>{t('Полить', 'Water')}</span>
          </button>
        </div>
      </div>
    )
  }

  const renderFirstWateringCard = () => {
    if (!onboarding || onboarding.firstWateringDone || firstPlantIsDueToday) {
      return null
    }

    const firstPlant = onboarding.plant
    const fullInfo = allPlantsMap.get(firstPlant.id)
    const mainPhoto =
      fullInfo?.photos?.find(photo => photo.is_main)?.url ??
      fullInfo?.photos?.[0]?.url
    const isWatering = wateringId === firstPlant.id
    const isRemoving = removingId === firstPlant.id

    return (
      <div
        key={`first-plant-${firstPlant.id}`}
        className={`plantRender plantRender--first ${
          isRemoving ? 'is-removing' : ''
        }`}
      >
        <Link
          to='/my-plants'
          className='description plantOpenLink'
          aria-label={t(`Открыть «${firstPlant.name}» в списке растений`, `Open “${firstPlant.name}” in the plant list`)}
        >
          {mainPhoto ? (
            <PlantPhoto src={mainPhoto} alt={firstPlant.name} />
          ) : (
            <div className='no-photo' />
          )}
          <div className='plant-info'>
            <p className='plant-name'>{firstPlant.name}</p>
            <div className='plant-details'>
              <span>{wateringEveryLabel(firstPlant.intervalDays)}</span>
            </div>
            <div className='watering-badge watering-badge--first'>
              <img src={droplets} alt='' />
              {t('Первый полив — отметьте, что полили', 'First watering — mark that you’ve watered it')}
            </div>
          </div>
        </Link>
        <button
          type='button'
          className={`check-button check-button--first ${
            isWatering ? 'is-watering' : ''
          }`}
          onClick={markFirstWatering}
          disabled={!!wateringId}
          aria-busy={isWatering || undefined}
          aria-label={t(`Уже полил(а) «${firstPlant.name}»`, `I’ve already watered “${firstPlant.name}”`)}
        >
          <img src={check} alt='' />
          <span>{t('Уже полил(а)', 'Already watered')}</span>
        </button>
      </div>
    )
  }

  return (
    <div
      className='homePageDashboard'
      role='tabpanel'
      id={TAB_PANEL_ID('home')}
      aria-labelledby={TAB_ELEMENT_ID('home')}
    >
      <div className='headerOfHOmePagw'>
        <div className='nameHeaderOfHomePage'>
          <img src={LogoMark} alt='' />
          <p>{greeting}</p>
          <h1 className='homePageMobileTitle'>{t('Мои растения', 'My plants')}</h1>
          <p className='homePageSeasonBadge'>
            <ThemedIcon
              className='homePageSeasonBadgeIcon'
              src={LeafIcon}
              alt=''
            />
            <span>{seasonBadge}</span>
          </p>
          {allPlants.length > 0 && (
            <Link to='/my-plants' className='homePageAllPlantsLink'>
              {t(`Все растения (${allPlants.length})`, `All plants (${allPlants.length})`)}
            </Link>
          )}
        </div>
        <InsightButton
          className='insightButton--mobile'
          hasNews={!insightSeen}
          expanded={insightOpen}
          onClick={toggleInsight}
        />
        <div
          className='notificationsButtonWrap'
          data-badge={badgeValue(badgeText.unreadCount)}
        >
          <button
            type='button'
            className='notificationsTrigger'
            onClick={() => navigate('/notifications')}
            aria-label={badgeValue(badgeText.unreadCount)
              ? t(
                  `Уведомления, непрочитанных: ${badgeValue(badgeText.unreadCount)}`,
                  `Notifications, unread: ${badgeValue(badgeText.unreadCount)}`
                )
              : t('Уведомления', 'Notifications')}
          >
            <ThemedIcon src={Notification} alt='' />
          </button>
        </div>
      </div>
      <div className='desktopDashboardHeader'>
        <div>
          <h1>{t('Мои растения', 'My plants')}</h1>
          <p>
            {greeting.replace('!', '')}, {displayName}
          </p>
        </div>
        <div className='desktopHeaderActions'>
          {allPlants.length > 0 && (
            <Link to='/my-plants' className='desktopAllPlantsLink'>
              {t(`Все растения (${allPlants.length})`, `All plants (${allPlants.length})`)}
            </Link>
          )}
          <span className='desktopSeasonBadge'>
            <ThemedIcon
              className='desktopSeasonBadgeIcon'
              src={LeafIcon}
              alt=''
            />
            {seasonBadge}
          </span>
          <InsightButton
            hasNews={!insightSeen}
            expanded={insightOpen}
            onClick={toggleInsight}
          />
          <span className='desktopDateBadge'>
            <img src={CalendarIcon} alt='' />
            {todayLabel}
          </span>
          <button
            type='button'
            className='desktopNotificationsButton'
            onClick={() => navigate('/notifications')}
            aria-label={badgeValue(badgeText.unreadCount)
              ? t(
                  `Уведомления, непрочитанных: ${badgeValue(badgeText.unreadCount)}`,
                  `Notifications, unread: ${badgeValue(badgeText.unreadCount)}`
                )
              : t('Уведомления', 'Notifications')}
          >
            <ThemedIcon src={Notification} alt='' />
            {badgeValue(badgeText.unreadCount) && (
              <span className='desktopNotificationsBadge'>
                {badgeValue(badgeText.unreadCount)}
              </span>
            )}
          </button>
        </div>
      </div>
      {insightOpen && (
        <InsightPanel
          insight={dailyInsight}
          onClose={() => setInsightOpen(false)}
        />
      )}
      <div className='homePageGrid'>
        <div className='homePageSidebar'>
          <MiniCalendar
            ref={calendarRef}
            onSelectDay={handleSelectDay}
            futureDates={plannedDates}
            pastDates={pastDatesSet}
            overdueDates={overdueDatesSet}
            externalIso={selectedDay?.iso}
            carePastTypes={carePastTypes}
            careFutureTypes={careFutureTypes}
          />
          <WeekSummary
            summary={weekSummary}
            loading={isLoading}
            error={dataError}
          />
        </div>
        <section className='homePageWatering'>
          {onboarding && !onboarding.dismissed && onboardingChecklist && (
            <OnboardingChecklist
              checklist={onboardingChecklist}
              onAction={handleChecklistAction}
              onDismiss={dismissOnboardingChecklist}
            />
          )}
          {firstDayPlant && !firstDayDismissed && firstDayFacts.length > 0 && (
            <FirstDayCard
              plantName={firstDayPlant.name || t('Новое растение', 'New plant')}
              photoUrl={plantMainPhoto(firstDayPlant)}
              facts={firstDayFacts}
              onDismiss={dismissFirstDay}
            />
          )}
          {wateringNotice && (
            <p className='homePageNotice' role='status' aria-live='polite'>
              <span>{wateringNotice}</span>
              <button
                type='button'
                className='homePageNoticeDismiss'
                onClick={() => setWateringNotice('')}
                aria-label={t('Скрыть сообщение', 'Hide the message')}
              >
                <span aria-hidden='true'>×</span>
              </button>
            </p>
          )}
          <div
            className='wateringTabs'
            role='tablist'
            aria-label={t('Полив и уход', 'Watering and care')}
          >
            <span
              className={`wateringTabsIndicator${
                wateringTab === 'care'
                  ? ' is-care'
                  : wateringTab === 'missed'
                    ? ' is-missed'
                    : ''
              }`}
              aria-hidden='true'
            />
            {WATERING_TABS.map((tab, index) => {
              const isActive = wateringTab === tab.id
              const isMissed = tab.id === 'missed'
              const isCare = tab.id === 'care'
              const badgeCount = isMissed
                ? missedCount
                : isCare
                  ? careTodayCount
                  : 0
              const tabLabel = isMissed
                ? t(
                    `Пропущенные поливы, просрочено: ${missedCount}`,
                    `Missed waterings, overdue: ${missedCount}`
                  )
                : isCare
                  ? t(
                      `Уход на сегодня, задач: ${careTodayCount}`,
                      `Care for today, tasks: ${careTodayCount}`
                    )
                  : t('Полив на сегодня', 'Watering for today')

              return (
                <button
                  key={tab.id}
                  ref={setWateringTabRef(tab.id)}
                  type='button'
                  role='tab'
                  id={WATERING_TAB_ID(tab.id)}
                  aria-selected={isActive}
                  aria-controls={WATERING_PANEL_ID}
                  aria-label={tabLabel}
                  tabIndex={isActive ? 0 : -1}
                  className={`wateringTab${
                    isMissed ? ' wateringTab--missed' : ''
                  }`}
                  onClick={() => setWateringTab(tab.id)}
                  onKeyDown={event => handleWateringTabKeyDown(event, index)}
                >
                  <span className='wateringTabLabel'>{t(tab.labelRu, tab.labelEn)}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`wateringTabBadge${
                        isMissed ? '' : ' wateringTabBadge--care'
                      }`}
                      aria-hidden='true'
                    >
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <div
            className='wateringPanel'
            id={WATERING_PANEL_ID}
            role='tabpanel'
            aria-labelledby={WATERING_TAB_ID(wateringTab)}
          >
            {actionError && (
              <p className='homePageDataError' role='alert'>
                {actionError}
                <button type='button' onClick={() => setActionError('')}>
                  {t('Скрыть', 'Hide')}
                </button>
              </p>
            )}
            {dataError && (
              <p className='homePageDataError' role='alert'>
                {dataError}
                <button
                  type='button'
                  onClick={() => {
                    loadHomeData({ showLoading: true })
                    getNotifications()
                  }}
                >
                  {t('Повторить', 'Try again')}
                </button>
              </p>
            )}
            {isLoading ? (
              <p className='plant-empty' role='status'>
                {t('Загружаем расписание…', 'Loading the schedule…')}
              </p>
            ) : needWateringUnavailable ? null : collectionEmpty ? (
              <FirstPlantQuickAdd
                plants={POPULAR_PLANTS}
                creatingSlug={creatingPlantSlug}
                error={onboardingError}
                onCreate={createFirstPlant}
              />
            ) : (
              <div key={wateringTab} className='wateringPanelContent'>
                {wateringTab === 'today' ? (
                  <>
                    {renderFirstWateringCard()}
                    {todayPlants.length > 0 && (
                      <DaySummary
                        title={t('Сегодня нужно полить', 'Needs water today')}
                        summaryText={daySummaryText}
                        hint={todayPlants.length > 1
                          ? t(
                              'Одна кнопка отмечает полив всех растений из списка',
                              'One button marks every plant in the list as watered'
                            )
                          : ''}
                        busy={batchWatering}
                        disabled={Boolean(wateringId)}
                        onWaterAll={waterAllToday}
                      />
                    )}
                    {todayPlants.length > 0 ? (
                      todayPlants.map(item => renderWateringCard(item))
                    ) : onboarding && !onboarding.firstWateringDone ? null : (
                      <p className='plant-empty'>{t('На сегодня всё полито 💚', 'Everything is watered for today 💚')}</p>
                    )}
                  </>
                ) : wateringTab === 'care' ? (
                  careTodayCount > 0 ? (
                    <ul className='careTodayList' aria-label={t('Уход на сегодня', 'Care for today')}>
                      {careToday.map((item, index) => {
                        const careKey = `${item.plant_id}:${item.action_code}:${item.date}`
                        return (
                          <CareTaskCard
                            key={`${careKey}:${index}`}
                            item={item}
                            busy={careMarkingKey === careKey}
                            onMark={markCareTask}
                            onOpenSheet={openPlantSheetFromCareItem}
                          />
                        )
                      })}
                    </ul>
                  ) : (
                    <p className='plant-empty'>
                      {t('На сегодня задач по уходу нет 💚', 'No care tasks for today 💚')}
                    </p>
                  )
                ) : missedCount > 0 ? (
                  <div
                    className='wateringMissedList'
                    role='group'
                    aria-label={t('Пропущенные поливы', 'Missed waterings')}
                  >
                    {missedPlants.map(({ plant: item, daysLate, dueDay }) => {
                      const dueLabel = dueDay
                        ? t(
                            `${dayOfMonth(dueDay)} ${monthGenitive(dueDay)}`,
                            `${EN_MONTHS[toDate(dueDay).getMonth()]} ${dayOfMonth(dueDay)}`
                          )
                        : ''
                      const photoUrl =
                        plantMainPhoto(allPlantsMap.get(item.id)) ??
                        plantMainPhoto(item)
                      return (
                        <MissedWateringCard
                          key={item.id}
                          plant={item}
                          dueLabel={dueLabel}
                          scheduledFor={dueDay}
                          daysLate={daysLate}
                          photoUrl={photoUrl}
                          busy={missedWateringId === item.id}
                          skipping={skippingMissedId === item.id}
                          onWaterLater={waterMissedCard}
                          onSkip={() =>
                            skipMissedPlant(item.id, item.watering_interval_days)
                          }
                        />
                      )
                    })}
                  </div>
                ) : (
                  <p className='plant-empty'>{t('Просроченных поливов нет 💚', 'No overdue waterings 💚')}</p>
                )}
              </div>
            )}
          </div>
        </section>
        <CareStreakCard refreshSignal={careRefreshKey} />
        <section className='offScheduleWatering'>
          <div className='descriptioOfoffScheduleWatering'>
            <ThemedIcon src={IconTile} alt='' />
            <div>
              <p>{t('Полив вне графика', 'Off-schedule watering')}</p>
              <p>{t('Отметьте растение, которое полили раньше срока', 'Mark a plant you watered earlier than scheduled')}</p>
            </div>
            <ThemedIcon src={chevronleft} alt='' />
          </div>
          <div>
            {visibleOffSchedulePlants.length > 0 && (
              <div className='offScheduleList' id='offScheduleList'>
                {visibleOffSchedulePlants.map(plant => {
                  const isPouring = pouringOffSchedule?.id === plant.id
                  const isConfirming = offScheduleTarget?.id === plant.id
                  const view = isPouring ? pouringOffSchedule : plant

                  return (
                    <div
                      key={plant.id}
                      className={`godOfplantSoffSchedule ${
                        isPouring ? 'is-pouring' : ''
                      }`}
                    >
                      {isPouring && (
                        <div
                          className='offSchedulePourLayer'
                          aria-hidden='true'
                        >
                          <span className='offScheduleDrop offScheduleDrop--1' />
                          <span className='offScheduleDrop offScheduleDrop--2' />
                          <span className='offScheduleDrop offScheduleDrop--3' />
                          <span className='offScheduleDrop offScheduleDrop--4' />
                          <span className='offScheduleDrop offScheduleDrop--5' />
                        </div>
                      )}
                      <Link
                        to='/my-plants'
                        className='menuOfSoffSchedule plantOpenLink'
                        aria-label={t(`Открыть «${view.name}» в списке растений`, `Open “${view.name}” in the plant list`)}
                      >
                        <div className='childOfmenuOfSoffSchedule'>
                          {view.photo_url ? (
                            <PlantPhoto src={view.photo_url} alt={view.name} />
                          ) : (
                            <div className='no-photo' />
                          )}
                          <div className='veryChildOfchildOfmenuOfSoffSchedule'>
                            <span className='plantSoffSchedule'>
                              {view.name}
                            </span>
                            <div>
                              <div>
                                <p>{t('План:', 'Scheduled:')}</p>
                                <p>
                                  {t(
                                    `${dayOfMonth(view.nextDate)} ${monthGenitive(view.nextDate)}`,
                                    `${EN_MONTHS[toDate(view.nextDate).getMonth()]} ${dayOfMonth(view.nextDate)}`
                                  )}
                                </p>
                              </div>
                              <span className='spanOfBlockchildOfmenuOfSoffSchedule'></span>
                              <div>
                                <p>{wateringIntervalLabel(view.watering_interval_days)}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      </Link>
                      <button
                        type='button'
                        className={`offScheduleWaterButton ${
                          isPouring ? 'is-pouring' : ''
                        }`}
                        onClick={() => openOffScheduleConfirm(plant)}
                        disabled={
                          Boolean(pouringOffSchedule) || Boolean(wateringId)
                        }
                        aria-busy={isPouring}
                        aria-label={
                          isPouring
                            ? t(`Поливаем «${view.name}»`, `Watering “${view.name}”`)
                            : t(`Полить «${view.name}» вне графика`, `Water “${view.name}” off schedule`)
                        }
                      >
                        {isPouring ? t('Поливаем…', 'Watering…') : t('Полить', 'Water')}
                      </button>
                      {isPouring && (
                        <p className='offSchedulePourStatus' role='status'>
                          {t(`Поливаем «${view.name}», обновляем график`, `Watering “${view.name}”, updating the schedule`)}
                        </p>
                      )}
                      <div
                        className={`checkPlantSoffScheduleoverlay ${
                          isConfirming ? 'active' : ''
                        }`}
                        onClick={closeOffScheduleConfirm}
                      >
                        <div
                          className={`checkPlantSoffSchedule ${
                            isConfirming ? 'active' : ''
                          }`}
                          role='dialog'
                          aria-modal='true'
                          aria-labelledby={`offScheduleConfirmTitle-${plant.id}`}
                          aria-describedby={`offScheduleConfirmPlant-${plant.id}`}
                          onClick={event => event.stopPropagation()}
                        >
                          <p id={`offScheduleConfirmTitle-${plant.id}`}>
                            {t('Вы точно хотите полить:', 'Are you sure you want to water:')}
                          </p>
                          <p id={`offScheduleConfirmPlant-${plant.id}`}>
                            {plant.name}
                          </p>
                          <div>
                            <button
                              type='button'
                              className='checkPlantSoffScheduleYes'
                              onClick={confirmOffScheduleWater}
                            >
                              {t('Да', 'Yes')}
                            </button>
                            <button
                              type='button'
                              className='checkPlantSoffScheduleNo'
                              onClick={closeOffScheduleConfirm}
                            >
                              {t('Нет', 'No')}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
            {hiddenOffScheduleCount > 0 && (
              <button
                type='button'
                className='offScheduleToggle'
                onClick={() => setOffScheduleExpanded(value => !value)}
                aria-expanded={offScheduleExpanded}
                aria-controls='offScheduleList'
              >
                {offScheduleExpanded
                  ? t('Свернуть', 'Show less')
                  : t(
                      `Показать ещё ${hiddenOffScheduleCount} ${plantWordForm(hiddenOffScheduleCount)}`,
                      `Show ${hiddenOffScheduleCount} more ${pluralEn(hiddenOffScheduleCount, 'plant', 'plants')}`
                    )}
              </button>
            )}
          </div>
        </section>
        <button
          type='button'
          className='desktopDashboardAssistant'
          onClick={() => onTabChange?.('chat')}
        >
          <ThemedIcon src={IconTile} alt='' />
          <span>
            <strong>{t('Спросить ИИ-помощника', 'Ask the AI assistant')}</strong>
            <small>{t('Подскажет, когда и как поливать ваши растения', 'It’ll tell you when and how to water your plants')}</small>
          </span>
          <ThemedIcon
            className='desktopAssistantChevron'
            src={chevronleft}
            alt=''
          />
        </button>
      </div>
      <PlantDaySheet
        open={Boolean(plantSheet)}
        plant={plantSheetPlant}
        iso={todayIso}
        photoUrl={plantSheetPhoto}
        tasks={plantSheetTasks}
        waterBusy={plantSheetWaterBusy}
        busyKey={plantSheetCareBusyKey}
        notice={sheetNotice}
        onClose={closePlantSheet}
        onWater={handleSheetWater}
        onWaterLater={handleSheetWaterLater}
        onMarkCare={handleSheetMarkCare}
        onOpenCareSheet={openCareSheet}
      />
      <CareActionSheet
        open={Boolean(careSheet)}
        plantId={careSheet?.plantId ?? null}
        plants={allPlants}
        initialAction={careSheet?.initialAction ?? 'fertilize'}
        onClose={closeCareSheet}
        onSaved={saved => {
          const savedCount = Array.isArray(saved) ? saved.length : 1
          showWateringNotice(
            savedCount > 1
              ? t(
                  `Уход записан: ${savedCount} растений`,
                  `Care logged for ${savedCount} ${pluralEn(savedCount, 'plant', 'plants')}`
                )
              : t('Уход записан в историю растения', 'Care logged in the plant’s history')
          )
          void loadHomeData()
        }}
      />
      <VisionNextPlant
        active={!!selectedDay}
        day={selectedDay}
        nextWatering={nextWatering}
        onGoToDate={handleGoToDate}
        onWater={waterMissedPlant}
        onDeleteWatering={deleteWatering}
        onDeleteCareAction={deleteCareAction}
        wateringPlantId={missedWateringId}
        deletingWateringId={deletingWateringId}
        onClose={() => setSelectedDate(null)}
      />
    </div>
  )
}

export default HomePage
