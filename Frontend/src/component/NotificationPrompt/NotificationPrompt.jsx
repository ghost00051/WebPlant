import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  isIOS,
  isStandalone,
  markPushPromptAnswered,
  requestPermission,
  setPushDisabledOnThisDevice,
  subscribeToPush
} from '../../utils/pushNotifications.js'
import {
  OVERLAY_IDS,
  OVERLAY_PRIORITIES,
  getActiveOverlay,
  requestOverlay,
  subscribeOverlays
} from '../../utils/overlayQueue.js'
import './NotificationPrompt.css'
import './dark-theme.css'
import dropletIcon from '../../assets/droplet.svg'
import alertIcon from '../../assets/alert-triangle.svg'
import appIcon from '../../assets/AppIcon.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import { t } from '../../i18n/ui.js'

const PROMPT_FALLBACK_DELAY_MS = 30000
const USER_ACTION_EVENTS = ['click', 'keydown', 'scroll', 'touchstart']

function NotificationPrompt({ onClose }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [armed, setArmed] = useState(false)
  const needsIOSInstall = isIOS() && !isStandalone()

  const dialogRef = useRef(null)
  const primaryButtonRef = useRef(null)
  const secondaryButtonRef = useRef(null)
  const previouslyFocusedRef = useRef(null)
  const onCloseRef = useRef(onClose)

  const activeOverlay = useSyncExternalStore(
    subscribeOverlays,
    getActiveOverlay,
    () => null
  )

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    let cancelled = false
    let fallbackTimer = null

    const arm = () => {
      if (cancelled) return
      setArmed(true)
      cleanup()
    }

    const cleanup = () => {
      if (fallbackTimer) {
        window.clearTimeout(fallbackTimer)
        fallbackTimer = null
      }
      for (const eventName of USER_ACTION_EVENTS) {
        window.removeEventListener(eventName, arm)
      }
    }

    for (const eventName of USER_ACTION_EVENTS) {
      window.addEventListener(eventName, arm, { passive: true })
    }
    fallbackTimer = window.setTimeout(arm, PROMPT_FALLBACK_DELAY_MS)

    return () => {
      cancelled = true
      cleanup()
    }
  }, [])

  useEffect(() => {
    if (!armed) return undefined
    return requestOverlay(OVERLAY_IDS.push, OVERLAY_PRIORITIES.push)
  }, [armed])

  const visible = armed && activeOverlay === OVERLAY_IDS.push

  useEffect(() => {
    if (!visible) return undefined

    previouslyFocusedRef.current = document.activeElement

    const dialogNode = dialogRef.current
    if (dialogNode && typeof dialogNode.focus === 'function') dialogNode.focus()

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        markPushPromptAnswered('declined')
        onCloseRef.current()
        return
      }

      if (event.key !== 'Tab' || !dialogRef.current) return

      const focusable = Array.from(
        dialogRef.current.querySelectorAll('button:not([disabled])')
      )
      if (focusable.length === 0) return

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      const previous = previouslyFocusedRef.current
      if (previous && typeof previous.focus === 'function' && previous.isConnected) {
        previous.focus()
      }
    }
  }, [visible])

  const handleAccept = async () => {
    if (needsIOSInstall) return

    setLoading(true)
    setError('')
    try {
      if (Notification.permission === 'denied') {
        setError(
          t(
            'Уведомления заблокированы в настройках браузера. Разрешите их для этого сайта и попробуйте снова.',
            'Notifications are blocked in your browser settings. Allow them for this site and try again.'
          )
        )
        return
      }

      const granted = await requestPermission()
      if (!granted) {

        setError(
          t(
            'Разрешение не получено. Разрешите уведомления в настройках браузера и нажмите «Включить» ещё раз.',
            'Permission not granted. Allow notifications in your browser settings and tap "Enable" again.'
          )
        )
        return
      }

      setPushDisabledOnThisDevice(false)
      await subscribeToPush()
      markPushPromptAnswered('accepted')
      onClose()
    } catch (err) {

      console.error('❌ Ошибка подписки:', err)
      setError(
        err.message || t(
          'Не удалось включить уведомления. Проверьте подключение и попробуйте ещё раз.',
          'Could not enable notifications. Check your connection and try again.'
        )
      )
    } finally {
      setLoading(false)
    }
  }

  const handleDecline = () => {
    markPushPromptAnswered('declined')
    onClose()
  }

  if (!visible) return null

  return (
    <div className='notification-prompt-overlay' data-overlay='push'>
      <div
        className='notification-prompt'
        ref={dialogRef}
        role='dialog'
        aria-modal='true'
        aria-labelledby='notification-prompt-title'
        aria-describedby='notification-prompt-description'
        tabIndex={-1}
      >
        <div className='godOfNotifications'>
          <div className='notification-prompt-icon'>
            <ThemedIcon src={appIcon} alt='' />
          </div>
          {needsIOSInstall ? (
            <>
              <h2 id='notification-prompt-title'>{t('Уведомления на iPhone и iPad', 'Notifications on iPhone and iPad')}</h2>
              <p className='notification-prompt-text' id='notification-prompt-description'>
                {t(
                  'Сначала добавьте «Лейку» на экран «Домой»: в Safari нажмите «Поделиться» → «На экран Домой», затем откройте приложение с иконки. Push-уведомления доступны начиная с iOS/iPadOS 16.4.',
                  'First, add Watered to your Home Screen: in Safari tap Share → Add to Home Screen, then open the app from its icon. Push notifications are available starting with iOS/iPadOS 16.4.'
                )}
              </p>
            </>
          ) : (
            <>
              <h2 id='notification-prompt-title'>{t('«Лейка» хочет отправлять вам уведомления', 'Watered wants to send you notifications')}</h2>
              <p className='notification-prompt-text' id='notification-prompt-description'>
                {t(
                  'Уведомления помогают не забыть о поливе: напомним в нужный момент и предупредим, если растение пересохло.',
                  "Notifications help you remember to water: we'll remind you at the right time and warn you if a plant dries out."
                )}
              </p>
              <div>
                <div className='whetToWater'>
                  <img src={dropletIcon} alt={t('когда полить', 'when to water')} />
                  <p>{t('Напомним, когда пора полить', "We'll remind you when it's time to water")}</p>
                </div>
                <div className='driedOut'>
                  <img src={alertIcon} alt={t('предупреждение', 'warning')} />
                  <p>{t('Предупредим, если почва пересохнет', "We'll warn you if the soil dries out")}</p>
                </div>
              </div>
            </>
          )}
          {error && (
            <p className='notification-prompt-error' role='alert'>
              {error}
            </p>
          )}
        </div>
        <div className='notification-prompt-buttons'>
          <button
            type='button'
            className='notification-prompt-btn-secondary'
            onClick={handleDecline}
            disabled={loading}
            ref={secondaryButtonRef}
          >
            {needsIOSInstall ? t('Понятно', 'Got it') : t('Не сейчас', 'Not now')}
          </button>
          {!needsIOSInstall && <div className='line'></div>}
          {!needsIOSInstall && (
            <button
              type='button'
              className='notification-prompt-btn-primary'
              onClick={handleAccept}
              disabled={loading}
              aria-busy={loading}
              ref={primaryButtonRef}
            >
              {loading ? t('Подключение...', 'Connecting...') : t('Включить', 'Enable')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default NotificationPrompt
