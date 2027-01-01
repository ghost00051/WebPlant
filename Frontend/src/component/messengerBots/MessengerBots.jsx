import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createMessengerLinkCode,
  getMessengerChannels,
  isApiUnavailable,
  unlinkMessenger,
  updateMessengerPreferences
} from '../../utils/api.js'
import { monthGenitive } from '../../utils/date.js'
import { t, getUiLang } from '../../i18n/ui.js'
import telegramIcon from '../../assets/messenger-telegram.svg'
import maxIcon from '../../assets/messenger-max.svg'
import './messengerBots.css'
import './dark-theme.css'

const CHECK_INTERVAL_MS = 4_000
const CHECK_TIMEOUT_MS = 120_000
const COPY_FEEDBACK_MS = 2_500

const CHANNEL_ICONS = {
  telegram: telegramIcon,
  max: maxIcon
}

const CHANNEL_HINTS = {
  telegram: {
    ru: 'Напоминания о поливе, советы по уходу и итоги недели будут приходить в чат с ботом «Лейка».',
    en: 'Watering reminders, care tips, and weekly summaries will arrive in the chat with the Watered bot.'
  },
  max: {
    ru: 'Напоминания о поливе, советы по уходу и итоги недели будут приходить в чат с ботом «Лейка» в MAX.',
    en: 'Watering reminders, care tips, and weekly summaries will arrive in the chat with the Watered bot in MAX.'
  }
}

const CHANNEL_TITLES = {
  telegram: 'Telegram',
  max: 'MAX'
}

function channelTitle (channel) {
  return channel?.title || CHANNEL_TITLES[channel?.channel] || t('Мессенджер', 'Messenger')
}

function channelHint (channel) {
  const hint = CHANNEL_HINTS[channel]
  return hint ? t(hint.ru, hint.en) : ''
}

