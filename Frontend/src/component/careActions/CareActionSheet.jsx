import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { API_URL } from '../../utils/api.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { CARE_ACTION_CODES } from '../../utils/careEvents.js'
import {
  ALL_PLANTS_VALUE,
  OTHER_CARE_ACTIONS,
  PRODUCT_SUGGESTIONS,
  buildCareActionPayload,
  buildPerformedAt,
  careActionTargetPlantIds,
  careActionTabs,
  careDateValue,
  recentProductsFromLatest
} from '../../utils/careActionForm.js'
import './careActions.css'
import './dark-theme.css'
import { t } from '../../i18n/ui.js'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function mergeSuggestions(recentProducts) {
  const seen = new Set()
  const result = []
  for (const name of [...recentProducts, ...PRODUCT_SUGGESTIONS]) {
    const key = name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(name)
  }
  return result
}

function CareActionSheet({
  open,
  plantId = null,
  plants = null,
  initialAction = 'fertilize',
  notificationId = null,
  onClose,
  onSaved
}) {
  const navigate = useNavigate()
  const [loadedPlants, setLoadedPlants] = useState(null)
  const [plantsLoading, setPlantsLoading] = useState(false)
  const [plantsError, setPlantsError] = useState('')
  const [plantsRetry, setPlantsRetry] = useState(0)
  const [recentProducts, setRecentProducts] = useState([])
  const [selectedPlantId, setSelectedPlantId] = useState('')
  const [tab, setTab] = useState('fertilize')
  const [otherCode, setOtherCode] = useState('leaf_clean')
  const [product, setProduct] = useState('')
  const [dose, setDose] = useState('')
  const [note, setNote] = useState('')
  const [methodBottle, setMethodBottle] = useState(false)
  const [dateValue, setDateValue] = useState(() => careDateValue(new Date()))
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const sheetRef = useRef(null)
  const plantSelectRef = useRef(null)
  const onCloseRef = useRef(onClose)
  const isSavingRef = useRef(false)
  const wasOpenRef = useRef(false)
  const [completedPlantIds, setCompletedPlantIds] = useState(() => new Set())

  const effectivePlants = Array.isArray(plants) ? plants : loadedPlants

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    isSavingRef.current = isSaving
  }, [isSaving])

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false
      return
    }
    if (wasOpenRef.current) return
    wasOpenRef.current = true

    const requested = CARE_ACTION_CODES.includes(initialAction) ? initialAction : 'fertilize'
    setTab(requested === 'fertilize' || requested === 'spray' ? requested : 'other')
    setOtherCode(requested === 'fertilize' || requested === 'spray' ? 'leaf_clean' : requested)
    setProduct('')
    setDose('')
    setNote('')
    setMethodBottle(false)
    setDateValue(careDateValue(new Date()))
    setError('')
    setIsSaving(false)
    setRecentProducts([])
    setCompletedPlantIds(new Set())
    setSelectedPlantId(plantId !== null && plantId !== undefined ? String(plantId) : '')
  }, [open, initialAction, plantId])

  useEffect(() => {
    if (!open || Array.isArray(plants)) return undefined
    let cancelled = false

    const run = async () => {
      setPlantsLoading(true)
      setPlantsError('')
      try {
        const response = await fetchWithTimeout(`${API_URL}/plants`, {
          method: 'GET',
          credentials: 'include'
        })
        if (response.status === 401) {
          navigate('/login', { replace: true })
          return
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const data = await response.json().catch(() => ({}))
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.items)
            ? data.items
            : null
        if (!list) throw new Error(t('Сервер вернул некорректный список растений', 'The server returned an invalid plant list'))
        if (!cancelled) setLoadedPlants(list)
      } catch (loadError) {
        if (cancelled) return
        console.warn('Не удалось загрузить растения для отметки ухода:', loadError)
        setPlantsError(t('Не удалось загрузить растения. Попробуйте ещё раз.', 'Could not load plants. Try again.'))
      } finally {
        if (!cancelled) setPlantsLoading(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [open, plants, plantsRetry, navigate])

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false

    const run = async () => {
      try {
        const response = await fetchWithTimeout(`${API_URL}/plants/care-actions/latest`, {
          method: 'GET',
          credentials: 'include'
        })
        if (!response.ok) return
        const data = await response.json().catch(() => ({}))
        if (!cancelled) setRecentProducts(recentProductsFromLatest(data?.items))
      } catch (latestError) {
        console.warn('Не удалось загрузить последние средства ухода:', latestError)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [open])

  const suggestions = useMemo(
    () => mergeSuggestions(recentProducts),
    [recentProducts]
  )

  const availablePlants = useMemo(
    () => (Array.isArray(effectivePlants) ? effectivePlants : []),
    [effectivePlants]
  )

  const activePlantSelection = useMemo(() => {
    const hasPlant = id => availablePlants.some(item => String(item?.id) === id)
    if (selectedPlantId === ALL_PLANTS_VALUE && availablePlants.length > 1) {
      return ALL_PLANTS_VALUE
    }
    if (selectedPlantId && hasPlant(selectedPlantId)) return selectedPlantId
    const requestedId = plantId !== null && plantId !== undefined ? String(plantId) : ''
    if (requestedId && hasPlant(requestedId)) return requestedId
    return availablePlants.length > 0 ? String(availablePlants[0]?.id ?? '') : ''
  }, [availablePlants, plantId, selectedPlantId])

  useEffect(() => {
    if (!open) return undefined

    const previouslyFocused = document.activeElement
    const container = sheetRef.current
    const bodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const getFocusable = () =>
      Array.from(container?.querySelectorAll(FOCUSABLE_SELECTOR) ?? [])
        .filter(element => element.offsetParent !== null)

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!isSavingRef.current) onCloseRef.current?.()
        return
      }
      if (event.key !== 'Tab') return

      const items = getFocusable()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const frame = window.requestAnimationFrame(() => {
      const target = plantSelectRef.current ?? getFocusable()[0]
      target?.focus?.()
    })

    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = bodyOverflow
      previouslyFocused?.focus?.()
    }
  }, [open])

  const handleClose = useCallback(() => {
    if (isSavingRef.current) return
    onCloseRef.current?.()
  }, [])

  const handleSubmit = async event => {
    event.preventDefault()
    if (isSaving) return

    const actionCode = tab === 'other' ? otherCode : tab
    const selectedTargets = careActionTargetPlantIds(activePlantSelection, availablePlants)
    const targets = selectedTargets.filter(id => !completedPlantIds.has(id))

    if (!targets.length) {
      setError(t('Все выбранные растения уже отмечены', 'All selected plants are already marked'))
      return
    }

    const performedAt = buildPerformedAt(dateValue)
    const payloads = []
    for (const targetId of targets) {
      const result = buildCareActionPayload({
        actionCode,
        plantId: targetId,
        product,
        dose,
        note,
        method: methodBottle ? 'spray_bottle' : null,
        performedAt,
        notificationId
      })

      if (!result.ok) {
        setError(result.error)
        return
      }
      payloads.push(result.value)
    }

    setError('')
    setIsSaving(true)
    try {
      const results = await Promise.allSettled(payloads.map(async payload => {
        const response = await fetchWithTimeout(
          `${API_URL}/plants/${payload.plant_id}/care-actions`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(payload)
          }
        )

        if (response.status === 401) {
          const unauthorized = new Error('unauthorized')
          unauthorized.status = 401
          throw unauthorized
        }

        const data = await response.json().catch(() => ({}))
        if (!response.ok) {
          if (response.status === 404 || response.status === 501) {
            throw new Error(t('Отметка ухода пока недоступна. Попробуйте позже.', 'Care logging is not available yet. Try again later.'))
          }
          throw new Error(data.message || t(`Не удалось сохранить уход: HTTP ${response.status}`, `Could not save care: HTTP ${response.status}`))
        }

        return data?.item ?? data?.value ?? null
      }))

      if (results.some(result =>
        result.status === 'rejected' && result.reason?.status === 401
      )) {
        navigate('/login', { replace: true })
        return
      }

      const saved = []
      const savedPlantIds = []
      const failed = []
      results.forEach((result, index) => {
        const plantId = payloads[index].plant_id
        const plant = availablePlants.find(item => Number(item?.id) === plantId)
        if (result.status === 'fulfilled') {
          saved.push(result.value)
          savedPlantIds.push(plantId)
          return
        }
        failed.push({
          name: plant?.name || t(`Растение #${plantId}`, `Plant #${plantId}`),
          message: result.reason?.message || t('Не удалось сохранить уход', 'Could not save care')
        })
      })

      if (savedPlantIds.length) {
        setCompletedPlantIds(previous => {
          const next = new Set(previous)
          for (const plantId of savedPlantIds) next.add(plantId)
          return next
        })
      }

      if (saved.length) {
        onSaved?.(saved.length === 1 ? saved[0] : saved)
      }

      if (!failed.length) {
        onCloseRef.current?.()
        return
      }

      if (payloads.length === 1) {
        setError(failed[0].message)
        return
      }

      const names = failed.map(item => item.name).join(', ')
      const prefix = saved.length ? t(`Отмечено: ${saved.length}. `, `Marked: ${saved.length}. `) : ''
      setError(t(`${prefix}Не удалось отметить: ${names}.`, `${prefix}Could not mark: ${names}.`))
    } catch (saveError) {
      console.error('Ошибка отметки ухода:', saveError)
      setError(saveError.message || t('Не удалось сохранить уход. Проверьте подключение.', 'Could not save care. Check your connection.'))
    } finally {
      setIsSaving(false)
    }
  }

  const pendingTargetCount = careActionTargetPlantIds(
    activePlantSelection,
    availablePlants
  ).filter(id => !completedPlantIds.has(id)).length
  const submitLabel = pendingTargetCount > 1
    ? t(`Отметить все (${pendingTargetCount})`, `Mark all (${pendingTargetCount})`)
    : t('Отметить', 'Mark')

  if (!open) return null

  const title = tab === 'fertilize'
    ? t('Чем подкармливала', 'What did you fertilize with')
    : t('Чем опрыскивали', 'What did you spray with')
  const showProductFields = tab !== 'other'
  const plantsBusy = plantsLoading ||
    (!Array.isArray(plants) && loadedPlants === null && !plantsError)

  return (
    <div
      className='careSheetOverlay'
      onMouseDown={event => {
        if (event.target === event.currentTarget) handleClose()
      }}
    >
      <section
        className='careSheet'
        ref={sheetRef}
        role='dialog'
        aria-modal='true'
        aria-labelledby='careSheetTitle'
        aria-busy={isSaving || plantsBusy || undefined}
      >
        <header className='careSheetHeader'>
          <div className='careSheetHeading'>
            <h2 id='careSheetTitle'>{t('Отметить уход', 'Log care')}</h2>
            <p>{t('Запишем уход в историю растения — напоминания обновятся.', 'We will add the care to the plant history — reminders will be updated.')}</p>
          </div>
          <button
            type='button'
            className='careSheetClose'
            onClick={handleClose}
            disabled={isSaving}
            aria-label={t('Закрыть', 'Close')}
          >
            ×
          </button>
        </header>

        {plantsBusy && (
          <p className='careSheetStatus' role='status'>{t('Загружаем растения…', 'Loading plants…')}</p>
        )}

        {!plantsBusy && plantsError && (
          <div className='careSheetStatus' role='alert'>
            <p>{plantsError}</p>
            <button type='button' onClick={() => setPlantsRetry(value => value + 1)}>
              {t('Повторить', 'Retry')}
            </button>
          </div>
        )}

        {!plantsBusy && !plantsError && availablePlants.length === 0 && (
          <div className='careSheetEmpty'>
            <p>{t('Сначала добавьте растение', 'First add a plant')}</p>
            <Link to='/add-plant' onClick={handleClose}>{t('Добавить растение', 'Add a plant')}</Link>
          </div>
        )}

        {!plantsBusy && !plantsError && availablePlants.length > 0 && (
          <form className='careSheetForm' onSubmit={handleSubmit} noValidate>
            <label className='careSheetField'>
              {t('Растение', 'Plant')}
              <select
                ref={plantSelectRef}
                value={activePlantSelection}
                onChange={event => setSelectedPlantId(event.target.value)}
                disabled={isSaving}
                required
              >
                {availablePlants.length > 1 && !notificationId && (
                  <option value={ALL_PLANTS_VALUE}>
                    {t(`Все растения (${availablePlants.length})`, `All plants (${availablePlants.length})`)}
                  </option>
                )}
                {availablePlants.map(item => (
                  <option key={item?.id} value={item?.id}>
                    {item?.name || t(`Растение #${item?.id}`, `Plant #${item?.id}`)}
                  </option>
                ))}
              </select>
            </label>

            <div className='careSheetTabs' role='tablist' aria-label={t('Тип ухода', 'Care type')}>
              {careActionTabs.map(item => (
                <button
                  key={item.id}
                  type='button'
                  role='tab'
                  aria-selected={tab === item.id}
                  className={tab === item.id ? 'is-active' : ''}
                  onClick={() => setTab(item.id)}
                  disabled={isSaving}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'other' && (
              <label className='careSheetField'>
                {t('Вид ухода', 'Care type')}
                <select
                  value={otherCode}
                  onChange={event => setOtherCode(event.target.value)}
                  disabled={isSaving}
                >
                  {OTHER_CARE_ACTIONS.map(action => (
                    <option key={action.code} value={action.code}>{action.label}</option>
                  ))}
                </select>
              </label>
            )}

            {showProductFields && (
              <>
                <label className='careSheetField'>
                  {title}
                  <input
                    type='text'
                    maxLength={160}
                    value={product}
                    onChange={event => setProduct(event.target.value)}
                    placeholder={t('Например, Покон', 'For example, Pokon')}
                    disabled={isSaving}
                  />
                </label>

                <div className='careSheetChips' role='group' aria-label={t('Популярные средства', 'Popular products')}>
                  {suggestions.map(name => (
                    <button
                      key={name}
                      type='button'
                      className={product === name ? 'is-active' : ''}
                      onClick={() => setProduct(name)}
                      disabled={isSaving}
                    >
                      {name}
                    </button>
                  ))}
                </div>

                <label className='careSheetField'>
                  {t('Дозировка', 'Dosage')}
                  <input
                    type='text'
                    maxLength={120}
                    value={dose}
                    onChange={event => setDose(event.target.value)}
                    placeholder={t('Например, 1 колпачок на 1 л', 'For example, 1 cap per 1 L')}
                    disabled={isSaving}
                  />
                </label>
              </>
            )}

            {tab === 'spray' && (
              <label className='careSheetCheckbox'>
                <input
                  type='checkbox'
                  checked={methodBottle}
                  onChange={event => setMethodBottle(event.target.checked)}
                  disabled={isSaving}
                />
                {t('Из пульверизатора', 'From a spray bottle')}
              </label>
            )}

            <label className='careSheetField'>
              {t('Заметка', 'Note')}
              <textarea
                rows={3}
                maxLength={500}
                value={note}
                onChange={event => setNote(event.target.value)}
                placeholder={t('Например, обработала нижнюю сторону листьев', 'For example, treated the underside of the leaves')}
                disabled={isSaving}
              />
            </label>

            <label className='careSheetField'>
              {t('Дата ухода', 'Care date')}
              <input
                type='date'
                value={dateValue}
                max={careDateValue(new Date())}
                onChange={event => setDateValue(event.target.value)}
                disabled={isSaving}
              />
            </label>

            {error && <p className='careSheetError' role='alert'>{error}</p>}

            <div className='careSheetActions'>
              <button type='button' onClick={handleClose} disabled={isSaving}>
                {t('Отмена', 'Cancel')}
              </button>
              <button type='submit' className='careSheetSubmit' disabled={isSaving}>
                {isSaving ? t('Сохраняем…', 'Saving…') : submitLabel}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  )
}

export default CareActionSheet
