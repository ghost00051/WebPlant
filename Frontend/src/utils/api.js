import { fetchWithTimeout } from './fetchWithTimeout.js'
import { t } from '../i18n/ui.js'

const DEFAULT_API_URL = 'https://server.checktheplants.ru/api'

const env = import.meta.env ?? {}

const resolvedApiUrl =
  env.VITE_API_URL ||
  (env.DEV ? '/api' : DEFAULT_API_URL)

export const API_URL = resolvedApiUrl.replace(/\/+$/, '')

const DEFAULT_TIMEOUT_MS = 12_000

export const MESSENGER_CHANNELS = ['telegram', 'max']

const MESSENGER_CHANNEL_TITLES = {
  telegram: 'Telegram',
  max: 'MAX'
}

const UNAVAILABLE_STATUSES = new Set([404, 501, 502, 503, 504])

const STATUS_MESSAGES = {
  400: [
    'Сервер не принял запрос. Проверьте данные и попробуйте ещё раз.',
    'The server rejected the request. Check the data and try again.'
  ],
  401: ['Нужно снова войти в аккаунт.', 'Please sign in to your account again.'],
  403: ['Нет доступа к этому действию.', 'You do not have access to this action.'],
  404: [
    'Функция пока недоступна: сервер ещё не обновлён.',
    'This feature is not available yet: the server has not been updated.'
  ],
  409: [
    'Состояние уже изменилось. Обновите страницу и попробуйте ещё раз.',
    'The state has already changed. Refresh the page and try again.'
  ],
  429: [
    'Слишком много попыток. Подождите немного и попробуйте ещё раз.',
    'Too many attempts. Wait a little and try again.'
  ],
  500: [
    'На сервере произошла ошибка. Попробуйте ещё раз позже.',
    'A server error occurred. Try again later.'
  ],
  501: [
    'Функция пока недоступна: сервер ещё не обновлён.',
    'This feature is not available yet: the server has not been updated.'
  ],
  502: [
    'Сервер временно недоступен. Попробуйте ещё раз позже.',
    'The server is temporarily unavailable. Try again later.'
  ],
  503: [
    'Сервис временно недоступен. Попробуйте позже.',
    'The service is temporarily unavailable. Try again later.'
  ],
  504: [
    'Сервер не ответил вовремя. Попробуйте ещё раз позже.',
    'The server did not respond in time. Try again later.'
  ]
}

function statusMessage (status) {
  const messages = STATUS_MESSAGES[status]
  if (messages) return t(messages[0], messages[1])
  return t(
    `Не удалось выполнить запрос (HTTP ${status}).`,
    `The request failed (HTTP ${status}).`
  )
}

export class ApiError extends Error {
  constructor (message, { status = 0, code = '', cause } = {}) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function isApiError (error) {
  return error instanceof ApiError
}

export function isApiUnavailable (error) {
  if (!error) return false
  if (error.code === 'network' || error.code === 'timeout') return true
  return UNAVAILABLE_STATUSES.has(Number(error.status))
}

export function isApiUnauthorized (error) {
  return Number(error?.status) === 401
}

export function safeExternalUrl (value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (!/^https?:\/\//i.test(trimmed)) return ''
  return trimmed
}

export function normalizeMessengerChannel (value) {
  return MESSENGER_CHANNELS.includes(value) ? value : ''
}

function requireMessengerChannel (value) {
  const channel = normalizeMessengerChannel(value)
  if (!channel) {
    throw new ApiError(
      t(
        'Неизвестный мессенджер. Обновите страницу и попробуйте ещё раз.',
        'Unknown messenger. Refresh the page and try again.'
      ),
      {
        status: 400,
        code: 'invalid-channel'
      }
    )
  }
  return channel
}

function toCount (value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return 0
  return Math.floor(number)
}

function toOptionalString (value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed || null
}

function toOptionalIsoString (value) {
  if (typeof value !== 'string') return null
  return value.trim() || null
}

async function requestApi (path, {
  method = 'GET',
  body,
  signal,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  let response

  try {
    response = await fetchWithTimeout(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal
    }, timeoutMs)
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new ApiError(t('Запрос отменён.', 'Request cancelled.'), { code: 'aborted', cause: error })
    }
    if (error?.code === 'timeout' || /превышено время|timed out/i.test(String(error?.message || ''))) {
      throw new ApiError(
        t(
          'Сервер не ответил вовремя. Проверьте подключение и попробуйте ещё раз.',
          'The server did not respond in time. Check your connection and try again.'
        ),
        { code: 'timeout', cause: error }
      )
    }
    throw new ApiError(
      t(
        'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.',
        'Could not connect to the server. Check your connection and try again.'
      ),
      { code: 'network', cause: error }
    )
  }

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const serverMessage = toOptionalString(data?.message)

    throw new ApiError(serverMessage || statusMessage(response.status), {
      status: response.status,
      code: toOptionalString(data?.code) || ''
    })
  }