function formatUsername (value) {
  const trimmed = typeof value === 'string' ? value.trim() : ''
  if (!trimmed) return ''
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`
}

function formatDate (value) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  if (getUiLang() === 'en') {
    return new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long' }).format(date)
  }
  return `${date.getDate()} ${monthGenitive(date)}`
}

function formatClock (value) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat(getUiLang() === 'en' ? 'en-US' : 'ru-RU', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(date)
}

function minuteWord (count) {
  if (getUiLang() === 'en') return count === 1 ? 'minute' : 'minutes'
  return 'минут'
}

function expiresLabel (linkCode, ttlMinutes) {
  const clock = formatClock(linkCode?.expiresAt)
  if (clock) {
    return t(
      `Код действует до ${clock}. Если не успели — получите новый.`,
      `The code is valid until ${clock}. If it expires, get a new one.`
    )
  }
  const minutes = Math.max(1, Math.round(Number(ttlMinutes) || 15))
  return t(
    `Код действует ${minutes} минут. Если не успели — получите новый.`,
    `The code is valid for ${minutes} ${minuteWord(minutes)}. If it expires, get a new one.`
  )
}

function describeLoadError (error) {
  if (error?.status === 401) {
    return t(
      'Нужно снова войти в аккаунт, чтобы настроить мессенджеры.',
      'Please sign in again to set up messengers.'
    )
  }
  if (error?.code === 'network' || error?.code === 'timeout') {
    return t(
      'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз.',
      'Could not reach the server. Check your connection and try again.'
    )
  }
  if (isApiUnavailable(error)) {
    return t(
      'Подключение мессенджеров пока недоступно: сервер ещё не обновился. Напоминания продолжат приходить в приложение.',
      'Messenger connections are not available yet: the server has not been updated. Reminders will continue to arrive in the app.'
    )
  }
  return error?.message || t(
    'Не удалось загрузить настройки мессенджеров. Попробуйте ещё раз.',
    'Could not load messenger settings. Please try again.'
  )
}

function describeActionError (error, fallback) {
  if (error?.status === 401) return t('Нужно снова войти в аккаунт.', 'Please sign in again.')
  if (error?.status === 429) {
    return t(
      'Слишком много попыток. Подождите немного и попробуйте ещё раз.',
      'Too many attempts. Please wait a moment and try again.'
    )
  }
  return error?.message || fallback
}

function MessengerBots ({ headingLevel = 'h2' }) {
  const HeadingTag = headingLevel === 'h3' ? 'h3' : 'h2'
  const [channels, setChannels] = useState([])
  const [linkCodeTtlMinutes, setLinkCodeTtlMinutes] = useState(15)
  const [linkCodes, setLinkCodes] = useState({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadId, setReloadId] = useState(0)
  const [busy, setBusy] = useState('')
  const [channelErrors, setChannelErrors] = useState({})
  const [channelStatuses, setChannelStatuses] = useState({})
  const [confirmUnlink, setConfirmUnlink] = useState('')
  const [pollingChannel, setPollingChannel] = useState('')
  const [copiedChannel, setCopiedChannel] = useState('')
  const copyTimerRef = useRef(null)

  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
  }, [])

  useEffect(() => {
    let active = true

    getMessengerChannels()
      .then(data => {
        if (!active) return
        setChannels(data.channels)
        setLinkCodeTtlMinutes(data.linkCodeTtlMinutes)
      })
      .catch(error => {
        if (!active) return
        console.warn('Не удалось загрузить настройки мессенджеров:', error)
        setLoadError(describeLoadError(error))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadId])

  const refreshChannels = useCallback(async () => {
    const data = await getMessengerChannels()
    setChannels(data.channels)
    setLinkCodeTtlMinutes(data.linkCodeTtlMinutes)
    return data.channels
  }, [])

  const clearChannelMessages = useCallback(channel => {
    setChannelErrors(current => {
      if (!(channel in current)) return current
      const next = { ...current }
      delete next[channel]
      return next
    })
    setChannelStatuses(current => {
      if (!(channel in current)) return current
      const next = { ...current }
      delete next[channel]
      return next
    })
  }, [])

  const showChannelError = useCallback((channel, message) => {
    setChannelErrors(current => ({ ...current, [channel]: message }))
  }, [])

  const showChannelStatus = useCallback((channel, message) => {
    setChannelStatuses(current => ({ ...current, [channel]: message }))
  }, [])

  useEffect(() => {
    if (!pollingChannel) return undefined

    const channel = pollingChannel
    const startedAt = Date.now()
    let cancelled = false
    let finished = false

    const finish = message => {
      if (finished) return
      finished = true
      if (message) showChannelStatus(channel, message)
      if (!cancelled) setPollingChannel('')
    }

    const tick = async () => {
      if (cancelled || finished) return

      try {
        const nextChannels = await refreshChannels()
        if (cancelled || finished) return

        const target = nextChannels.find(item => item.channel === channel)
        if (target?.linked) {
          setLinkCodes(current => {
            if (!(channel in current)) return current
            const next = { ...current }
            delete next[channel]
            return next
          })
          finish(t(
            `${channelTitle(target)} подключён. Напоминания будут приходить сюда.`,
            `${channelTitle(target)} connected. Reminders will arrive here.`
          ))
          return
        }
      } catch (error) {
        console.warn('Не удалось проверить подключение мессенджера:', error)
      }

      if (Date.now() - startedAt >= CHECK_TIMEOUT_MS) {
        finish(
          t(
            'Пока не видим подключения. Отправьте боту код из сообщения выше и нажмите «Проверить подключение» ещё раз.',
            'We do not see a connection yet. Send the code from the message above to the bot and click “Check connection” again.'
          )
        )
      }
    }

    void tick()
    const interval = window.setInterval(() => {
      void tick()
    }, CHECK_INTERVAL_MS)

    return () => {
      cancelled = true
      window.clearInterval(interval)
    }
  }, [pollingChannel, refreshChannels, showChannelStatus])

  const handleReload = () => {
    if (loading) return
    setLoading(true)
    setLoadError('')
    setReloadId(value => value + 1)
  }

  const handleConnect = async channel => {
    if (!channel?.configured || busy) return

    setBusy(`link:${channel.channel}`)
    clearChannelMessages(channel.channel)

    try {
      const linkCode = await createMessengerLinkCode(channel.channel)
      setLinkCodes(current => ({ ...current, [channel.channel]: linkCode }))
      showChannelStatus(
        channel.channel,
        t(
          'Код готов. Откройте бота по ссылке или отправьте ему код — и нажмите «Проверить подключение».',
          'The code is ready. Open the bot via the link or send it the code — then click “Check connection”.'
        )
      )
    } catch (error) {
      console.warn('Не удалось получить код подключения:', error)
      showChannelError(
        channel.channel,
        describeActionError(
          error,
          t('Не удалось получить код подключения. Попробуйте ещё раз.', 'Could not get a connection code. Please try again.')
        )
      )
    } finally {
      setBusy('')
    }
  }

  const handleCheck = channel => {
    if (!channel || busy || pollingChannel) return
    clearChannelMessages(channel.channel)
    setPollingChannel(channel.channel)
  }

  const handleCopyCode = async (channel, code) => {
    if (!code) return

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error(t('Clipboard API недоступен', 'Clipboard API is unavailable'))
      }
      await navigator.clipboard.writeText(code)
      setCopiedChannel(channel)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedChannel(current => (current === channel ? '' : current))
      }, COPY_FEEDBACK_MS)
    } catch (error) {
      console.warn('Не удалось скопировать код подключения:', error)
      showChannelError(
        channel,
        t('Не удалось скопировать код. Выделите его и скопируйте вручную.', 'Could not copy the code. Select it and copy it manually.')
      )
    }
  }

  const handleUnlink = async channel => {
    if (!channel || busy) return

    setBusy(`unlink:${channel.channel}`)
    clearChannelMessages(channel.channel)

    try {
      await unlinkMessenger(channel.channel)
      setConfirmUnlink('')
      setChannels(current =>
        current.map(item =>
          item.channel === channel.channel
            ? {
                ...item,
                linked: false,
                externalUsername: null,
                linkedAt: null,
                lastError: null
              }
            : item
        )
      )
      setLinkCodes(current => {
        if (!(channel.channel in current)) return current
        const next = { ...current }
        delete next[channel.channel]
        return next
      })
      showChannelStatus(
        channel.channel,
        t(
          `${channelTitle(channel)} отвязан. Подключить снова можно в любой момент.`,
          `${channelTitle(channel)} disconnected. You can reconnect it at any time.`
        )
      )
      void refreshChannels().catch(() => {})
    } catch (error) {
      console.warn('Не удалось отвязать мессенджер:', error)
      showChannelError(
        channel.channel,
        describeActionError(
          error,
          t('Не удалось отвязать мессенджер. Попробуйте ещё раз.', 'Could not disconnect the messenger. Please try again.')
        )
      )
    } finally {
      setBusy('')
    }
  }

  const handleNotificationsToggle = async (channel, enabled) => {
    if (!channel || busy) return

    setBusy(`prefs:${channel.channel}`)
    clearChannelMessages(channel.channel)

    try {
      const result = await updateMessengerPreferences(channel.channel, enabled)
      setChannels(current =>
        current.map(item =>
          item.channel === channel.channel
            ? { ...item, notificationsEnabled: result.notificationsEnabled }
            : item
        )
      )
      showChannelStatus(
        channel.channel,
        result.notificationsEnabled
          ? t('Напоминания снова будут приходить сюда.', 'Reminders will arrive here again.')
          : t(
            'Напоминания в этот мессенджер приостановлены. Подключение сохранится.',
            'Reminders to this messenger are paused. The connection will be kept.'
          )
      )
    } catch (error) {
      console.warn('Не удалось изменить настройку напоминаний:', error)
      showChannelError(
        channel.channel,
        describeActionError(
          error,
          t('Не удалось сохранить настройку. Попробуйте ещё раз.', 'Could not save the setting. Please try again.')
        )
      )
    } finally {
      setBusy('')
    }
  }

  const renderChannelCard = channel => {
    const name = channelTitle(channel)
    const icon = CHANNEL_ICONS[channel.channel]
    const linkCode = linkCodes[channel.channel]
    const isLinking = busy === `link:${channel.channel}`
    const isUnlinking = busy === `unlink:${channel.channel}`
    const isSaving = busy === `prefs:${channel.channel}`
    const isPolling = pollingChannel === channel.channel
    const isBusy = Boolean(busy)
    const username = formatUsername(channel.externalUsername)
    const linkedDate = formatDate(channel.linkedAt)
    const error = channelErrors[channel.channel]
    const status = channelStatuses[channel.channel]

    let stateLabel = t('Не подключён', 'Not connected')
    if (!channel.configured) stateLabel = t('Канал пока недоступен', 'Channel is not available yet')
    else if (channel.linked) stateLabel = t('Подключён', 'Connected')

    return (
      <article
        key={channel.channel}
        className={`messengerCard${channel.linked ? ' is-linked' : ''}${
          channel.configured ? '' : ' is-unavailable'
        }`}
        aria-labelledby={`messengerTitle-${channel.channel}`}
      >
        <header className='messengerCardHeader'>
          <span className='messengerCardIcon' aria-hidden='true'>
            <img src={icon} alt='' />
          </span>
          <div className='messengerCardHeading'>
            <h3 id={`messengerTitle-${channel.channel}`}>{name}</h3>
            <p
              className={`messengerState${channel.linked ? ' is-linked' : ''}${
                channel.configured ? '' : ' is-unavailable'
              }`}
            >
              {stateLabel}
              {channel.linked && username && (
                <span className='messengerStateUsername'> · {username}</span>
              )}
            </p>
          </div>
          {channel.linked && !channel.notificationsEnabled && (
            <span className='messengerBadge'>{t('Напоминания выключены', 'Reminders off')}</span>
          )}
        </header>

        {!channel.configured ? (
          <p className='messengerCardText'>
            {t(
              `Подключение ${name} пока не настроено на сервере. Как только канал станет доступен, здесь появится кнопка подключения.`,
              `Connecting ${name} is not configured on the server yet. As soon as the channel becomes available, a connect button will appear here.`
            )}
          </p>
        ) : channel.linked ? (
          <>
            <p className='messengerCardText'>
              {channelHint(channel.channel)}
              {linkedDate ? t(` Подключён ${linkedDate}.`, ` Connected ${linkedDate}.`) : ''}
            </p>

            <div className='messengerToggleRow'>
              <div className='messengerToggleText'>
                <p className='messengerToggleTitle'>{t('Присылать напоминания сюда', 'Send reminders here')}</p>
                <p className='messengerToggleHint'>
                  {t(
                    `Полив, советы и итоги недели — в ${name}`,
                    `Watering, tips, and weekly summaries — in ${name}`
                  )}
                </p>
              </div>
              <label className='messengerSwitch'>
                <input
                  type='checkbox'
                  checked={channel.notificationsEnabled}
                  disabled={isBusy}
                  aria-label={t(`Присылать напоминания в ${name}`, `Send reminders to ${name}`)}
                  aria-busy={isSaving}
                  onChange={event =>
                    handleNotificationsToggle(channel, event.target.checked)
                  }
                />
                <span className='messengerSwitchTrack' aria-hidden='true' />
              </label>
            </div>

            {channel.lastError && (
              <p className='messengerCardText messengerCardText--warning'>
                {t(
                  `Последнее сообщение не доставлено. Проверьте, что бот не заблокирован в ${name}.`,
                  `The last message was not delivered. Check that the bot is not blocked in ${name}.`
                )}
              </p>
            )}

            {confirmUnlink === channel.channel ? (
              <div
                className='messengerConfirm'
                role='group'
                aria-labelledby={`messengerConfirmText-${channel.channel}`}
              >
                <p id={`messengerConfirmText-${channel.channel}`}>
                  {t(
                    `Отвязать ${name}? Напоминания сюда больше не придут, но подключить его можно снова.`,
                    `Disconnect ${name}? Reminders will no longer arrive here, but you can connect it again.`
                  )}
                </p>
                <div className='messengerActions'>
                  <button
                    type='button'
                    className='messengerButton messengerButton--danger'
                    onClick={() => handleUnlink(channel)}
                    disabled={isBusy}
                  >
                    {isUnlinking ? t('Отвязываем…', 'Disconnecting…') : t('Да, отвязать', 'Yes, disconnect')}
                  </button>
                  <button
                    type='button'
                    className='messengerButton messengerButton--ghost'
                    onClick={() => setConfirmUnlink('')}
                    disabled={isBusy}
                  >
                    {t('Отмена', 'Cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className='messengerActions'>
                <button
                  type='button'
                  className='messengerButton messengerButton--ghost'
                  onClick={() => setConfirmUnlink(channel.channel)}
                  disabled={isBusy || isPolling}
                >
                  {t('Отвязать', 'Disconnect')}
                </button>
              </div>
            )}
          </>
        ) : linkCode ? (
          <>
            <p className='messengerCardText'>
              {t(
                'Откройте бота по кнопке ниже — привязка произойдёт автоматически. Если бот не открылся, отправьте ему код сообщением.',
                'Open the bot with the button below — linking will happen automatically. If the bot did not open, send it the code as a message.'
              )}
            </p>

            <p className='messengerCodeLabel'>{t('Код подключения', 'Connection code')}</p>
            <p className='messengerCode' aria-label={t(`Код подключения ${linkCode.code}`, `Connection code ${linkCode.code}`)}>
              {linkCode.code}
            </p>
            <p className='messengerCardText messengerCardText--muted'>
              {expiresLabel(linkCode, linkCodeTtlMinutes)}
            </p>

            <div className='messengerActions'>
              <a
                className='messengerButton messengerButton--primary'
                href={linkCode.deepLink}
                target='_blank'
                rel='noopener noreferrer'
              >
                {t(`Открыть ${name}`, `Open ${name}`)}
              </a>
              <button
                type='button'
                className='messengerButton messengerButton--secondary'
                onClick={() => handleCopyCode(channel.channel, linkCode.code)}
              >
                {copiedChannel === channel.channel
                  ? t('Скопировано', 'Copied')
                  : t('Скопировать код', 'Copy code')}
              </button>
            </div>

            <div className='messengerActions'>
              <button
                type='button'
                className='messengerButton messengerButton--primary'
                onClick={() => handleCheck(channel)}
                disabled={isBusy || isPolling}
                aria-busy={isPolling}
              >
                {isPolling
                  ? t('Проверяем подключение…', 'Checking connection…')
                  : t('Проверить подключение', 'Check connection')}
              </button>
              <button
                type='button'
                className='messengerButton messengerButton--ghost'
                onClick={() => handleConnect(channel)}
                disabled={isBusy || isPolling}
              >
                {isLinking ? t('Получаем код…', 'Getting code…') : t('Новый код', 'New code')}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className='messengerCardText'>{channelHint(channel.channel)}</p>
            <div className='messengerActions'>
              <button
                type='button'
                className='messengerButton messengerButton--primary'
                onClick={() => handleConnect(channel)}
                disabled={isBusy || isPolling}
                aria-busy={isLinking}
              >
                {isLinking ? t('Получаем код…', 'Getting code…') : t('Подключить', 'Connect')}
              </button>
            </div>
          </>
        )}

        {isPolling && (
          <p className='messengerCardMessage' role='status'>
            {t(
              'Ждём, пока бот получит код. Проверяем каждые несколько секунд, это может занять до двух минут.',
              'Waiting for the bot to receive the code. We check every few seconds; this can take up to two minutes.'
            )}
          </p>
        )}
        {status && !isPolling && (
          <p className='messengerCardMessage' role='status'>
            {status}
          </p>
        )}
        {error && (
          <p className='messengerCardMessage messengerCardMessage--error' role='alert'>
            {error}
          </p>
        )}
      </article>
    )
  }

  return (
    <section
      className='messengerBots'
      aria-labelledby='messengerBotsTitle'
      aria-busy={loading}
    >
      <HeadingTag id='messengerBotsTitle'>{t('Мессенджеры', 'Messengers')}</HeadingTag>
      <p className='messengerBotsIntro'>
        {t(
          'Напоминания о поливе и итоги недели могут приходить в Telegram или MAX — даже если уведомления в браузере выключены. Подключение займёт меньше минуты.',
          'Watering reminders and weekly summaries can arrive in Telegram or MAX — even if browser notifications are off. Connecting takes less than a minute.'
        )}
      </p>

      {loading ? (
        <p className='messengerBotsStatus' role='status'>
          {t('Проверяем подключение мессенджеров…', 'Checking messenger connections…')}
        </p>
      ) : loadError ? (
        <div className='messengerBotsNotice'>
          <p role='alert'>{loadError}</p>
          <button
            type='button'
            className='messengerButton messengerButton--secondary'
            onClick={handleReload}
          >
            {t('Проверить снова', 'Check again')}
          </button>
        </div>
      ) : (
        <>
          <div className='messengerBotsList'>
            {channels.map(renderChannelCard)}
          </div>
          <p className='messengerBotsHint'>
            {t(
              'Код подключения одноразовый и действует недолго. Отвязать мессенджер можно в любой момент — напоминания останутся в приложении.',
              'The connection code is one-time and short-lived. You can disconnect a messenger at any time — reminders will remain in the app.'
            )}
          </p>
        </>
      )}
    </section>
  )
}

export default MessengerBots
