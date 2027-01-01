import { useEffect, useRef, useState } from 'react'
import telegramIcon from '../../assets/messenger-telegram.svg'
import maxIcon from '../../assets/messenger-max.svg'
import mailIcon from '../../assets/mail.svg'
import {
  API_URL,
  createMessengerLinkCode,
  getMessengerChannels,
  isApiUnavailable,
  unlinkMessenger,
  updateMessengerPreferences
} from '../../utils/api.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { t } from '../../i18n/ui.js'

const CHANNEL_ICONS = {
  telegram: telegramIcon,
  max: maxIcon
}

const CHANNEL_TITLES = {
  telegram: 'Telegram',
  max: 'MAX'
}

const USER_TIMEOUT_MS = 12000

function channelTitle(channel) {
  return channel?.title || CHANNEL_TITLES[channel?.channel] || t('Мессенджер', 'Messenger')
}

function describeLoadError(error) {
  if (error?.status === 401) {
    return t(
      'Нужно снова войти в аккаунт, чтобы настроить каналы.',
      'Please sign in to your account again to set up channels.'
    )
  }
  if (isApiUnavailable(error)) {
    return t(
      'Настройка каналов пока недоступна: сервер ещё не обновился. Напоминания продолжат приходить в приложение.',
      'Channel setup is not available yet: the server has not been updated. Reminders will continue to arrive in the app.'
    )
  }
  return error?.message || t('Не удалось загрузить каналы. Попробуйте ещё раз.', 'Could not load channels. Please try again.')
}

