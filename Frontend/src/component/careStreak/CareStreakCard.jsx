import { useEffect, useRef, useState } from 'react'
import { API_URL, getCareStreak, isApiUnavailable } from '../../utils/api.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { subscribeToNotificationsRefresh } from '../../utils/notificationSync.js'
import { toDate } from '../../utils/date.js'
import {
  describeStreakBreak,
  normalizeBreakReason,
  normalizeStreakFreeze
} from '../../utils/careStreakExtra.js'
import {
  buildWeekDays,
  describeWeekProgress,
  formatRecapDate,
  hasCareStreakData,
  normalizeWeek,
  streakCountLabel,
  weekProgressPercent
} from '../../utils/careStreak.js'
import { t } from '../../i18n/ui.js'
import './careStreak.css'
import './dark-theme.css'

const MIN_LOAD_INTERVAL_MS = 1_200
const REFRESH_EVENT_THROTTLE_MS = 5_000

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]
const EN_WEEKDAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'
]
const EN_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const EN_DAY_STATUS_LABELS = {
  'on-time': 'watered on time',
  late: 'watered late',
  skipped: 'watering missed',
  planned: 'watering scheduled',
  none: 'no watering data'
}
const EN_CARE_GROUP_LABELS = {
  feed: 'feeding',
  spray: 'spraying',
  other: 'other care'
}

function pluralEn (count, one, many) {
  return Math.abs(Number(count)) === 1 ? one : many
}

function capitalize (value) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function streakCountEn (count) {
  const value = Math.max(0, Math.floor(Number(count) || 0))
  return `${value} ${pluralEn(value, 'watering', 'waterings')}`
}

function weekProgressTextEn (week) {
  const data = normalizeWeek(week)
  const done = data.wateredOnTime + data.wateredLate
  const parts = []

  if (data.scheduled > 0) {
    const total = Math.max(data.scheduled, done)
    parts.push(`${done} of ${total} ${pluralEn(total, 'watering', 'waterings')}`)
  } else if (done > 0) {
    parts.push(streakCountEn(done))
  }

  if (data.photos > 0) {
    parts.push(`${data.photos} ${pluralEn(data.photos, 'photo', 'photos')}`)
  }
  if (data.careActions > 0) {
    parts.push(`${data.careActions} ${pluralEn(data.careActions, 'care action', 'care actions')}`)
  }
  if (data.skipped > 0) {
    parts.push(`${data.skipped} ${pluralEn(data.skipped, 'skipped watering', 'skipped waterings')}`)
  }

  return parts.join(', ')
}

function localizeWeekDays (days) {
  return days.map(day => {
    const date = toDate(day.iso)
    const statusLabel = EN_DAY_STATUS_LABELS[day.status] ?? day.status
    const careEn = day.care.map(item => ({
      label: EN_CARE_GROUP_LABELS[item.group] ?? item.label,
      title: EN_CARE_GROUP_LABELS[item.group] ?? item.title
    }))
    const careText = careEn.map(item => item.label).join(', ')
    const titleEn = `${capitalize(EN_WEEKDAYS[date.getDay()])}, ${date.getDate()} ${EN_MONTHS[date.getMonth()]} — ${statusLabel}${careText ? `, ${careText}` : ''}`

    return {
      ...day,
      label: t(day.label, EN_WEEKDAYS_SHORT[date.getDay()]),
      title: t(day.title, titleEn),
      care: day.care.map((item, index) => ({
        ...item,
        label: t(item.label, careEn[index].label),
        title: t(item.title, careEn[index].title)
      }))
    }
  })
}

function formatRecapDateEn (value) {
  const raw = typeof value === 'string' ? value : ''
  if (!raw) return ''
  const date = new Date(raw)
  if (!Number.isFinite(date.getTime())) return ''
  const label = `${EN_MONTHS[date.getMonth()]} ${date.getDate()}`
  return date.getFullYear() === new Date().getFullYear()
    ? label
    : `${label}, ${date.getFullYear()}`
}

function formatDayEn (value) {
  const date = toDate(value)
  return `${EN_MONTHS[date.getMonth()]} ${date.getDate()}`
}

