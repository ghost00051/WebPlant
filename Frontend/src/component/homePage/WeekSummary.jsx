import CalendarIcon from '../../assets/CalendarIcon.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import { pluralRu } from '../../utils/weekSummary.js'
import { t } from '../../i18n/ui.js'

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
]

function pluralEn (count, one, many) {
  return Math.abs(Number(count)) === 1 ? one : many
}

function countLabel (count, ruForms, one, many) {
  return t(pluralRu(count, ruForms), pluralEn(count, one, many))
}

function weekDateLabelEn (summary) {
  const start = summary?.window?.start
  const end = summary?.window?.end
  if (!(start instanceof Date) || !(end instanceof Date)) return summary?.dateLabel || ''
  return `${EN_MONTHS[start.getMonth()]} ${start.getDate()} – ${EN_MONTHS[end.getMonth()]} ${end.getDate()}`
}

function weekExtraTextEn (summary) {
  const parts = []
  if (summary.sprays > 0) {
    parts.push(`${summary.sprays} ${pluralEn(summary.sprays, 'spraying', 'sprayings')}`)
  }
  if (summary.other > 0) {
    parts.push(`${summary.other} ${pluralEn(summary.other, 'other care', 'other care')}`)
  }
  return parts.length ? `Also this week: ${parts.join(' and ')}` : ''
}

function weekSummaryTextEn (summary) {
  return [
    `${summary.waterings} ${pluralEn(summary.waterings, 'watering', 'waterings')}`,
    `${summary.feedings} ${pluralEn(summary.feedings, 'feeding', 'feedings')}`,
    `${summary.inspections} ${pluralEn(summary.inspections, 'inspection', 'inspections')}`
  ].join(' · ')
}

function WeekSummary ({ summary, loading, error }) {
  const hasPlan = Boolean(summary && summary.total > 0)
  const stats = summary
    ? [
        {
          id: 'waterings',
          value: summary.waterings,
          label: countLabel(
            summary.waterings,
            ['полив', 'полива', 'поливов'],
            'watering',
            'waterings'
          )
        },
        {
          id: 'feedings',
          value: summary.feedings,
          label: countLabel(
            summary.feedings,
            ['подкормка', 'подкормки', 'подкормок'],
            'feeding',
            'feedings'
          )
        },
        {
          id: 'inspections',
          value: summary.inspections,
          label: countLabel(
            summary.inspections,
            ['осмотр', 'осмотра', 'осмотров'],
            'inspection',
            'inspections'
          )
        }
      ]
    : []

  const summaryLabel = summary
    ? t(summary.summaryText, weekSummaryTextEn(summary))
    : ''

  return (
    <section className='weekSummaryCard' aria-labelledby='weekSummaryTitle' aria-busy={loading || undefined}>
      <header className='weekSummaryHeader'>
        <div>
          <h2 id='weekSummaryTitle'>{t('На неделю', 'This week')}</h2>
          {summary?.dateLabel && (
            <p className='weekSummaryDates'>
              {t(summary.dateLabel, weekDateLabelEn(summary))}
            </p>
          )}
        </div>
        <ThemedIcon className='weekSummaryIcon' src={CalendarIcon} alt='' />
      </header>

      {loading ? (
        <p className='weekSummaryStatus' role='status'>{t('Считаем неделю…', 'Calculating your week…')}</p>
      ) : error ? (
        <p className='weekSummaryStatus' role='status'>
          {t(
            'Не удалось посчитать задачи. Обновите страницу.',
            'Couldn’t calculate the tasks. Refresh the page.'
          )}
        </p>
      ) : hasPlan ? (
        <>
          <ul
            className='weekSummaryStats'
            aria-label={summaryLabel}
          >
            {stats.map(item => (
              <li key={item.id} className='weekSummaryStat'>
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </li>
            ))}
          </ul>
          {summary.extraText && (
            <p className='weekSummaryExtra'>
              {t(summary.extraText, weekExtraTextEn(summary))}
            </p>
          )}
        </>
      ) : (
        <p className='weekSummaryStatus'>
          {t(
            'Планов нет — просто наблюдайте за растениями и проверяйте грунт.',
            'No plans — just keep an eye on your plants and check the soil.'
          )}
        </p>
      )}
    </section>
  )
}

export default WeekSummary