  return data
}

function normalizeMessengerChannelEntry (raw) {
  const channel = normalizeMessengerChannel(raw?.channel)
  if (!channel) return null

  return {
    channel,
    title: toOptionalString(raw?.title) || MESSENGER_CHANNEL_TITLES[channel],
    configured: raw?.configured === true,
    botUsername: toOptionalString(raw?.botUsername),
    botName: toOptionalString(raw?.botName),
    botUrl: safeExternalUrl(raw?.botUrl) || null,
    linked: raw?.linked === true,
    externalUsername: toOptionalString(raw?.externalUsername),
    linkedAt: toOptionalIsoString(raw?.linkedAt),
    notificationsEnabled: raw?.notificationsEnabled !== false,
    lastDeliveryAt: toOptionalIsoString(raw?.lastDeliveryAt),
    lastError: toOptionalString(raw?.lastError)
  }
}

function defaultMessengerChannel (channel) {
  return {
    channel,
    title: MESSENGER_CHANNEL_TITLES[channel],
    configured: false,
    botUsername: null,
    botName: null,
    botUrl: null,
    linked: false,
    externalUsername: null,
    linkedAt: null,
    notificationsEnabled: true,
    lastDeliveryAt: null,
    lastError: null
  }
}

export function normalizeMessengerChannelsPayload (payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.channels)) {
    throw new ApiError(
      t(
        'Сервер вернул некорректный список мессенджеров.',
        'The server returned an invalid list of messengers.'
      ),
      {
        code: 'invalid-response'
      }
    )
  }

  const byChannel = new Map()
  for (const raw of payload.channels) {
    const entry = normalizeMessengerChannelEntry(raw)
    if (entry && !byChannel.has(entry.channel)) byChannel.set(entry.channel, entry)
  }

  const channels = MESSENGER_CHANNELS.map(
    channel => byChannel.get(channel) ?? defaultMessengerChannel(channel)
  )

  const ttl = Number(payload.linkCodeTtlMinutes)
  const linkCodeTtlMinutes =
    Number.isFinite(ttl) && ttl > 0 ? Math.round(ttl) : 15

  return { channels, linkCodeTtlMinutes }
}

export async function getMessengerChannels (options = {}) {
  const data = await requestApi('/bots', { ...options, method: 'GET' })
  return normalizeMessengerChannelsPayload(data)
}

export async function createMessengerLinkCode (channel, options = {}) {
  const normalizedChannel = requireMessengerChannel(channel)
  const data = await requestApi('/bots/link-code', {
    ...options,
    method: 'POST',
    body: { channel: normalizedChannel }
  })

  const code = toOptionalString(data?.code)
  const deepLink = safeExternalUrl(data?.deepLink)

  if (!code || !deepLink) {
    throw new ApiError(
      t(
        'Сервер не вернул код подключения. Попробуйте ещё раз или зайдите позже.',
        'The server did not return a connection code. Try again or come back later.'
      ),
      { code: 'invalid-response' }
    )
  }

  return {
    channel: normalizeMessengerChannel(data?.channel) || normalizedChannel,
    code,
    deepLink,
    botUsername: toOptionalString(data?.botUsername),
    expiresAt: toOptionalIsoString(data?.expiresAt)
  }
}

export async function unlinkMessenger (channel, options = {}) {
  const normalizedChannel = requireMessengerChannel(channel)
  const data = await requestApi('/bots/unlink', {
    ...options,
    method: 'POST',
    body: { channel: normalizedChannel }
  })

  return {
    channel: normalizeMessengerChannel(data?.channel) || normalizedChannel,
    linked: data?.linked === true
  }
}

export async function updateMessengerPreferences (channel, notificationsEnabled, options = {}) {
  const normalizedChannel = requireMessengerChannel(channel)
  const enabled = notificationsEnabled === true

  const data = await requestApi('/bots/preferences', {
    ...options,
    method: 'PATCH',
    body: { channel: normalizedChannel, notificationsEnabled: enabled }
  })

  return {
    channel: normalizeMessengerChannel(data?.channel) || normalizedChannel,
    notificationsEnabled:
      typeof data?.notificationsEnabled === 'boolean'
        ? data.notificationsEnabled
        : enabled
  }
}

