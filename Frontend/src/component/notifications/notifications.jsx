import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BackBtn from '../../assets/BackBtn.svg'
import notificationWater from '../../assets/notification-water.svg'
import notificationCare from '../../assets/notification-care.svg'
import notificationAdvice from '../../assets/notification-advice.svg'
import notificationSystem from '../../assets/notification-system.svg'
import notificationAlert from '../../assets/notification-alert.svg'
import notificationCheck from '../../assets/notification-check.svg'
import notificationRecap from '../../assets/notification-recap.svg'
import { API_URL, getMessengerChannels } from '../../utils/api.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { CARE_ACTION_CODES } from '../../utils/careEvents.js'
import { subscribeToNotificationChanges } from '../../utils/notificationSync.js'
import { publishUnreadCount } from '../../utils/appBadge.js'
import { diffInDays } from '../../utils/date.js'
import { markWateredWithQueue, classifyWateringResponse } from '../../utils/offlineQueue.js'
import { trackEvent } from '../../utils/productEvents.js'
import {
  DELIVERY_MODE_DIGEST,
  localOnlyNotice,
  loadNotificationPreferences,
  readLocalNotificationPreferences,
  saveNotificationPreferences,
  validateQuietHours
} from '../../utils/notificationsExtraApi.js'
import {
  buildDigestSummary,
  buildPlantSections,
  describeQuietWindow,
  notificationPlantId
} from '../../utils/notificationDigest.js'
import CareActionSheet from '../careActions/CareActionSheet.jsx'
import NotificationSettingsBar from './NotificationSettingsBar.jsx'
import NotificationChannelsDialog from './NotificationChannelsDialog.jsx'
import NotificationQuietHoursDialog from './NotificationQuietHoursDialog.jsx'
import { TABS } from '../tools/tabs.js'
import { t } from '../../i18n/ui.js'
import {
  isPushSupported,
  isIOS,
  isStandalone,
  requestPermission,
  setPushDisabledOnThisDevice,
  subscribeToPush
} from '../../utils/pushNotifications.js'
import './notifications.css'
import './dark-theme.css'
import './notificationSettings.css'
import './notificationSettings.dark-theme.css'

const PAGE_SIZE = 20

const FILTER_TABS = [
  { id: 'all', label: 'Все', labelEn: 'All' },
  { id: 'watering', label: 'Поливы', labelEn: 'Watering' },
  { id: 'care', label: 'Уход', labelEn: 'Care' }
]

const FILTER_TAB_ID = filterId => `notificationsFilter-${filterId}`
const FILTER_PANEL_ID = 'notificationsPanel'

const CATEGORIES = {
  watering: { icon: notificationWater, label: 'Полить', labelEn: 'Water' },
  care: { icon: notificationCare, label: 'Уход', labelEn: 'Care' },
  advice: { icon: notificationAdvice, label: 'Совет', labelEn: 'Tip' },
  system: { icon: notificationSystem, label: 'Система', labelEn: 'System' },
  alert: { icon: notificationAlert, label: 'Пропуск', labelEn: 'Missed' }
}

const EMPTY_TEXTS = {
  all: 'Пока нет уведомлений. Здесь появятся напоминания о поливе, утренние сводки и итоги недели.',
  watering: 'Пока нет уведомлений о поливе.',
  care: 'Пока нет уведомлений об уходе.'
}

const EMPTY_TEXTS_EN = {
  all: 'No notifications yet. Watering reminders, morning digests and weekly recaps will appear here.',
  watering: 'No watering notifications yet.',
  care: 'No care notifications yet.'
}

const WEEKLY_RECAP_META = {
  icon: notificationRecap,
  label: 'Итоги недели',
  labelEn: 'Weekly recap'
}

function isWeeklyRecapNotification (item) {
  return item?.type === 'weekly_recap'
}

function visualFor (item) {
  if (isWeeklyRecapNotification(item)) {
    return { ...CATEGORIES.watering, ...WEEKLY_RECAP_META }
  }
  if (item?.type === 'garden_view') {
    return { ...CATEGORIES.system, label: 'Сад', labelEn: 'Garden' }
  }
  return CATEGORIES[categoryFor(item)]
}

function canUsePush () {
  if (typeof window === 'undefined') return false
  try {
    return isPushSupported()
  } catch {
    return false
  }
}

function isMobileDevice () {
  if (typeof navigator === 'undefined') return false
  return isIOS() || /Android/i.test(navigator.userAgent)
}

function categoryFor (item) {
  const title = String(item?.title || '')
  if (item?.type === 'watering_due') return title.includes('пропущ') ? 'alert' : 'watering'
  if (item?.type === 'watering_day_before') return 'watering'
  if (item?.type === 'morning_summary') return 'watering'
  if (item?.type === 'weekly_recap') return 'watering'
  if (item?.type === 'care_reminder') return 'care'
  if (item?.type === 'care_tip') return 'advice'
  return 'system'
}

function feedCategoryFor (item) {
  if (item?.type === 'watering_due' || item?.type === 'watering_day_before' ||
    item?.type === 'morning_summary' || item?.type === 'weekly_recap') {
    return 'watering'
  }
  if (item?.type === 'care_reminder' || item?.type === 'care_tip') return 'care'
  return null
}

function actionLabelFor (item, category) {
  if (item?.type === 'weekly_recap') return t('Итоги недели', 'Weekly recap')
  if (item?.type === 'morning_summary') return t('Сводка', 'Digest')
  if (item?.type === 'garden_view') return t('Сад', 'Garden')
  return t(CATEGORIES[category].label, CATEGORIES[category].labelEn)
}

function countFromStats (stats, keys) {
  if (!stats || typeof stats !== 'object') return null
  for (const key of keys) {
    const value = Number(stats[key])
    if (Number.isFinite(value) && value >= 0) return Math.floor(value)
  }
  return null
}