function breakTextEn (breakInfo) {
  if (!breakInfo) return ''
  if (breakInfo.kind === 'frozen') {
    return `Streak saved by a freeze on ${formatDayEn(breakInfo.iso)} — the first missed watering each week is forgiven automatically.`
  }
  if (breakInfo.kind === 'broken') {
    return `Your streak broke on ${formatDayEn(breakInfo.iso)}: the watering wasn’t marked. The first missed watering each week is forgiven automatically — keep watering on time.`
  }
  return breakInfo.text ?? ''
}

function CareStreakCard ({ refreshSignal = 0 }) {
  const [streak, setStreak] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  const [reloadId, setReloadId] = useState(0)
  const [extras, setExtras] = useState(null)
  const lastLoadAtRef = useRef(0)
  const lastRefreshEventAtRef = useRef(0)

  useEffect(() => {
    if (Date.now() - lastLoadAtRef.current < MIN_LOAD_INTERVAL_MS) {
      return undefined
    }
    lastLoadAtRef.current = Date.now()

    let active = true

    getCareStreak()
      .then(data => {
        if (!active) return
        setStreak(data)
        setError('')
        setUnavailable(false)
      })
      .catch(loadError => {
        if (!active) return
        console.warn('Не удалось загрузить серию ухода:', loadError)
        if (isApiUnavailable(loadError)) {
          setUnavailable(true)
          return
        }
        setError(
          loadError?.message || t(
            'Не удалось загрузить серию ухода. Попробуйте ещё раз.',
            'Couldn’t load your care streak. Try again.'
          )
        )
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [refreshSignal, reloadId])

  useEffect(() => {
    if (!streak) return undefined
    let active = true

    const loadExtras = async () => {
      try {
        const response = await fetchWithTimeout(
          `${API_URL}/users/me/care-streak`,
          { method: 'GET', credentials: 'include' }
        )
        if (!response.ok) return
        const data = await response.json().catch(() => ({}))
        if (!active || !data || typeof data !== 'object') return
        setExtras({
          freeze: normalizeStreakFreeze(data),
          breakReason: normalizeBreakReason(data)
        })
      } catch (error) {
        console.warn('Не удалось загрузить детали серии ухода:', error)
      }
    }

    void loadExtras()
    return () => {
      active = false
    }
  }, [streak, reloadId])

  useEffect(
    () =>
      subscribeToNotificationsRefresh(() => {
        const timestamp = Date.now()
        if (timestamp - lastRefreshEventAtRef.current < REFRESH_EVENT_THROTTLE_MS) {
          return
        }
        lastRefreshEventAtRef.current = timestamp
        setReloadId(value => value + 1)
      }),
    []
  )

  const handleRetry = () => {
    lastLoadAtRef.current = 0
    setLoading(true)
    setError('')
    setUnavailable(false)
    setReloadId(value => value + 1)
  }

  if (!streak && unavailable) return null

  if (!streak && error) {
    return (
      <section
        className='careStreakCard'
        aria-labelledby='careStreakTitle'
      >
        <h2 id='careStreakTitle'>{t('Серия ухода', 'Care streak')}</h2>
        <p className='careStreakError' role='alert'>
          {error}
        </p>
        <button
          type='button'
          className='careStreakRetry'
          onClick={handleRetry}
          disabled={loading}
        >
          {t('Повторить', 'Try again')}
        </button>
      </section>
    )
  }

  if (!streak) {
    return (
      <section
        className='careStreakCard'
        aria-labelledby='careStreakTitle'
        aria-busy='true'
      >
        <h2 id='careStreakTitle'>{t('Серия ухода', 'Care streak')}</h2>
        <p className='careStreakStatus' role='status'>
          {t('Считаем серию ухода…', 'Calculating your care streak…')}
        </p>
      </section>
    )
  }

  const hasData = hasCareStreakData(streak)
  const weekText = describeWeekProgress(streak.week)
  const weekDays = localizeWeekDays(buildWeekDays(streak.week.days))
  const weekPercent = weekProgressPercent(streak.week)
  const recap = streak.latestRecap
  const recapDate = recap ? formatRecapDate(recap.createdAt) : ''
  const freeze = normalizeStreakFreeze(extras)
  const breakInfo = describeStreakBreak({
    week: streak.week,
    current: streak.current,
    best: streak.best,
    freeze,
    breakReason: extras?.breakReason
  })

  return (
    <section className='careStreakCard' aria-labelledby='careStreakTitle'>
      <header className='careStreakHeader'>
        <div>
          <h2 id='careStreakTitle'>{t('Серия ухода', 'Care streak')}</h2>
          <p className='careStreakSubtitle'>
            {t(
              'Поливайте вовремя — серия и рекорд будут расти',
              'Water on time — your streak and record will grow'
            )}
          </p>
        </div>
      </header>

      {!hasData ? (
        <p className='careStreakEmpty'>
          {t(
            'Отметьте первый полив — здесь появится ваша серия. Поливайте вовремя, чтобы она росла, а в конце недели приходили итоги.',
            'Mark your first watering — your streak will appear here. Water on time to keep it growing, and you’ll get a recap at the end of the week.'
          )}
        </p>
      ) : (
        <>
          <div className='careStreakStats'>
            <p className='careStreakCurrent'>
              <span className='careStreakFlame' aria-hidden='true'>
                🔥
              </span>
              {t(
                `Серия: ${streakCountLabel(streak.current)} вовремя`,
                `Streak: ${streakCountEn(streak.current)} on time`
              )}
            </p>
            <p className='careStreakBest'>
              {t(`Рекорд: ${streak.best}`, `Best: ${streak.best}`)}
              <span className='careStreakVisuallyHidden'>
                {' '}
                {t(
                  `${streakCountLabel(streak.best)} вовремя`,
                  `${streakCountEn(streak.best)} on time`
                )}
              </span>
            </p>
          </div>

          {weekText && (
            <p className='careStreakWeekText'>
              {t(weekText, weekProgressTextEn(streak.week))}
            </p>
          )}

          {weekDays.length > 1 && (
            <ul
              className='careStreakDays'
              aria-label={t('Поливы на этой неделе', 'Waterings this week')}
            >
              {weekDays.map(day => (
                <li
                  key={day.iso}
                  className={`careStreakDay is-${day.status}${
                    day.isToday ? ' is-today' : ''
                  }`}
                  aria-label={day.title}
                  title={day.title}
                >
                  <span className='careStreakDayDot' aria-hidden='true' />
                  {day.care?.length > 0 && (
                    <span className='careStreakDayCare' aria-hidden='true'>
                      {day.care.map(item => (
                        <span
                          key={item.group}
                          className={`careStreakCareDot careStreakCareDot--${item.group}`}
                          title={item.title}
                        />
                      ))}
                    </span>
                  )}
                  <span className='careStreakDayLabel' aria-hidden='true'>
                    {day.label}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {weekPercent > 0 && (
            <div
              className='careStreakProgress'
              role='img'
              aria-label={t(
                `Выполнено ${weekPercent}% поливов недели`,
                `Completed ${weekPercent}% of this week’s waterings`
              )}
            >
              <span
                className='careStreakProgressFill'
                style={{ width: `${weekPercent}%` }}
              />
            </div>
          )}

          {breakInfo && (
            <p className='careStreakBreak' role='status'>
              {t(breakInfo.text, breakTextEn(breakInfo))}
            </p>
          )}

          {freeze && freeze.available && (
            <div className='careStreakFreeze' role='note' aria-label={t('Заморозка серии', 'Streak freeze')}>
              <div className='careStreakFreezeText'>
                <p className='careStreakFreezeTitle'>{t('Заморозка серии', 'Streak freeze')}</p>
                <p>
                  {freeze.used
                    ? t(
                        'На этой неделе первый пропуск уже прощён автоматически — берегите следующий: он прервёт серию.',
                        'The first missed watering this week has already been forgiven automatically — protect the next one: it will break your streak.'
                      )
                    : t(
                        'Первый пропуск в неделю прощается автоматически — отдельная кнопка не нужна.',
                        'The first missed watering each week is forgiven automatically — no separate button needed.'
                      )}
                </p>
              </div>
            </div>
          )}

          {recap && (
            <article
              className='careStreakRecap'
              aria-labelledby='careStreakRecapTitle'
            >
              <header className='careStreakRecapHeader'>
                <h3 id='careStreakRecapTitle'>{recap.title}</h3>
                {recapDate && (
                  <time
                    className='careStreakRecapDate'
                    dateTime={recap.createdAt || undefined}
                  >
                    {t(recapDate, formatRecapDateEn(recap.createdAt))}
                  </time>
                )}
              </header>
              {recap.body && (
                <p className='careStreakRecapBody'>{recap.body}</p>
              )}
            </article>
          )}
        </>
      )}
    </section>
  )
}

export default CareStreakCard
