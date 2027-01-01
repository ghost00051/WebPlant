import droplets from '../../assets/droplets.svg'
import { t } from '../../i18n/ui.js'

function DaySummary ({ title, summaryText, hint, busy, disabled, onWaterAll }) {
  return (
    <section
      className='daySummary'
      aria-labelledby='homeDaySummaryTitle'
      aria-busy={busy || undefined}
    >
      <span className='daySummaryIcon' aria-hidden='true'>
        <img src={droplets} alt='' />
      </span>
      <div className='daySummaryText'>
        <h2 id='homeDaySummaryTitle'>{title}</h2>
        <p>{summaryText}</p>
        {hint && <p className='daySummaryHint'>{hint}</p>}
      </div>
      <button
        type='button'
        className='daySummaryButton'
        onClick={onWaterAll}
        disabled={busy || disabled}
        aria-busy={busy || undefined}
        aria-label={
          busy
            ? t('Отмечаем полив', 'Marking as watered')
            : t('Полить все растения из сводки дня', 'Water all plants in the day summary')
        }
      >
        {busy ? t('Поливаем…', 'Watering…') : t('Полить', 'Water')}
      </button>
    </section>
  )
}

export default DaySummary