function recapStatRows (item) {
  const stats = item?.payload?.stats
  const streak = item?.payload?.streak
  const rows = []

  const watered = countFromStats(stats, ['wateredOnTime', 'watered_on_time', 'onTime'])
  if (watered !== null) rows.push({ key: 'watered', label: t('Поливов вовремя', 'Watered on time'), value: watered })

  const late = countFromStats(stats, ['wateredLate', 'watered_late', 'late'])
  if (late !== null) rows.push({ key: 'late', label: t('С опозданием', 'Late'), value: late })

  const photos = countFromStats(stats, ['photos', 'photoCount', 'photo_count'])
  if (photos !== null) rows.push({ key: 'photos', label: t('Фото', 'Photos'), value: photos })

  const careActions = countFromStats(stats, ['careActions', 'care_actions', 'careCount'])
  if (careActions !== null) {
    rows.push({ key: 'care', label: t('Действий ухода', 'Care actions'), value: careActions })
  }

  const skipped = countFromStats(stats, ['skipped', 'skippedCount'])
  if (skipped !== null) rows.push({ key: 'skipped', label: t('Пропущено', 'Skipped'), value: skipped })

  const bestStreak = countFromStats(streak, ['best', 'bestStreak'])
  if (bestStreak !== null) {
    rows.push({ key: 'best', label: t('Рекорд серии', 'Best streak'), value: bestStreak })
  }

  return rows
}

function newWord (count) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'новое'
  return 'новых'
}

function notificationWord (count) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'напоминание'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'напоминания'
  return 'напоминаний'
}

function notificationCountLabel (count) {
  return t(
    `${count} ${notificationWord(count)}`,
    `${count} ${count === 1 ? 'reminder' : 'reminders'}`
  )
}

function digestTitleFor (section) {
  const labels = []
  if (section.wateringCount > 0) labels.push(t('Полив', 'Watering'))
  if (section.careCount > 0) labels.push(t('уход', 'care'))
  const combined = labels.join(t(' и ', ' and '))
  const label = combined
    ? `${combined.charAt(0).toUpperCase()}${combined.slice(1)}`
    : t('Напоминания', 'Notifications')
  return `${label}: ${notificationCountLabel(section.items.length)}`
}

