import { Link } from 'react-router-dom'
import PlantPhoto from '../PlantPhoto/PlantPhoto'
import droplets from '../../assets/droplets.svg'
import { t } from '../../i18n/ui.js'

function pluralEn (count, one, many) {
  return Math.abs(Number(count)) === 1 ? one : many
}

function MissedWateringCard ({
  plant,
  dueLabel,
  scheduledFor,
  daysLate,
  photoUrl,
  busy,
  skipping,
  onWaterLater,
  onSkip
}) {
  const name = plant?.name || t('Растение', 'Plant')
  const question = dueLabel
    ? t(
        `Полив ${dueLabel} не отмечен — он ещё нужен?`,
        `Watering on ${dueLabel} wasn’t marked — is it still needed?`
      )
    : t(
        'Полив не отмечен — он ещё нужен?',
        'Watering wasn’t marked — is it still needed?'
      )
  const lateBadge = t(
    `Просрочен на ${daysLate} ${daysLate === 1 ? 'день' : daysLate < 5 ? 'дня' : 'дней'}`,
    `Overdue by ${daysLate} ${pluralEn(daysLate, 'day', 'days')}`
  )

  return (
    <article className='missedCard'>
      <Link
        to='/my-plants'
        className='missedCardLink'
        aria-label={t(`Открыть «${name}» в списке растений`, `Open “${name}” in the plant list`)}
      >
        {photoUrl ? (
          <PlantPhoto src={photoUrl} alt={name} />
        ) : (
          <span className='missedCardPhotoFallback' aria-hidden='true' />
        )}
        <span className='missedCardText'>
          <span className='missedCardName'>{name}</span>
          <span className='missedCardQuestion'>{question}</span>
          {daysLate > 0 && (
            <span className='missedCardBadge'>
              <img src={droplets} alt='' />
              {lateBadge}
            </span>
          )}
        </span>
      </Link>
      <div className='missedCardActions'>
        <button
          type='button'
          className='missedCardWaterLater'
          onClick={() => onWaterLater(plant.id, scheduledFor)}
          disabled={busy || skipping}
          aria-busy={busy || undefined}
          aria-label={t(
            `Отметить, что «${name}» полит позже графика`,
            `Mark “${name}” as watered later than scheduled`
          )}
        >
          {busy ? t('Отмечаем…', 'Marking…') : t('Полил(а) позже', 'Watered it later')}
        </button>
        <button
          type='button'
          className='missedCardSkip'
          onClick={() => onSkip?.(plant.id)}
          disabled={busy || skipping}
          aria-busy={skipping || undefined}
          aria-label={t(
            `Отказаться от пропущенного полива растения «${name}»`,
            `Dismiss the missed watering for “${name}”`
          )}
          title={t(
            'Полив не нужен — перенести следующий по графику',
            'No watering needed — move the next one to the schedule'
          )}
        >
          {skipping ? t('Пропускаем…', 'Skipping…') : t('Не нужен', 'Not needed')}
        </button>
      </div>
    </article>
  )
}

export default MissedWateringCard
