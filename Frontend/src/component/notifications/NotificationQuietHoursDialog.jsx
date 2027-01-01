import { useEffect, useRef, useState } from 'react'
import { isTimeValue, validateQuietHours } from '../../utils/notificationsExtraApi.js'
import { t } from '../../i18n/ui.js'

const HALF_HOUR_OPTIONS = (() => {
  const options = []
  for (let hour = 0; hour < 24; hour += 1) {
    for (const minutes of ['00', '30']) {
      const value = `${String(hour).padStart(2, '0')}:${minutes}`
      options.push(value)
    }
  }
  return options
})()

function NotificationQuietHoursDialog({ quietHours, timezone, saving, onSave, onClose }) {
  const [enabled, setEnabled] = useState(Boolean(quietHours?.enabled))
  const [start, setStart] = useState(isTimeValue(quietHours?.start) ? quietHours.start : '22:00')
  const [end, setEnd] = useState(isTimeValue(quietHours?.end) ? quietHours.end : '08:00')
  const [status, setStatus] = useState(null)
  const dialogRef = useRef(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector('button, select, input')?.focus?.()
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

  const submit = async () => {
    const next = { enabled, start, end }
    const validation = validateQuietHours(next)
    if (validation) {
      setStatus({ tone: 'error', text: validation })
      return
    }
    setStatus({ tone: 'info', text: t('Сохраняю…', 'Saving…') })
    const result = await onSave(next)
    setStatus({ tone: result?.tone || 'success', text: result?.text || t('Сохранено.', 'Saved.') })
  }

  const preview = enabled ? `${start}–${end}` : ''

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
        aria-labelledby='notificationQuietHoursTitle'
      >
        <header className='notificationsSheetHeader'>
          <h2 id='notificationQuietHoursTitle'>{t('Тихие часы', 'Quiet hours')}</h2>
          <button
            type='button'
            className='notificationsSheetClose'
            onClick={onClose}
            aria-label={t('Закрыть настройку тихих часов', 'Close quiet hours settings')}
          >
            ×
          </button>
        </header>

        <p className='notificationsSheetText'>
          {t(
            'В это время не приходят push и сообщения в мессенджеры. Уведомления в приложении сохранятся и будут ждать вас здесь.',
            "During this time, push notifications and messenger messages won't be delivered. In-app notifications will be saved and wait for you here."
          )}
        </p>

        <div className='notificationsQuietToggle'>
          <label className='notificationsSwitch'>
            <input
              type='checkbox'
              checked={enabled}
              disabled={saving}
              aria-label={t('Включить тихие часы', 'Enable quiet hours')}
              onChange={event => {
                setEnabled(event.target.checked)
                setStatus(null)
              }}
            />
            <span className='notificationsSwitchTrack' aria-hidden='true' />
          </label>
          <div className='notificationsQuietToggleText'>
            <p>{enabled ? t('Тихие часы включены', 'Quiet hours are on') : t('Тихие часы выключены', 'Quiet hours are off')}</p>
            <span>{enabled ? t(`Доставка не раньше ${end}`, `Delivery no earlier than ${end}`) : t('Доставка в любое время', 'Delivery at any time')}</span>
          </div>
        </div>

        <div className='notificationsQuietFields'>
          <label className='notificationsQuietField'>
            <span>{t('Начало', 'Start')}</span>
            <select
              value={start}
              onChange={event => {
                setStart(event.target.value)
                setStatus(null)
              }}
              disabled={!enabled || saving}
            >
              {HALF_HOUR_OPTIONS.map(value => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className='notificationsQuietField'>
            <span>{t('Конец', 'End')}</span>
            <select
              value={end}
              onChange={event => {
                setEnd(event.target.value)
                setStatus(null)
              }}
              disabled={!enabled || saving}
            >
              {HALF_HOUR_OPTIONS.map(value => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>

        {preview && (
          <p className='notificationsQuietPreview'>
            {t('Окно доставки: ', 'Delivery window: ')}{preview}
            {timezone ? ` · ${timezone}` : ''}
          </p>
        )}

        {status && (
          <p
            className={`notificationsSheetStatus notificationsSheetStatus--${status.tone}`}
            role={status.tone === 'error' ? 'alert' : 'status'}
          >
            {status.text}
          </p>
        )}

        <div className='notificationsSheetActions'>
          <button
            type='button'
            className='notificationsSheetPrimary'
            onClick={submit}
            disabled={saving}
          >
            {saving ? t('Сохраняю…', 'Saving…') : t('Сохранить', 'Save')}
          </button>
          <button
            type='button'
            className='notificationsSheetSecondary'
            onClick={onClose}
          >
            {t('Закрыть', 'Close')}
          </button>
        </div>
      </section>
    </div>
  )
}

export default NotificationQuietHoursDialog