function formatClock (value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat(t('ru-RU', 'en-GB'), {
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

function formatCardTime (value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const days = diffInDays(date, new Date())
  const clock = formatClock(date)

  if (days === 0) return clock
  if (days === -1) return t(`Вчера, ${clock}`, `Yesterday, ${clock}`)
  if (days > -7 && days < 0) {
    const weekday = new Intl.DateTimeFormat(t('ru-RU', 'en-GB'), { weekday: 'short' }).format(date)
    return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${clock}`
  }
  const day = new Intl.DateTimeFormat(t('ru-RU', 'en-GB'), {
    day: 'numeric',
    month: 'short'
  }).format(date).replace('.', '')
  return `${day}, ${clock}`
}

function isCareNotification (item) {
  return item?.type === 'care_reminder' || item?.type === 'care_tip'
}

function isWateringNotification (item) {
  return item?.type === 'watering_due' ||
    item?.type === 'watering_day_before' ||
    item?.type === 'morning_summary'
}

function careInitialActionFor (item) {
  const code = item?.payload?.action_code
  if (typeof code === 'string' && CARE_ACTION_CODES.includes(code)) return code
  return item?.type === 'care_tip' ? 'spray' : 'fertilize'
}

function Notifications () {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [unreadByCategory, setUnreadByCategory] = useState({ all: 0, watering: 0, care: 0 })
  const [nextOffset, setNextOffset] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isMarkingAll, setIsMarkingAll] = useState(false)
  const [filter, setFilter] = useState('all')
  const [error, setError] = useState('')
  const [permission, setPermission] = useState(() => {
    if (!canUsePush()) return 'unsupported'
    return typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  })
  const [pushBusy, setPushBusy] = useState(false)
  const [pushError, setPushError] = useState('')
  const [pushSuccess, setPushSuccess] = useState('')
  const [selectedNotification, setSelectedNotification] = useState(null)
  const [careSheet, setCareSheet] = useState(null)
  const [preferences, setPreferences] = useState(() => readLocalNotificationPreferences())
  const [prefsLocalOnly, setPrefsLocalOnly] = useState(false)
  const [prefsStatus, setPrefsStatus] = useState(null)
  const [prefsSaving, setPrefsSaving] = useState('')
  const [channelsOpen, setChannelsOpen] = useState(false)
  const [quietOpen, setQuietOpen] = useState(false)
  const [channelsSummary, setChannelsSummary] = useState('')
  const [plantNames, setPlantNames] = useState({})
  const [quickBusyKey, setQuickBusyKey] = useState('')
  const [quickStatuses, setQuickStatuses] = useState({})
  const [expandedDigestKey, setExpandedDigestKey] = useState('')
  const filterRefs = useRef(new Map())
  const detailRef = useRef(null)
  const lastSyncRef = useRef(0)
  const feedRequestIdRef = useRef(0)
  const activeFilterRef = useRef('all')

  const deliveryMode = preferences.deliveryMode
  const quietHours = preferences.quietHours
  const quietSummary = describeQuietWindow(quietHours)

  const setFilterRef = tabId => node => {
    if (node) {
      filterRefs.current.set(tabId, node)
    } else {
      filterRefs.current.delete(tabId)
    }
  }

  const handleFilterKeyDown = (event, index) => {
    let nextIndex = null

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = index + 1
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = index - 1
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = FILTER_TABS.length - 1
    }

    if (nextIndex === null) return

    event.preventDefault()
    const nextTab =
      FILTER_TABS[(nextIndex + FILTER_TABS.length) % FILTER_TABS.length]
    filterRefs.current.get(nextTab.id)?.focus()
    setFilter(nextTab.id)
  }

  useEffect(() => {
    let cancelled = false

    loadNotificationPreferences()
      .then(result => {
        if (cancelled) return
        setPreferences(result.preferences)
        setPrefsLocalOnly(Boolean(result.localOnly))
        if (!result.ok) {
          if (result.localOnly) {
            setPrefsStatus(null)
          } else {
            setPrefsStatus({
              tone: 'error',
              text: result.error?.message ||
                t(
                  'Не удалось загрузить настройки уведомлений. Показаны сохранённые на этом устройстве.',
                  'Could not load notification settings. Showing those saved on this device.'
                )
            })
          }
        }
      })
      .catch(loadError => {
        if (!cancelled) console.warn('Не удалось загрузить настройки уведомлений:', loadError)
      })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 12000)

    const loadPlants = async () => {
      try {
        const response = await fetch(`${API_URL}/plants`, {
          credentials: 'include',
          signal: controller.signal
        })
        if (!response.ok) return
        const data = await response.json().catch(() => null)
        if (cancelled || !Array.isArray(data)) return
        const map = {}
        data.forEach(plant => {
          if (plant && plant.id !== undefined && plant.name) map[plant.id] = plant.name
        })
        setPlantNames(map)
      } catch (loadError) {
        if (loadError?.name !== 'AbortError') {
          console.warn('Не удалось загрузить растения для группировки уведомлений:', loadError)
        }
      } finally {
        window.clearTimeout(timer)
      }
    }

    loadPlants()

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  useEffect(() => {
    if (channelsOpen) return undefined
    let cancelled = false

    getMessengerChannels()
      .then(data => {
        if (cancelled) return
        const linked = data.channels.filter(channel => channel.linked)
        setChannelsSummary(linked.map(channel => channel.title).join(', '))
      })
      .catch(() => {
        if (!cancelled) setChannelsSummary('')
      })

    return () => {
      cancelled = true
    }
  }, [channelsOpen])

  const changeDeliveryMode = async nextMode => {
    if (!nextMode || nextMode === deliveryMode || prefsSaving) return
    const previous = preferences
    setPreferences({ ...previous, deliveryMode: nextMode })
    setPrefsSaving('delivery')
    setPrefsStatus(null)

    try {
      const result = await saveNotificationPreferences({ deliveryMode: nextMode }, previous)
      if (result.status === 401) {
        navigate('/login', { replace: true })
        return
      }
      if (result.ok) {
        setPreferences(result.preferences)
        setPrefsLocalOnly(false)
        setPrefsStatus({
          tone: 'success',
          text: nextMode === DELIVERY_MODE_DIGEST
            ? t('Готово: одна сводка вместо сообщений по каждому растению.', 'Done: one digest instead of a message for each plant.')
            : t('Готово: отдельные напоминания по каждому растению.', 'Done: separate reminders for each plant.')
        })
        return
      }
      if (result.localOnly) {
        setPreferences(result.preferences)
        setPrefsLocalOnly(true)
        setPrefsStatus({
          tone: 'warning',
          text: t(
            'Черновик: сервер настройку не подтвердил — на доставку это не влияет.',
            "Draft: the server didn't confirm the setting — this doesn't affect delivery."
          )
        })
        return
      }
      setPreferences(previous)
      setPrefsLocalOnly(false)
      setPrefsStatus({
        tone: 'error',
        text: result.error?.message || t('Не удалось сохранить режим. Попробуйте ещё раз.', 'Could not save the mode. Please try again.')
      })
    } catch (saveError) {
      console.warn('Не удалось сохранить режим уведомлений:', saveError)
      setPreferences(previous)
      setPrefsStatus({ tone: 'error', text: t('Не удалось сохранить режим. Попробуйте ещё раз.', 'Could not save the mode. Please try again.') })
    } finally {
      setPrefsSaving('')
    }
  }

  const saveQuietHours = async next => {
    const validation = validateQuietHours(next)
    if (validation) return { tone: 'error', text: validation }

    const previous = preferences
    setPrefsSaving('quiet')

    try {
      const result = await saveNotificationPreferences({ quietHours: next }, previous)
      if (result.status === 401) {
        navigate('/login', { replace: true })
        return { tone: 'error', text: t('Нужно снова войти в аккаунт.', 'Please sign in to your account again.') }
      }
      setPreferences(result.preferences)
      if (result.ok) {
        setPrefsLocalOnly(false)
        return {
          tone: 'success',
          text: next.enabled
            ? t(`Тихие часы включены: ${next.start}–${next.end}.`, `Quiet hours are on: ${next.start}–${next.end}.`)
            : t('Тихие часы выключены.', 'Quiet hours are off.')
        }
      }
      if (result.localOnly) {
        setPreferences(result.preferences)
        setPrefsLocalOnly(true)
        return { tone: 'warning', text: localOnlyNotice() }
      }
      setPreferences(previous)
      setPrefsLocalOnly(false)
      return {
        tone: 'error',
        text: result.error?.message || t('Не удалось сохранить тихие часы. Попробуйте ещё раз.', 'Could not save quiet hours. Please try again.')
      }
    } catch (saveError) {
      console.warn('Не удалось сохранить тихие часы:', saveError)
      setPreferences(previous)
      return { tone: 'error', text: t('Не удалось сохранить тихие часы. Попробуйте ещё раз.', 'Could not save quiet hours. Please try again.') }
    } finally {
      setPrefsSaving('')
    }
  }

  const applyReadLocally = (item, serverUnread) => {
    const readAt = new Date().toISOString()
    setItems(current => current.map(entry => (
      entry.id === item.id && !entry.read_at ? { ...entry, read_at: readAt } : entry
    )))
    setUnreadCount(current => {
      const next = Number.isInteger(serverUnread) ? serverUnread : Math.max(0, current - 1)
      publishUnreadCount(next)
      return next
    })
    const feedCategory = feedCategoryFor(item)
    if (feedCategory) {
      setUnreadByCategory(current => ({
        ...current,
        all: Math.max(0, current.all - 1),
        [feedCategory]: Math.max(0, current[feedCategory] - 1)
      }))
    }
  }

  const markItemsReadSilently = async itemsToRead => {
    for (const item of itemsToRead) {
      try {
        const response = await fetchWithTimeout(
          `${API_URL}/notifications/${item.id}/read`,
          { method: 'PATCH', credentials: 'include' }
        )
        if (response.status === 401) return
        if (!response.ok) continue
        const data = await response.json().catch(() => ({}))
        applyReadLocally(item, data.unreadCount)
      } catch (readError) {
        console.warn('Не удалось отметить уведомление прочитанным:', readError)
      }
    }
  }

  const markWateredInRow = async section => {
    const plantId = section?.plantId
    const key = section?.key
    if (!plantId || !key || quickBusyKey) return

    setQuickBusyKey(key)
    setQuickStatuses(current => ({ ...current, [key]: null }))

    try {
      const result = await markWateredWithQueue(plantId)
      if (!result.ok) {
        const conflict = classifyWateringResponse(result.status) === 'conflict'
        setQuickStatuses(current => ({
          ...current,
          [key]: {
            tone: conflict ? 'info' : 'error',
            text: conflict
              ? t('Полив за эту дату уже отмечен.', 'Watering for this date is already marked.')
              : (result.data?.message || t('Не удалось отметить полив. Попробуйте ещё раз.', 'Could not mark watering. Please try again.'))
          }
        }))
        return
      }

      trackEvent('watering_marked', { queued: Boolean(result.queued) })
      setQuickStatuses(current => ({
        ...current,
        [key]: {
          tone: 'success',
          text: result.queued
            ? t('Нет связи — сохранил отметку, отправим при восстановлении.', "No connection — mark saved; we'll send it once the connection is back.")
            : t('Полив отмечен.', 'Watering marked.')
        }
      }))

      const unreadItems = (section.items || []).filter(item => !item.read_at)
      if (unreadItems.length) await markItemsReadSilently(unreadItems)
    } catch (waterError) {
      console.warn('Не удалось отметить полив из уведомления:', waterError)
      setQuickStatuses(current => ({
        ...current,
        [key]: { tone: 'error', text: t('Не удалось отметить полив. Попробуйте ещё раз.', 'Could not mark watering. Please try again.') }
      }))
    } finally {
      setQuickBusyKey('')
    }
  }

  const markWateredItem = item => {
    const plantId = notificationPlantId(item)
    if (!plantId) return undefined
    return markWateredInRow({ key: `item-${item.id}`, plantId, items: [item] })
  }

  const loadPage = useCallback(async (offset, category = 'all') => {
    const response = await fetchWithTimeout(
      `${API_URL}/notifications?limit=${PAGE_SIZE}&offset=${offset}&status=all&category=${encodeURIComponent(category)}`,
      { method: 'GET', credentials: 'include' }
    )
    if (response.status === 401) {
      navigate('/login', { replace: true })
      return null
    }
    if (!response.ok) {
      throw new Error(t(
        `Не удалось загрузить уведомления: HTTP ${response.status}`,
        `Could not load notifications: HTTP ${response.status}`
      ))
    }
    const data = await response.json().catch(() => ({}))
    if (!Array.isArray(data.items)) {
      throw new Error(t('Сервер вернул некорректный список уведомлений', 'The server returned an invalid notifications list'))
    }
    const unreadCount = Number.isInteger(data.unreadCount) ? data.unreadCount : 0
    const categoryTotals = data.unreadByCategory && typeof data.unreadByCategory === 'object'
      ? data.unreadByCategory
      : {}
    const toCount = value => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0)

    return {
      items: data.items,
      nextOffset: Number.isInteger(data.nextOffset) ? data.nextOffset : null,
      unreadCount,
      unreadByCategory: {
        all: toCount(categoryTotals.all ?? unreadCount),
        watering: toCount(categoryTotals.watering),
        care: toCount(categoryTotals.care)
      }
    }
  }, [navigate])

  const loadInitial = useCallback(async category => {
    const requestId = feedRequestIdRef.current + 1
    feedRequestIdRef.current = requestId
    setIsLoading(true)
    setError('')
    try {
      const page = await loadPage(0, category)
      if (!page || requestId !== feedRequestIdRef.current) return
      setItems(page.items)
      setNextOffset(page.nextOffset)
      setUnreadCount(page.unreadCount)
      setUnreadByCategory(page.unreadByCategory)
    } catch (loadError) {
      if (requestId !== feedRequestIdRef.current) return
      console.error('Ошибка загрузки уведомлений:', loadError)
      setError(t(
        'Не удалось загрузить уведомления. Проверьте подключение и попробуйте ещё раз.',
        'Could not load notifications. Check your connection and try again.'
      ))
    } finally {
      if (requestId === feedRequestIdRef.current) setIsLoading(false)
    }
  }, [loadPage])

  useEffect(() => {
    activeFilterRef.current = filter
    let cancelled = false
    const run = async () => {
      if (cancelled) return
      await loadInitial(filter)
    }
    run()
    return () => {
      cancelled = true
    }
  }, [filter, loadInitial])

  const refreshFirstPage = useCallback(async () => {
    const category = filter
    try {
      const page = await loadPage(0, category)
      if (!page || category !== activeFilterRef.current) return
      setItems(current => {
        const freshIds = new Set(page.items.map(item => item.id))
        return [...page.items, ...current.filter(item => !freshIds.has(item.id))]
      })
      setUnreadCount(page.unreadCount)
      setUnreadByCategory(page.unreadByCategory)
    } catch (refreshError) {
      console.warn('Не удалось обновить уведомления:', refreshError)
    }
  }, [filter, loadPage])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      const timestamp = Date.now()
      if (timestamp - lastSyncRef.current < 5000) return
      lastSyncRef.current = timestamp
      void refreshFirstPage()
    }

    const stop = subscribeToNotificationChanges(refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stop()
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [refreshFirstPage])

  const pushNotice = useMemo(() => {
    if (!canUsePush()) {
      return {
        tone: 'warning',
        title: t('Уведомления недоступны в этом браузере', 'Notifications are unavailable in this browser'),
        text: t(
          'Push-уведомления здесь не поддерживаются. Напоминания будут видны только на этом экране.',
          "Push notifications aren't supported here. Reminders will only appear on this screen."
        )
      }
    }
    if (isIOS() && !isStandalone()) {
      return {
        tone: 'warning',
        title: t('Установите приложение', 'Install the app'),
        text: t(
          'На iPhone уведомления приходят только в приложении, добавленном на экран «Домой».',
          'On iPhone, notifications only arrive in the app added to your Home Screen.'
        )
      }
    }
    if (permission === 'denied') {
      return {
        tone: 'warning',
        title: t('Уведомления отключены', 'Notifications are off'),
        text: isIOS()
          ? t(
              'Откройте «Настройки» → «Уведомления» → «Лейка» и разрешите уведомления. Затем вернитесь и нажмите «Проверить снова».',
              'Open Settings → Notifications → Watered and allow notifications. Then come back and tap "Check again".'
            )
          : t(
              'Нажмите на значок замка или «Настройки сайта» в адресной строке, разрешите уведомления для этого сайта и нажмите «Проверить снова».',
              'Click the lock icon or "Site settings" in the address bar, allow notifications for this site, and tap "Check again".'
            ),
        action: 'recheck'
      }
    }
    if (permission !== 'granted') {
      return {
        tone: 'info',
        title: t('Включите уведомления', 'Turn on notifications'),
        text: t(
          'Разрешите push-уведомления, чтобы не пропускать полив растений.',
          "Allow push notifications so you don't miss watering your plants."
        ),
        action: true
      }
    }
    if (!isStandalone()) {
      return {
        tone: 'info',
        title: isMobileDevice()
          ? t('Добавьте приложение на главный экран', 'Add the app to your home screen')
          : t('Установите приложение', 'Install the app'),
        text: t(
          'В установленном приложении уведомления приходят стабильнее, даже когда браузер закрыт.',
          'In the installed app, notifications arrive more reliably, even when the browser is closed.'
        )
      }
    }
    return null
  }, [permission])

  const groups = useMemo(() => {
    const today = []
    const earlier = []

    for (const item of items) {
      if (diffInDays(item.created_at, new Date()) === 0) {
        today.push(item)
      } else {
        earlier.push(item)
      }
    }

    const unreadToday = today.filter(item => !item.read_at).length
    const result = []

    if (today.length) {
      result.push({
        id: 'today',
        title: t('Сегодня', 'Today'),
        meta: unreadToday ? t(`${unreadToday} ${newWord(unreadToday)}`, `${unreadToday} new`) : '',
        items: today
      })
    }

    if (earlier.length) {
      const oldest = earlier[earlier.length - 1]
      const age = Math.abs(diffInDays(oldest.created_at, new Date()))
      result.push({
        id: 'earlier',
        title: t('Ранее', 'Earlier'),
        meta: age <= 7 ? t('На этой неделе', 'This week') : t('Ранее', 'Earlier'),
        items: earlier
      })
    }

    return result
  }, [items])

  const loadMore = async () => {
    if (nextOffset === null || isLoadingMore) return
    const category = filter
    setIsLoadingMore(true)
    setError('')
    try {
      const page = await loadPage(nextOffset, category)
      if (!page || category !== activeFilterRef.current) return
      setItems(current => [
        ...current,
        ...page.items.filter(item => !current.some(existing => existing.id === item.id))
      ])
      setNextOffset(page.nextOffset)
      setUnreadCount(page.unreadCount)
      setUnreadByCategory(page.unreadByCategory)
    } catch (loadError) {
      console.error('Ошибка загрузки уведомлений:', loadError)
      setError(t('Не удалось загрузить уведомления. Попробуйте ещё раз.', 'Could not load notifications. Please try again.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const markAllRead = async () => {
    if (isMarkingAll || unreadCount === 0) return
    setIsMarkingAll(true)
    setError('')
    try {
      const response = await fetchWithTimeout(`${API_URL}/notifications/read-all`, {
        method: 'PATCH',
        credentials: 'include'
      })
      if (response.status === 401) {
        navigate('/login', { replace: true })
        return
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      const data = await response.json().catch(() => ({}))
      const readAt = new Date().toISOString()
      setItems(current => current.map(item =>
        item.read_at ? item : { ...item, read_at: readAt }
      ))
      const nextUnread = Number.isInteger(data.unreadCount) ? data.unreadCount : 0
      setUnreadCount(nextUnread)
      setUnreadByCategory({ all: 0, watering: 0, care: 0 })
      publishUnreadCount(nextUnread)
    } catch (markError) {
      console.error('Ошибка отметки уведомлений:', markError)
      setError(t('Не удалось отметить уведомления прочитанными. Попробуйте ещё раз.', 'Could not mark notifications as read. Please try again.'))
    } finally {
      setIsMarkingAll(false)
    }
  }

  const openNotification = async item => {
    if (!item) return

    if (!item.read_at) {
      try {
        const response = await fetchWithTimeout(
          `${API_URL}/notifications/${item.id}/read`,
          { method: 'PATCH', credentials: 'include' }
        )
        if (response.status === 401) {
          navigate('/login', { replace: true })
          return
        }
        if (response.ok) {
          const data = await response.json().catch(() => ({}))
          const readAt = new Date().toISOString()
          setItems(current => current.map(entry =>
            entry.id === item.id ? { ...entry, read_at: readAt } : entry
          ))
          const nextUnread = Number.isInteger(data.unreadCount)
            ? data.unreadCount
            : Math.max(0, unreadCount - 1)
          setUnreadCount(nextUnread)
          const feedCategory = feedCategoryFor(item)
          if (feedCategory) {
            setUnreadByCategory(current => ({
              ...current,
              all: Math.max(0, current.all - 1),
              [feedCategory]: Math.max(0, current[feedCategory] - 1)
            }))
          }
          publishUnreadCount(nextUnread)
        }
      } catch (readError) {
        console.warn('Не удалось отметить уведомление прочитанным:', readError)
      }
    }

    setSelectedNotification(item)
  }

  useEffect(() => {
    if (!selectedNotification) return undefined

    const previouslyFocused = document.activeElement
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setSelectedNotification(null)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const frame = window.requestAnimationFrame(() => {
      detailRef.current?.querySelector('button')?.focus?.()
    })

    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [selectedNotification])

  const closeNotificationDetail = () => setSelectedNotification(null)

  const openCareFromNotification = item => {
    setCareSheet({
      plantId: item?.plant_id ?? null,
      initialAction: careInitialActionFor(item),
      notificationId: item?.id ?? null
    })
    setSelectedNotification(null)
  }

  const goToPlantFromNotification = item => {
    setSelectedNotification(null)
    if (item?.plant_id !== null && item?.plant_id !== undefined) {
      navigate(`/my-plants?plant=${item.plant_id}`)
      return
    }
    navigate('/my-plants')
  }

  const subscribeAfterPermission = async () => {
    if (pushBusy) return
    setPushBusy(true)
    setPushError('')
    setPushSuccess('')
    try {
      await subscribeToPush()
      setPushDisabledOnThisDevice(false)
      setPushSuccess(t('Уведомления включены на этом устройстве.', 'Notifications are on for this device.'))
      setPermission('granted')
    } catch (pushFailure) {
      console.error('Не удалось включить уведомления:', pushFailure)
      setPushError(pushFailure.message || t('Не удалось включить уведомления. Попробуйте ещё раз.', 'Could not enable notifications. Please try again.'))
    } finally {
      setPushBusy(false)
    }
  }

  const enablePush = async () => {
    if (pushBusy) return
    setPushError('')
    setPushSuccess('')
    try {
      const granted = await requestPermission()
      const nextPermission = typeof Notification !== 'undefined'
        ? Notification.permission
        : 'default'
      setPermission(nextPermission)
      if (!granted) {
        setPushError(t(
          'Разрешение не выдано. Включите уведомления в настройках браузера и нажмите «Проверить снова».',
          'Permission not granted. Turn on notifications in your browser settings and tap "Check again".'
        ))
        return
      }
      await subscribeAfterPermission()
    } catch (pushFailure) {
      console.error('Не удалось включить уведомления:', pushFailure)
      setPushError(pushFailure.message || t('Не удалось включить уведомления. Попробуйте ещё раз.', 'Could not enable notifications. Please try again.'))
    }
  }

  const recheckPermission = () => {
    setPushError('')
    setPushSuccess('')
    const current = typeof Notification !== 'undefined'
      ? Notification.permission
      : 'default'
    setPermission(current)
    if (current === 'granted') {
      void subscribeAfterPermission()
      return
    }
    setPushError(t(
      'Разрешение всё ещё не выдано. Измените настройки сайта и нажмите «Проверить снова».',
      'Permission is still not granted. Change the site settings and tap "Check again".'
    ))
  }

  const openBottomTab = tabId => {
    if (tabId === 'add') {
      navigate('/add-plant')
      return
    }
    navigate('/home', { state: { activeTab: tabId } })
  }

  const todayDigestSummary = useMemo(() => {
    if (deliveryMode !== DELIVERY_MODE_DIGEST) return ''
    const today = items.filter(item => diffInDays(item.created_at, new Date()) === 0)
    if (!today.length) return ''
    const sections = buildPlantSections(today, { plantNames, mode: 'digest' }).plants
    return buildDigestSummary(sections).text
  }, [items, plantNames, deliveryMode])

  const renderNotificationRow = item => {
    const category = categoryFor(item)
    const visual = visualFor(item)
    const actionLabel = actionLabelFor(item, category)
    const key = `item-${item.id}`
    const quickStatus = quickStatuses[key]
    const busy = quickBusyKey === key
    const canWater = Boolean(notificationPlantId(item)) &&
      isWateringNotification(item) &&
      !isWeeklyRecapNotification(item)

    return (
      <li
        key={item.id}
        className={`notificationsCard${item.read_at ? '' : ' is-unread'}${canWater ? ' has-actions' : ''}`}
      >
        <button
          type='button'
          className='notificationsCardButton'
          onClick={() => openNotification(item)}
        >
          <span className={`notificationsIcon notificationsIcon--${category}`}>
            <img src={visual.icon} alt='' />
          </span>
          <span className='notificationsCardBody'>
            <span className='notificationsCardTop'>
              <span className='notificationsCardTitle'>{item.title}</span>
              {!item.read_at && (
                <span className='notificationsUnreadLabel'>
                  {t('Новое', 'New')}
                  <span className='notificationsVisuallyHidden'>
                    {' '}{t('(не прочитано)', '(unread)')}
                  </span>
                </span>
              )}
            </span>
            <span className='notificationsCardText'>{item.body}</span>
            <span className='notificationsCardFooter'>
              <span className='notificationsTime'>
                {formatCardTime(item.created_at)}
              </span>
              <span className={`notificationsAction notificationsAction--${category}`}>
                {actionLabel}
              </span>
            </span>
          </span>
        </button>
        {canWater && (
          <div className='notificationsCardActions'>
            <button
              type='button'
              className='notificationsQuickWater'
              onClick={() => markWateredItem(item)}
              disabled={Boolean(quickBusyKey)}
              aria-label={t(`Отметить полив: ${item.title}`, `Mark watered: ${item.title}`)}
            >
              {busy ? t('Отмечаю…', 'Marking…') : t('Полил', 'Watered')}
            </button>
          </div>
        )}
        {quickStatus && (
          <p
            className={`notificationsQuickStatus notificationsQuickStatus--${quickStatus.tone}`}
            role={quickStatus.tone === 'error' ? 'alert' : 'status'}
          >
            {quickStatus.text}
          </p>
        )}
      </li>
    )
  }

  const renderPlantSection = section => {
    const digestRow = deliveryMode === DELIVERY_MODE_DIGEST && section.items.length > 1
    const quickStatus = quickStatuses[section.key]
    const busy = quickBusyKey === section.key
    const expanded = expandedDigestKey === section.key
    const canWater = section.wateringCount > 0 && Boolean(section.plantId)

    return (
      <div className='notificationsPlantGroup' key={section.key}>
        <div className='notificationsPlantHeader'>
          <h3>{section.plantName}</h3>
          <span className='notificationsPlantHeaderCount'>
            {notificationCountLabel(section.items.length)}
          </span>
        </div>

        {digestRow ? (
          <div className={`notificationsDigestCard${section.unreadCount ? ' is-unread' : ''}`}>
            <div className='notificationsDigestTop'>
              <button
                type='button'
                className='notificationsDigestButton'
                onClick={() => setSelectedNotification(section.latestItem)}
              >
                <span className='notificationsDigestTitle'>{digestTitleFor(section)}</span>
                <span className='notificationsDigestMeta'>
                  {formatCardTime(section.latestItem?.created_at)}
                </span>
              </button>
              <button
                type='button'
                className='notificationsDigestExpand'
                aria-expanded={expanded}
                aria-controls={`notificationsDigest-${section.key}`}
                onClick={() => setExpandedDigestKey(current => (
                  current === section.key ? '' : section.key
                ))}
              >
                {expanded ? t('Скрыть', 'Hide') : t('Показать', 'Show')}
              </button>
            </div>

            {canWater && (
              <div className='notificationsCardActions'>
                <button
                  type='button'
                  className='notificationsQuickWater'
                  onClick={() => markWateredInRow(section)}
                  disabled={Boolean(quickBusyKey)}
                  aria-label={t(`Отметить полив: ${section.plantName}`, `Mark watered: ${section.plantName}`)}
                >
                  {busy ? t('Отмечаю…', 'Marking…') : t('Полил', 'Watered')}
                </button>
              </div>
            )}

            {quickStatus && (
              <p
                className={`notificationsQuickStatus notificationsQuickStatus--${quickStatus.tone}`}
                role={quickStatus.tone === 'error' ? 'alert' : 'status'}
              >
                {quickStatus.text}
              </p>
            )}

            {expanded && (
              <ul
                className='notificationsDigestItems'
                id={`notificationsDigest-${section.key}`}
              >
                {section.items.map(item => (
                  <li key={item.id}>
                    <button
                      type='button'
                      className='notificationsDigestItem'
                      onClick={() => openNotification(item)}
                    >
                      <span className='notificationsDigestItemTitle'>{item.title}</span>
                      <span className='notificationsDigestItemMeta'>
                        {formatCardTime(item.created_at)}
                        {item.read_at ? '' : ` · ${t('новое', 'new')}`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <ul className='notificationsList'>
            {section.items.map(item => renderNotificationRow(item))}
          </ul>
        )}
      </div>
    )
  }

  const renderMiscSection = section => (
    <div className='notificationsPlantGroup' key={section.key}>
      <div className='notificationsPlantHeader'>
        <h3>{t('Прочее', 'Other')}</h3>
        <span className='notificationsPlantHeaderCount'>
          {notificationCountLabel(section.items.length)}
        </span>
      </div>
      <ul className='notificationsList'>
        {section.items.map(item => renderNotificationRow(item))}
      </ul>
    </div>
  )

  const detailCategory = selectedNotification ? categoryFor(selectedNotification) : 'system'
  const detailMeta = selectedNotification
    ? visualFor(selectedNotification)
    : CATEGORIES[detailCategory]
  const detailRecapRows =
    selectedNotification && isWeeklyRecapNotification(selectedNotification)
      ? recapStatRows(selectedNotification)
      : []

  return (
    <main className='notificationsPage'>
      <header className='notificationsHeader'>
        <button
          type='button'
          className='notificationsBack'
          onClick={() => navigate('/home')}
          aria-label={t('Вернуться на главную', 'Back to home')}
        >
          <img src={BackBtn} alt='' />
        </button>
        <div className='notificationsHeaderText'>
          <h1>{t('Уведомления', 'Notifications')}</h1>
          <p>{t('Центр уведомлений', 'Notification center')}</p>
        </div>
        <button
          type='button'
          className='notificationsMarkAll'
          onClick={markAllRead}
          disabled={unreadCount === 0 || isMarkingAll || isLoading}
          aria-label={t('Отметить все уведомления прочитанными', 'Mark all notifications as read')}
        >
          <img src={notificationCheck} alt='' />
        </button>
      </header>

      <NotificationSettingsBar
        deliveryMode={deliveryMode}
        onDeliveryModeChange={changeDeliveryMode}
        quietSummary={quietSummary}
        channelsSummary={channelsSummary}
        saving={prefsSaving === 'delivery'}
        localOnly={prefsLocalOnly}
        status={prefsStatus}
        onOpenChannels={() => setChannelsOpen(true)}
        onOpenQuiet={() => setQuietOpen(true)}
      />

      {(pushNotice || pushError || pushSuccess) && (
        <section className={`notificationsPush${pushNotice?.tone === 'warning' ? ' is-warning' : ''}`}>
          <img src={notificationSystem} alt='' />
          <div className='notificationsPushContent'>
            {pushNotice && (
              <>
                <p className='notificationsPushTitle'>{pushNotice.title}</p>
                <p className='notificationsPushText'>{pushNotice.text}</p>
              </>
            )}
            {pushSuccess && <p className='notificationsPushText' role='status'>{pushSuccess}</p>}
            {pushError && <p className='notificationsPushError' role='alert'>{pushError}</p>}
            {pushNotice?.action === true && (
              <button
                type='button'
                className='notificationsPushAction'
                onClick={enablePush}
                disabled={pushBusy}
              >
                {pushBusy ? t('Включаем…', 'Enabling…') : t('Разрешить уведомления', 'Allow notifications')}
              </button>
            )}
            {pushNotice?.action === 'recheck' && (
              <button
                type='button'
                className='notificationsPushAction'
                onClick={recheckPermission}
                disabled={pushBusy}
              >
                {pushBusy ? t('Проверяем…', 'Checking…') : t('Проверить снова', 'Check again')}
              </button>
            )}
            {!pushNotice?.action && pushError && permission === 'granted' && (
              <button
                type='button'
                className='notificationsPushAction'
                onClick={subscribeAfterPermission}
                disabled={pushBusy}
              >
                {pushBusy ? t('Подключаем…', 'Connecting…') : t('Повторить подписку', 'Retry subscription')}
              </button>
            )}
          </div>
        </section>
      )}

      <div className='notificationsFilters' role='tablist' aria-label={t('Фильтр уведомлений', 'Notification filter')}>
        {FILTER_TABS.map((tab, index) => (
          <button
            key={tab.id}
            ref={setFilterRef(tab.id)}
            type='button'
            role='tab'
            id={FILTER_TAB_ID(tab.id)}
            aria-selected={filter === tab.id}
            aria-controls={FILTER_PANEL_ID}
            tabIndex={filter === tab.id ? 0 : -1}
            className={filter === tab.id ? 'is-active' : ''}
            onClick={() => setFilter(tab.id)}
            onKeyDown={event => handleFilterKeyDown(event, index)}
          >
            {t(tab.label, tab.labelEn)}
            {(tab.id === 'all' ? unreadCount : unreadByCategory[tab.id]) > 0 && (
              <span className='notificationsFilterCount'>
                {tab.id === 'all' ? unreadCount : unreadByCategory[tab.id]}
              </span>
            )}
          </button>
        ))}
      </div>

      <div
        className='notificationsPanel'
        id={FILTER_PANEL_ID}
        role='tabpanel'
        aria-labelledby={FILTER_TAB_ID(filter)}
      >
        {error && (
          <div className='notificationsError' role='alert'>
            <p>{error}</p>
            <button type='button' onClick={() => loadInitial(filter)}>{t('Повторить', 'Retry')}</button>
          </div>
        )}

        {todayDigestSummary && !isLoading && (
          <p className='notificationsDigestSummary' role='status'>{todayDigestSummary}</p>
        )}

        {isLoading ? (
          <p className='notificationsStatus' role='status'>{t('Загружаем уведомления…', 'Loading notifications…')}</p>
        ) : groups.length === 0 && !error ? (
          <div className='notificationsEmpty'>
            <p>{t(EMPTY_TEXTS[filter], EMPTY_TEXTS_EN[filter])}</p>
          </div>
        ) : (
          groups.map(group => {
            const layout = buildPlantSections(group.items, {
              plantNames,
              mode: deliveryMode
            })
            return (
              <section key={group.id} className='notificationsGroup'>
                <div className='notificationsGroupHeader'>
                  <h2>{group.title}</h2>
                  {group.meta && <span>{group.meta}</span>}
                </div>
                {layout.plants.map(section => renderPlantSection(section))}
                {layout.misc.map(section => renderMiscSection(section))}
              </section>
            )
          })
        )}

        {nextOffset !== null && !isLoading && (
          <button
            type='button'
            className='notificationsMore'
            onClick={loadMore}
            disabled={isLoadingMore}
          >
            {isLoadingMore ? t('Загружаем…', 'Loading…') : t('Показать более ранние', 'Show earlier')}
          </button>
        )}
      </div>

      {selectedNotification && (
        <div
          className='notificationsDetailOverlay'
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeNotificationDetail()
          }}
        >
          <section
            className='notificationsDetail'
            ref={detailRef}
            role='dialog'
            aria-modal='true'
            aria-labelledby='notificationDetailTitle'
          >
            <header className='notificationsDetailHeader'>
              <span className={`notificationsIcon notificationsIcon--${detailCategory}`}>
                <img src={detailMeta.icon} alt='' />
              </span>
              <div className='notificationsDetailHeading'>
                <span className='notificationsDetailType'>{t(detailMeta.label, detailMeta.labelEn)}</span>
                <h2 id='notificationDetailTitle'>{selectedNotification.title}</h2>
              </div>
              <button
                type='button'
                className='notificationsDetailClose'
                onClick={closeNotificationDetail}
                aria-label={t('Закрыть', 'Close')}
              >
                ×
              </button>
            </header>

            <p className='notificationsDetailBody'>{selectedNotification.body}</p>
            <p className='notificationsDetailTime'>
              {formatCardTime(selectedNotification.created_at)}
            </p>

            {detailRecapRows.length > 0 && (
              <dl className='notificationsRecapStats'>
                {detailRecapRows.map(row => (
                  <div key={row.key} className='notificationsRecapStat'>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className='notificationsDetailActions'>
              {isWateringNotification(selectedNotification) && (
                <button
                  type='button'
                  className='notificationsDetailPrimary'
                  onClick={() => {
                    markWateredItem(selectedNotification)
                    closeNotificationDetail()
                  }}
                >
                  {t('Полил', 'Watered')}
                </button>
              )}

              {isCareNotification(selectedNotification) && (
                <>
                  <button
                    type='button'
                    className='notificationsDetailPrimary'
                    onClick={() => openCareFromNotification(selectedNotification)}
                  >
                    {t('Выполнено', 'Done')}
                  </button>
                  {selectedNotification.plant_id !== null &&
                    selectedNotification.plant_id !== undefined && (
                      <button
                        type='button'
                        className='notificationsDetailSecondary'
                        onClick={() => goToPlantFromNotification(selectedNotification)}
                      >
                        {t('К растению', 'Go to plant')}
                      </button>
                    )}
                </>
              )}

              {isWeeklyRecapNotification(selectedNotification) && (
                <button
                  type='button'
                  className='notificationsDetailPrimary'
                  onClick={() => {
                    closeNotificationDetail()
                    navigate('/home')
                  }}
                >
                  {t('Смотреть на главной', 'View on home')}
                </button>
              )}

              {!isWateringNotification(selectedNotification) &&
                !isCareNotification(selectedNotification) &&
                !isWeeklyRecapNotification(selectedNotification) && (
                  <button
                    type='button'
                    className='notificationsDetailPrimary'
                    onClick={() => {
                      closeNotificationDetail()
                      navigate('/my-plants')
                    }}
                  >
                    {t('К растениям', 'Go to plants')}
                  </button>
                )}

              <button
                type='button'
                className='notificationsDetailSecondary'
                onClick={closeNotificationDetail}
              >
                {t('Закрыть', 'Close')}
              </button>
            </div>
          </section>
        </div>
      )}

      {channelsOpen && (
        <NotificationChannelsDialog onClose={() => setChannelsOpen(false)} />
      )}

      {quietOpen && (
        <NotificationQuietHoursDialog
          quietHours={quietHours}
          timezone={quietHours.timezone}
          saving={prefsSaving === 'quiet'}
          onSave={saveQuietHours}
          onClose={() => setQuietOpen(false)}
        />
      )}

      <CareActionSheet
        open={Boolean(careSheet)}
        plantId={careSheet?.plantId ?? null}
        initialAction={careSheet?.initialAction ?? 'fertilize'}
        notificationId={careSheet?.notificationId ?? null}
        onClose={() => setCareSheet(null)}
        onSaved={() => setCareSheet(null)}
      />

      <nav className='notificationsBottomNav' aria-label={t('Основная навигация', 'Main navigation')}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            type='button'
            className='notificationsBottomTab'
            onClick={() => openBottomTab(tab.id)}
          >
            <img src={tab.icon} alt='' />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </main>
  )
}

export default Notifications