export function normalizeCareStreakPayload (payload) {
  if (!payload || typeof payload !== 'object') {
    throw new ApiError(
      t(
        'Сервер вернул некорректные данные серии ухода.',
        'The server returned invalid care streak data.'
      ),
      {
        code: 'invalid-response'
      }
    )
  }

  const weekRaw =
    payload.week && typeof payload.week === 'object' ? payload.week : {}

  const days = Array.isArray(weekRaw.days)
    ? weekRaw.days
        .filter(day => day && typeof day === 'object' && toOptionalIsoString(day.date))
        .map(day => ({
          date: String(day.date).trim(),
          status: typeof day.status === 'string' ? day.status : ''
        }))
    : []

  const recapRaw =
    payload.latestRecap && typeof payload.latestRecap === 'object'
      ? payload.latestRecap
      : null

  return {
    current: toCount(payload.current),
    best: toCount(payload.best),
    lastWateredAt: toOptionalIsoString(payload.lastWateredAt),
    week: {
      wateredOnTime: toCount(weekRaw.wateredOnTime),
      wateredLate: toCount(weekRaw.wateredLate),
      skipped: toCount(weekRaw.skipped),
      scheduled: toCount(weekRaw.scheduled),
      photos: toCount(weekRaw.photos),
      careActions: toCount(weekRaw.careActions),
      startDate: toOptionalIsoString(weekRaw.startDate),
      days
    },
    latestRecap: recapRaw
      ? {
          id: recapRaw.id ?? null,
          title: toOptionalString(recapRaw.title) || t('Итоги недели', 'Weekly recap'),
          body: typeof recapRaw.body === 'string' ? recapRaw.body : '',
          createdAt: toOptionalIsoString(recapRaw.createdAt),
          payload:
            recapRaw.payload && typeof recapRaw.payload === 'object'
              ? recapRaw.payload
              : null
        }
      : null,
    updatedAt: toOptionalIsoString(payload.updatedAt)
  }
}

export async function getCareStreak (options = {}) {
  const data = await requestApi('/users/me/care-streak', {
    ...options,
    method: 'GET'
  })
  return normalizeCareStreakPayload(data)
}

const CHAT_SESSION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const CHAT_MESSAGE_MAX_LENGTH = 1000
const GUEST_CHAT_TIMEOUT_MS = 20_000

export function normalizeGuestChatLang (value) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'en' ? 'en' : ''
}

export function normalizeChatSessionId (value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return CHAT_SESSION_ID_PATTERN.test(trimmed) ? trimmed : null
}

export function normalizeChatAnswerPayload (payload, { lang = '' } = {}) {
  const isEnglish = normalizeGuestChatLang(lang) === 'en'

  if (!payload || typeof payload !== 'object') {
    throw new ApiError(
      isEnglish
        ? 'The server returned an invalid AI assistant response.'
        : 'Сервер вернул некорректный ответ ИИ-помощника.',
      { code: 'invalid-response' }
    )
  }

  const text = typeof payload.text === 'string' ? payload.text.trim() : ''
  if (!text) {
    throw new ApiError(
      isEnglish
        ? 'Alice did not return an answer. Try asking again or come back a little later.'
        : 'Алиса не вернула ответ. Попробуйте спросить ещё раз или зайдите позже.',
      { code: 'invalid-response' }
    )
  }

  return {
    text,
    sessionId: normalizeChatSessionId(payload.sessionId),
    usage:
      payload.usage && typeof payload.usage === 'object' ? payload.usage : null,
    degraded: payload.degraded === true,
    local: payload.local === true
  }
}

export async function sendGuestChatMessage ({
  message,
  sessionId,
  lang,
  signal,
  timeoutMs = GUEST_CHAT_TIMEOUT_MS
} = {}) {
  const normalizedLang = normalizeGuestChatLang(lang)
  const isEnglish = normalizedLang === 'en'
  const text = typeof message === 'string' ? message.trim() : ''
  if (!text) {
    throw new ApiError(
      isEnglish ? 'Write a question and Alice will answer.' : 'Напишите вопрос — и Алиса ответит.',
      { status: 400, code: 'empty-message' }
    )
  }
  if (text.length > CHAT_MESSAGE_MAX_LENGTH) {
    throw new ApiError(
      isEnglish
        ? 'The question is too long: 1,000 characters max.'
        : 'Вопрос слишком длинный: до 1000 символов.',
      { status: 400, code: 'message-too-long' }
    )
  }

  const body = { message: text }
  if (isEnglish) body.lang = 'en'
  const normalizedSessionId = normalizeChatSessionId(sessionId)
  if (normalizedSessionId) body.sessionId = normalizedSessionId

  const data = await requestApi('/chat/chat', {
    method: 'POST',
    body,
    signal,
    timeoutMs
  })

  return normalizeChatAnswerPayload(data, { lang: normalizedLang })
}
