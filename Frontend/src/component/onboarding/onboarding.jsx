import { Link } from 'react-router-dom'
import checkIcon from '../../assets/check.svg'
import './onboarding.css'
import './dark-theme.css'
import { t } from '../../i18n/ui.js'

function stepStatusLabel(step) {
  if (step.status === 'done') return t('Готово', 'Done')
  if (step.status === 'current') return t('Сейчас', 'Now')
  if (step.status === 'unavailable') return t('Недоступно', 'Unavailable')
  return t('Дальше', 'Next')
}

function intervalDaysLabel(days) {
  const value = Number(days)
  return t(
    `Полив раз в ${days} дней`,
    value === 1 ? 'Water every 1 day' : `Water every ${days} days`
  )
}

function QuickAddPlantCard({ plant, busy, disabled, onCreate }) {
  return (
    <li className='onboardingPlantItem'>
      <button
        type='button'
        className={`onboardingPlantCard${busy ? ' is-busy' : ''}`}
        onClick={() => onCreate(plant)}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-label={t(
          `Добавить «${plant.name}» — полив раз в ${plant.intervalDays} дней`,
          `Add ${plant.name} — ${intervalDaysLabel(plant.intervalDays).toLowerCase()}`
        )}
      >
        <span className='onboardingPlantPhoto' aria-hidden='true'>
          {plant.image ? (
            <img src={plant.image} alt='' loading='lazy' decoding='async' />
          ) : (
            <span className='onboardingPlantPhotoFallback'>🌱</span>
          )}
        </span>
        <span className='onboardingPlantName'>{plant.name}</span>
        <span className='onboardingPlantMeta'>
          {plant.intervalLabel || intervalDaysLabel(plant.intervalDays)}
        </span>
        <span className='onboardingPlantCta'>
          {busy ? t('Добавляем…', 'Adding…') : t('+ Добавить', '+ Add')}
        </span>
      </button>
    </li>
  )
}

export function FirstPlantQuickAdd({ plants, creatingSlug, error, onCreate }) {
  const items = Array.isArray(plants) ? plants : []
  const isCreating = Boolean(creatingSlug)

  return (
    <section className='onboardingQuickAdd' aria-labelledby='onboardingQuickAddTitle'>
      <div className='onboardingQuickAddHeader'>
        <p className='onboardingEyebrow'>{t('Первый шаг', 'First step')}</p>
        <h2 id='onboardingQuickAddTitle'>{t('Добавьте первое растение за 2 тапа', 'Add your first plant in 2 taps')}</h2>
        <p className='onboardingLead'>
          {t(
            'Выберите популярное растение — интервал полива и расписание настроятся сами. Один тап на карточку сразу создаёт растение.',
            'Pick a popular plant — the watering interval and schedule will be set automatically. One tap on a card creates the plant instantly.'
          )}
        </p>
      </div>

      {error && (
        <p className='onboardingError' role='alert'>
          {error}
        </p>
      )}

      {items.length > 0 ? (
        <ul className='onboardingPlantGrid' aria-label={t('Популярные растения', 'Popular plants')}>
          {items.map(plant => (
            <QuickAddPlantCard
              key={plant.slug}
              plant={plant}
              busy={creatingSlug === plant.slug}
              disabled={isCreating}
              onCreate={onCreate}
            />
          ))}
        </ul>
      ) : (
        <p className='onboardingLead' role='status'>
          {t(
            'Подборка популярных растений недоступна. Добавьте растение вручную.',
            'Popular plant suggestions are unavailable. Add a plant manually.'
          )}
        </p>
      )}

      <div className='onboardingQuickAddFooter'>
        <span>{t('Нужно другое растение или есть фото?', 'Need another plant or have a photo?')}</span>
        <Link to='/add-plant' className='onboardingManualLink'>
          {t('Добавить вручную', 'Add manually')}
        </Link>
      </div>
    </section>
  )
}

export function OnboardingChecklist({ checklist, onAction, onDismiss, notice = '' }) {
  if (!checklist || !Array.isArray(checklist.steps)) return null

  return (
    <section className='onboardingChecklist' aria-labelledby='onboardingChecklistTitle'>
      <div className='onboardingChecklistHeader'>
        <div className='onboardingChecklistHeading'>
          <p className='onboardingEyebrow'>{t('Первый цикл ухода', 'Your first care cycle')}</p>
          <h2 id='onboardingChecklistTitle'>{t('Растение, напоминание, первый полив', 'Plant, reminder, first watering')}</h2>
          <p className='onboardingChecklistProgress'>
            {t(
              `Готово ${checklist.completedCount} из ${checklist.totalCount} шагов`,
              `Completed ${checklist.completedCount} of ${checklist.totalCount} steps`
            )}
          </p>
        </div>
        {typeof onDismiss === 'function' && (
          <button
            type='button'
            className='onboardingChecklistDismiss'
            onClick={onDismiss}
            aria-label={t('Скрыть чек-лист первого цикла', 'Hide first-cycle checklist')}
          >
            <span aria-hidden='true'>×</span>
          </button>
        )}
      </div>

      <ol className='onboardingChecklistSteps'>
        {checklist.steps.map((step, index) => (
          <li
            key={step.id}
            className={`onboardingStep is-${step.status}`}
            aria-current={step.status === 'current' ? 'step' : undefined}
          >
            <span className='onboardingStepMark' aria-hidden='true'>
              {step.status === 'done' ? (
                <img src={checkIcon} alt='' />
              ) : (
                index + 1
              )}
            </span>
            <span className='onboardingStepBody'>
              <span className='onboardingStepTitle'>{step.title}</span>
              {step.description && (
                <span className='onboardingStepDescription'>{step.description}</span>
              )}
            </span>
            <span className='onboardingStepSide'>
              <span className='onboardingStepStatus'>{stepStatusLabel(step)}</span>
              {step.action && typeof onAction === 'function' && (
                <button
                  type='button'
                  className='onboardingStepAction'
                  onClick={() => onAction(step.action.type)}
                >
                  {step.action.label}
                </button>
              )}
            </span>
          </li>
        ))}
      </ol>

      {notice && (
        <p className='onboardingNotice' role='status'>
          {notice}
        </p>
      )}
    </section>
  )
}

export default FirstPlantQuickAdd