function NotificationChannelsDialog({ onClose }) {
  const [channels, setChannels] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadId, setReloadId] = useState(0)
  const [busy, setBusy] = useState('')
  const [channelErrors, setChannelErrors] = useState({})
  const [channelStatuses, setChannelStatuses] = useState({})
  const [linkCodes, setLinkCodes] = useState({})
  const [user, setUser] = useState(null)
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailMessage, setEmailMessage] = useState(null)
  const dialogRef = useRef(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector('button')?.focus?.()
    })
    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [onClose])

  useEffect(() => {
    let active = true

    getMessengerChannels()
      .then(data => {
        if (!active) return
        setChannels(data.channels)
      })
      .catch(error => {
        if (!active) return
        console.warn('Не удалось загрузить каналы уведомлений:', error)
        setLoadError(describeLoadError(error))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadId])

  const handleReload = () => {
    setLoading(true)
    setLoadError('')
    setReloadId(value => value + 1)
  }

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), USER_TIMEOUT_MS)

    const loadUser = async () => {
      try {
        const response = await fetchWithTimeout(
          `${API_URL}/users/me`,
          { method: 'GET', credentials: 'include', signal: controller.signal },
          USER_TIMEOUT_MS
        )
        if (!response.ok) return
        const data = await response.json().catch(() => null)
        if (!cancelled && data && typeof data === 'object') setUser(data)
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.warn('Не удалось загрузить почтовые настройки:', error)
        }
      } finally {
        window.clearTimeout(timer)
      }
    }

    loadUser()

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const setChannelMessage = (channel, { error = '', status = '' } = {}) => {
    setChannelErrors(current => {
      const next = { ...current }
      if (error) next[channel] = error
      else delete next[channel]
      return next
    })
    setChannelStatuses(current => {
      const next = { ...current }
      if (status) next[channel] = status
      else delete next[channel]
      return next
    })
  }

  const refreshChannels = async () => {
    const data = await getMessengerChannels()
    setChannels(data.channels)
    return data.channels
  }

  const handleConnect = async channel => {
    if (busy) return
    setBusy(`link:${channel.channel}`)
    setChannelMessage(channel.channel)
    try {
      const code = await createMessengerLinkCode(channel.channel)
      setLinkCodes(current => ({ ...current, [channel.channel]: code }))
      setChannelMessage(channel.channel, {
        status: t(
          'Код готов. Откройте бота по ссылке или отправьте ему код из сообщения.',
          'Code ready. Open the bot via the link or send it the code from the message.'
        )
      })
    } catch (error) {
      setChannelMessage(channel.channel, {
        error: error?.message || t('Не удалось получить код подключения. Попробуйте ещё раз.', 'Could not get a connection code. Please try again.')
      })
    } finally {
      setBusy('')
    }
  }

  const handleCheck = async channel => {
    if (busy) return
    setBusy(`check:${channel.channel}`)
    setChannelMessage(channel.channel)
    try {
      const nextChannels = await refreshChannels()
      const target = nextChannels.find(item => item.channel === channel.channel)
      if (target?.linked) {
        setLinkCodes(current => {
          const next = { ...current }
          delete next[channel.channel]
          return next
        })
        setChannelMessage(channel.channel, {
          status: t(
            `${channelTitle(target)} подключён. Напоминания будут приходить сюда.`,
            `${channelTitle(target)} connected. Reminders will arrive here.`
          )
        })
      } else {
        setChannelMessage(channel.channel, {
          error: t(
            'Пока не видим подключения. Отправьте боту код и нажмите «Проверить подключение» ещё раз.',
            'We don\'t see a connection yet. Send the code to the bot and tap "Check connection" again.'
          )
        })
      }
    } catch (error) {
      setChannelMessage(channel.channel, {
        error: error?.message || t('Не удалось проверить подключение. Попробуйте ещё раз.', 'Could not check the connection. Please try again.')
      })
    } finally {
      setBusy('')
    }
  }

  const handleUnlink = async channel => {
    if (busy) return
    setBusy(`unlink:${channel.channel}`)
    setChannelMessage(channel.channel)
    try {
      await unlinkMessenger(channel.channel)
      setChannels(current => current.map(item => (
        item.channel === channel.channel
          ? { ...item, linked: false, externalUsername: null, linkedAt: null, lastError: null }
          : item
      )))
      setLinkCodes(current => {
        const next = { ...current }
        delete next[channel.channel]
        return next
      })
      setChannelMessage(channel.channel, {
        status: t(
          `${channelTitle(channel)} отвязан. Подключить снова можно в любой момент.`,
          `${channelTitle(channel)} disconnected. You can reconnect at any time.`
        )
      })
    } catch (error) {
      setChannelMessage(channel.channel, {
        error: error?.message || t('Не удалось отвязать канал. Попробуйте ещё раз.', 'Could not disconnect the channel. Please try again.')
      })
    } finally {
      setBusy('')
    }
  }

  const handleToggleChannel = async (channel, enabled) => {
    if (busy) return
    setBusy(`prefs:${channel.channel}`)
    setChannelMessage(channel.channel)
    try {
      const result = await updateMessengerPreferences(channel.channel, enabled)
      setChannels(current => current.map(item => (
        item.channel === channel.channel
          ? { ...item, notificationsEnabled: result.notificationsEnabled }
          : item
      )))
      setChannelMessage(channel.channel, {
        status: result.notificationsEnabled
          ? t('Напоминания снова будут приходить сюда.', 'Reminders will arrive here again.')
          : t('Напоминания в этот канал приостановлены. Подключение сохранится.', 'Reminders to this channel are paused. The connection will be kept.')
      })
    } catch (error) {
      setChannelMessage(channel.channel, {
        error: error?.message || t('Не удалось сохранить настройку. Попробуйте ещё раз.', 'Could not save the setting. Please try again.')
      })
    } finally {
      setBusy('')
    }
  }

  const handleEmailToggle = async enabled => {
    if (emailBusy) return
    setEmailBusy(true)
    setEmailMessage(null)
    try {
      const response = await fetchWithTimeout(
        `${API_URL}/users/me`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ marketing_email_opt_in: enabled })
        },
        USER_TIMEOUT_MS
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if ([400, 404, 405, 501, 503].includes(response.status)) {
          setEmailMessage({
            tone: 'warning',
            text: t(
              'Сервер пока не поддерживает переключение писем. Отписаться можно из любого письма.',
              "The server doesn't support toggling emails yet. You can unsubscribe from any email."
            )
          })
          return
        }
        throw new Error(data.message || t(
          `Не удалось сохранить настройку (HTTP ${response.status})`,
          `Could not save the setting (HTTP ${response.status})`
        ))
      }
      const nextValue = data?.user?.marketing_email_opt_in ?? data?.marketing_email_opt_in
      if (typeof nextValue !== 'boolean' || nextValue !== enabled) {
        setUser(current => (current ? { ...current, marketing_email_opt_in: enabled } : current))
        setEmailMessage({
          tone: 'warning',
          text: t(
            'Сервер пока не поддерживает переключение писем. Напишите в поддержку или отпишитесь из любого письма.',
            "The server doesn't support toggling emails yet. Contact support or unsubscribe from any email."
          )
        })
        return
      }
      setUser(current => (current ? { ...current, marketing_email_opt_in: nextValue } : current))
      setEmailMessage({
        tone: 'success',
        text: nextValue
          ? t('Письма о растениях включены. Отписаться можно в любом письме.', 'Plant emails are on. You can unsubscribe from any email.')
          : t('Письма о растениях отключены.', 'Plant emails are off.')
      })
    } catch (error) {
      setEmailMessage({
        tone: 'error',
        text: error?.message || t('Не удалось сохранить почтовую настройку. Попробуйте ещё раз.', 'Could not save the email setting. Please try again.')
      })
    } finally {
      setEmailBusy(false)
    }
  }

  const emailEnabled = user?.marketing_email_opt_in === true
  const emailKnown = Boolean(user)

  return (
    <div
      className='notificationsSheetOverlay'
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className='notificationsSheet'
        ref={dialogRef}
        role='dialog'
        aria-modal='true'
        aria-labelledby='notificationChannelsTitle'
      >
        <header className='notificationsSheetHeader'>
          <h2 id='notificationChannelsTitle'>{t('Каналы уведомлений', 'Notification channels')}</h2>
          <button
            type='button'
            className='notificationsSheetClose'
            onClick={onClose}
            aria-label={t('Закрыть настройки каналов', 'Close channel settings')}
          >
            ×
          </button>
        </header>

        <p className='notificationsSheetText'>
          {t(
            'Напоминания приходят в приложение. Дополнительно можно получать их в мессенджере или на почту — выберите удобные каналы.',
            'Reminders arrive in the app. You can also get them in a messenger or by email — choose the channels you prefer.'
          )}
        </p>

        {loading ? (
          <p className='notificationsSheetStatus' role='status'>{t('Загружаем каналы…', 'Loading channels…')}</p>
        ) : loadError ? (
          <div className='notificationsSheetError' role='alert'>
            <p>{loadError}</p>
            <button
              type='button'
              className='notificationsSheetRetry'
              onClick={handleReload}
            >
              {t('Проверить снова', 'Check again')}
            </button>
          </div>
        ) : (
          <ul className='notificationsChannelList'>
            {channels.map(channel => {
              const title = channelTitle(channel)
              const icon = CHANNEL_ICONS[channel.channel]
              const linkCode = linkCodes[channel.channel]
              const isBusy = busy.endsWith(`:${channel.channel}`)
              const error = channelErrors[channel.channel]
              const status = channelStatuses[channel.channel]

              return (
                <li
                  key={channel.channel}
                  className={`notificationsChannel${channel.linked ? ' is-linked' : ''}`}
                >
                  <div className='notificationsChannelHead'>
                    <span className='notificationsChannelIcon' aria-hidden='true'>
                      <img src={icon} alt='' />
                    </span>
                    <div className='notificationsChannelHeading'>
                      <h3>{title}</h3>
                      <p className='notificationsChannelState'>
                        {!channel.configured
                          ? t('Канал пока не настроен на сервере', "This channel isn't set up on the server yet")
                          : channel.linked
                            ? t(
                                `Подключён${channel.externalUsername ? ` · @${String(channel.externalUsername).replace(/^@/, '')}` : ''}`,
                                `Connected${channel.externalUsername ? ` · @${String(channel.externalUsername).replace(/^@/, '')}` : ''}`
                              )
                            : t('Не подключён', 'Not connected')}
                      </p>
                    </div>
                  </div>

                  {!channel.configured ? (
                    <p className='notificationsChannelText'>
                      {t(
                        'Как только канал включат на сервере, здесь появится кнопка подключения.',
                        'Once the channel is enabled on the server, a connect button will appear here.'
                      )}
                    </p>
                  ) : channel.linked ? (
                    <>
                      <div className='notificationsChannelToggleRow'>
                        <span className='notificationsChannelToggleText'>
                          {t('Присылать напоминания сюда', 'Send reminders here')}
                        </span>
                        <label className='notificationsSwitch'>
                          <input
                            type='checkbox'
                            checked={channel.notificationsEnabled}
                            disabled={Boolean(busy)}
                            aria-label={t(`Присылать напоминания в ${title}`, `Send reminders to ${title}`)}
                            onChange={event => handleToggleChannel(channel, event.target.checked)}
                          />
                          <span className='notificationsSwitchTrack' aria-hidden='true' />
                        </label>
                      </div>
                      <div className='notificationsChannelActions'>
                        <button
                          type='button'
                          className='notificationsChannelButton notificationsChannelButton--ghost'
                          onClick={() => handleUnlink(channel)}
                          disabled={Boolean(busy)}
                        >
                          {isBusy && busy.startsWith('unlink:') ? t('Отвязываем…', 'Disconnecting…') : t('Отвязать', 'Disconnect')}
                        </button>
                      </div>
                    </>
                  ) : linkCode ? (
                    <>
                      <p className='notificationsChannelText'>
                        {t(
                          'Откройте бота по ссылке — подключение произойдёт автоматически. Если бот не открылся, отправьте ему код.',
                          'Open the bot via the link — the connection will happen automatically. If the bot did not open, send it the code.'
                        )}
                      </p>
                      <p className='notificationsChannelCode' aria-label={t(`Код подключения ${linkCode.code}`, `Connection code ${linkCode.code}`)}>
                        {linkCode.code}
                      </p>
                      <div className='notificationsChannelActions'>
                        <a
                          className='notificationsChannelButton notificationsChannelButton--primary'
                          href={linkCode.deepLink}
                          target='_blank'
                          rel='noopener noreferrer'
                        >
                          {t('Открыть ', 'Open ')}{title}
                        </a>
                        <button
                          type='button'
                          className='notificationsChannelButton notificationsChannelButton--secondary'
                          onClick={() => handleCheck(channel)}
                          disabled={Boolean(busy)}
                        >
                          {isBusy && busy.startsWith('check:') ? t('Проверяем…', 'Checking…') : t('Проверить подключение', 'Check connection')}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className='notificationsChannelActions'>
                      <button
                        type='button'
                        className='notificationsChannelButton notificationsChannelButton--primary'
                        onClick={() => handleConnect(channel)}
                        disabled={Boolean(busy)}
                      >
                        {isBusy && busy.startsWith('link:') ? t('Получаем код…', 'Getting code…') : t('Подключить', 'Connect')}
                      </button>
                    </div>
                  )}

                  {status && (
                    <p className='notificationsChannelMessage' role='status'>{status}</p>
                  )}
                  {error && (
                    <p className='notificationsChannelMessage notificationsChannelMessage--error' role='alert'>
                      {error}
                    </p>
                  )}
                </li>
              )
            })}

            <li className={`notificationsChannel${emailEnabled ? ' is-linked' : ''}`}>
              <div className='notificationsChannelHead'>
                <span className='notificationsChannelIcon' aria-hidden='true'>
                  <img src={mailIcon} alt='' />
                </span>
                <div className='notificationsChannelHeading'>
                  <h3>{t('Почта', 'Email')}</h3>
                  <p className='notificationsChannelState'>
                    {emailKnown
                      ? emailEnabled
                        ? t(
                            `Письма включены${user.email ? ` · ${user.email}` : ''}`,
                            `Emails on${user.email ? ` · ${user.email}` : ''}`
                          )
                        : t('Письма о растениях отключены', 'Plant emails are off')
                      : t('Проверяем настройки почты…', 'Checking email settings…')}
                  </p>
                </div>
              </div>
              <p className='notificationsChannelText'>
                {t(
                  'Редкие письма о растениях и новостях «Лейки». Отписаться можно в один клик в любом письме.',
                  'Occasional emails about plants and Watered news. You can unsubscribe in one click from any email.'
                )}
              </p>
              <div className='notificationsChannelToggleRow'>
                <span className='notificationsChannelToggleText'>{t('Получать письма', 'Receive emails')}</span>
                <label className='notificationsSwitch'>
                  <input
                    type='checkbox'
                    checked={emailEnabled}
                    disabled={!emailKnown || emailBusy}
                    aria-label={t('Получать письма о растениях', 'Receive plant emails')}
                    onChange={event => handleEmailToggle(event.target.checked)}
                  />
                  <span className='notificationsSwitchTrack' aria-hidden='true' />
                </label>
              </div>
              {emailMessage && (
                <p
                  className={`notificationsChannelMessage notificationsChannelMessage--${emailMessage.tone}`}
                  role={emailMessage.tone === 'error' ? 'alert' : 'status'}
                >
                  {emailMessage.text}
                </p>
              )}
            </li>
          </ul>
        )}

        <div className='notificationsSheetActions'>
          <button
            type='button'
            className='notificationsSheetDone'
            onClick={onClose}
          >
            {t('Готово', 'Done')}
          </button>
        </div>
      </section>
    </div>
  )
}

export default NotificationChannelsDialog
