import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import PlantPhoto from '../PlantPhoto/PlantPhoto'
import { buildPlantDaySheetTitle } from '../../utils/plantDayTasks.js'
import { t } from '../../i18n/ui.js'

const EN_CARE_TITLES = {
  fertilize: 'Feeding',
  spray: 'Spraying',
  leaf_clean: 'Leaf wiping',
  rotate: 'Rotate toward light',
  pest_check: 'Pest check',
  humidity_support: 'Air humidity'
}

const EN_TASK_DESCRIPTIONS = {
  'Растение ждёт полива сегодня': 'The plant needs water today',
  'Полив не был отмечен': 'Watering wasn’t marked',
  'Нужно указать средство и дозировку': 'Specify the product and dosage',
  'Отметьте, когда выполните': 'Mark it when you complete it'
}

const taskTitle = task =>
  task.kind === 'water'
    ? t(task.title, 'Watering')
    : t(task.title, EN_CARE_TITLES[task.actionCode] ?? task.title)

const taskDescription = task =>
  t(task.description, EN_TASK_DESCRIPTIONS[task.description] ?? task.description)

function PlantDaySheet ({
  open,
  plant,
  iso = '',
  photoUrl,
  tasks = [],
  waterBusy = false,
  busyKey = '',
  notice = '',
  onClose,
  onWater,
  onWaterLater,
  onMarkCare,
  onOpenCareSheet
}) {
  const closeRef = useRef(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined

    const previouslyFocused = document.activeElement
    const bodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current?.()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus?.())

    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = bodyOverflow
      previouslyFocused?.focus?.()
    }
  }, [open])

  if (!open || !plant) return null

  const name = plant.name || t('Растение', 'Plant')
  const title = t(
    buildPlantDaySheetTitle(plant),
    `Care: ${(plant.name || '').trim() || 'Plant'}`
  )
  const hasTasks = Array.isArray(tasks) && tasks.length > 0
  const careBusyId = busyKey

  return (
    <div
      className='plantDaySheetOverlay'
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section
        className='plantDaySheet'
        role='dialog'
        aria-modal='true'
        aria-labelledby='plantDaySheetTitle'
        aria-describedby='plantDaySheetSubtitle'
      >
        <header className='plantDaySheetHeader'>
          <div className='plantDaySheetHeading'>
            {photoUrl ? (
              <PlantPhoto src={photoUrl} alt={name} />
            ) : (
              <span className='plantDaySheetPhotoFallback' aria-hidden='true' />
            )}
            <div>
              <p className='plantDaySheetEyebrow'>{t('Задачи на сегодня', 'Tasks for today')}</p>
              <h2 id='plantDaySheetTitle'>{title}</h2>
              <p id='plantDaySheetSubtitle' className='plantDaySheetSubtitle'>
                {t(
                  'Полив и уход в одном списке — отмечайте в один тап.',
                  'Watering and care in one list — mark them in a single tap.'
                )}
              </p>
            </div>
          </div>
          <button
            type='button'
            ref={closeRef}
            className='plantDaySheetClose'
            onClick={onClose}
            aria-label={t('Закрыть задачи растения', 'Close plant tasks')}
          >
            <span aria-hidden='true'>×</span>
          </button>
        </header>

        {hasTasks ? (
          <ul className='plantDaySheetTasks' aria-label={t(`Задачи: ${name}`, `Tasks: ${name}`)}>
            {tasks.map(task => {
              const isWater = task.kind === 'water'
              const careId = `${plant.id}:${task.actionCode}:${iso}`
              const busy = isWater ? waterBusy : careBusyId === careId
              const disabled = isWater ? waterBusy : Boolean(busyKey)

              return (
                <li key={`${task.kind}-${task.actionCode}-${task.scheduledFor || iso}`} className='plantDayTask'>
                  <div className='plantDayTaskText'>
                    <p className='plantDayTaskTitle'>{taskTitle(task)}</p>
                    <p className='plantDayTaskDescription'>{taskDescription(task)}</p>
                  </div>
                  <button
                    type='button'
                    className='plantDayTaskAction'
                    onClick={() => {
                      if (isWater) {
                        if (task.scheduledFor) onWaterLater(plant.id, task.scheduledFor)
                        else onWater(plant.id)
                        return
                      }
                      if (task.actionCode === 'fertilize') {
                        onOpenCareSheet(plant.id, 'fertilize')
                        return
                      }
                      onMarkCare(task)
                    }}
                    disabled={disabled}
                    aria-busy={busy || undefined}
                  >
                    {busy
                      ? t('Отмечаем…', 'Marking…')
                      : isWater
                        ? task.scheduledFor
                          ? t('Полил(а) позже', 'Watered it later')
                          : t('Полить', 'Water')
                        : task.actionCode === 'fertilize'
                          ? t('Записать', 'Log')
                          : t('Отметить', 'Mark as done')}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className='plantDaySheetEmpty' role='status'>
            {t(
              'На сегодня задач нет. Можно добавить уход вручную.',
              'No tasks for today. You can add care manually.'
            )}
          </p>
        )}

        {notice && (
          <p className='plantDaySheetNotice' role='status' aria-live='polite'>
            {notice}
          </p>
        )}

        <div className='plantDaySheetFooter'>
          <button
            type='button'
            className='plantDaySheetMore'
            onClick={() => onOpenCareSheet(plant.id, 'leaf_clean')}
          >
            {t('Другой уход', 'Other care')}
          </button>
          <Link to='/my-plants' className='plantDaySheetLink'>
            {t('Открыть растение', 'Open plant')}
          </Link>
        </div>
      </section>
    </div>
  )
}

export default PlantDaySheet
