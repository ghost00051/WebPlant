import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './MultiAddPlants.css'
import check from '../../assets/check.svg'
import { API_URL } from '../../utils/api.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { reminderWeekdaysForInterval } from '../../utils/date.js'
import { guidePlants } from '../../utils/plantConditions.js'
import { resolveMultiAddSelection } from '../../utils/multiAddSelection.js'
import { trackEvent } from '../../utils/productEvents.js'
import {
    clearWantedPlants,
    matchWantedPlantsWithGuide,
    normalizeWantedPlant,
    removeWantedPlants
} from '../../utils/gardenHandoff.js'
import { t } from '../../i18n/ui.js'

const PLURAL_FORMS = ['растение', 'растения', 'растений']
const DEFAULT_WANTED_INTERVAL_DAYS = 7

function plural(count, forms) {
    const value = Math.abs(Number(count))
    if (!Number.isFinite(value)) return forms[2]
    const mod10 = value % 10
    const mod100 = value % 100
    if (mod10 === 1 && mod100 !== 11) return forms[0]
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
    return forms[2]
}

function plantsWord(count) {
    const value = Math.abs(Number(count))
    return t(plural(count, PLURAL_FORMS), value === 1 ? 'plant' : 'plants')
}

function daysWordEn(days) {
    return Math.abs(Number(days)) === 1 ? 'day' : 'days'
}

function daysLabel(days) {
    const value = Math.abs(Number(days))
    if (!Number.isFinite(value)) return 'дней'
    const mod10 = value % 10
    const mod100 = value % 100
    if (mod10 === 1 && mod100 !== 11) return 'день'
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня'
    return 'дней'
}

function wantedIntervalDays(plant) {
    const days = Number(plant?.intervalDays)
    if (Number.isInteger(days) && days >= 1 && days <= 365) return days
    return DEFAULT_WANTED_INTERVAL_DAYS
}

async function createPlantRecord({ name, species, intervalDays }) {
    const safeDays = wantedIntervalDays({ intervalDays })
    const response = await fetchWithTimeout(`${API_URL}/plants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
            name,
            species: species || '',
            watering_interval_days: safeDays,
            watering_time_of_day: 'morning',
            notify_morning: true,
            notify_day_before: false,
            reminder_weekdays: reminderWeekdaysForInterval(safeDays)
        })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
        throw new Error(data?.message || `HTTP ${response.status}`)
    }
    return data
}

async function createPlantFromGuide(plant) {
    return createPlantRecord({
        name: plant.name,
        species: plant.species,
        intervalDays: plant.intervalDays
    })
}

function sameWantedPlant(left, right) {
    const a = normalizeWantedPlant(left)
    const b = normalizeWantedPlant(right)
    if (!a || !b) return false
    return a.name === b.name && a.species === b.species
}

function MultiAddDialog({ onClose, wantedPlants = [] }) {
    const navigate = useNavigate()
    const plants = useMemo(() => guidePlants(), [])
    const [handoff] = useState(() => matchWantedPlantsWithGuide(wantedPlants, plants))
    const [selected, setSelected] = useState(handoff.matchedSlugs)
    const [unmatched, setUnmatched] = useState(handoff.unmatched)
    const [unmatchedBusyName, setUnmatchedBusyName] = useState('')
    const [unmatchedError, setUnmatchedError] = useState('')
    const [unmatchedNotice, setUnmatchedNotice] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [progress, setProgress] = useState({ done: 0, total: 0 })
    const [failures, setFailures] = useState([])
    const [submitError, setSubmitError] = useState('')
    const dialogRef = useRef(null)
    const previousFocusRef = useRef(null)
    const closeButtonRef = useRef(null)

    useEffect(() => {
        previousFocusRef.current = typeof document === 'undefined' ? null : document.activeElement
        const frame = window.requestAnimationFrame(() => {
            closeButtonRef.current?.focus({ preventScroll: true })
        })
        return () => window.cancelAnimationFrame(frame)
    }, [])

    const handleClose = useCallback(() => {
        if (isSubmitting) return
        const previous = previousFocusRef.current
        previousFocusRef.current = null
        onClose?.()
        if (previous && typeof previous.focus === 'function') {
            window.requestAnimationFrame(() => previous.focus({ preventScroll: true }))
        }
    }, [isSubmitting, onClose])

    useEffect(() => {
        const handleKeyDown = event => {
            if (event.key === 'Escape') {
                event.preventDefault()
                handleClose()
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [handleClose])

    const togglePlant = slug => {
        setSubmitError('')
        setFailures([])
        setSelected(current =>
            current.includes(slug)
                ? current.filter(value => value !== slug)
                : [...current, slug]
        )
    }

    const handleAddUnmatched = async plant => {
        if (isSubmitting || unmatchedBusyName) return
        setUnmatchedBusyName(plant.name)
        setUnmatchedError('')
        setUnmatchedNotice('')

        try {
            await createPlantRecord({
                name: plant.name,
                species: plant.species,
                intervalDays: plant.intervalDays
            })
            setUnmatched(current => current.filter(item => !sameWantedPlant(item, plant)))
            removeWantedPlants([plant])
            setUnmatchedNotice(t(`«${plant.name}» добавлено в ваш сад`, `“${plant.name}” has been added to your garden`))
            trackEvent('plant_created', {
                hasPhoto: false,
                hasSpecies: Boolean(plant.species),
                intervalDays: wantedIntervalDays(plant),
                bulkCount: 0
            })
        } catch (error) {
            console.error('Ошибка добавления растения из общего сада:', error)
            setUnmatchedError(
                t(`Не удалось добавить «${plant.name}». Проверьте подключение и попробуйте ещё раз.`, `Could not add “${plant.name}”. Check your connection and try again.`)
            )
        } finally {
            setUnmatchedBusyName('')
        }
    }

    const handleSubmit = async () => {
        if (isSubmitting || !selected.length) return

        const { chosen, matchedBySlug } = resolveMultiAddSelection({
            plants,
            matched: handoff.matched,
            selected
        })
        setIsSubmitting(true)
        setSubmitError('')
        setFailures([])
        setProgress({ done: 0, total: chosen.length })

        const failed = []
        const createdWanted = []
        let created = 0

        for (const plant of chosen) {
            try {
                await createPlantFromGuide(plant)
                created += 1
                const matchedEntry = matchedBySlug.get(plant.slug)
                if (matchedEntry) createdWanted.push(matchedEntry.wanted)
            } catch (error) {
                console.error('Ошибка добавления растения из справочника:', error)
                failed.push(plant.name)
            }
            setProgress(current => ({ ...current, done: current.done + 1 }))
        }

        setIsSubmitting(false)

        if (!created) {
            setFailures(failed)
            setSubmitError(t('Не удалось добавить растения. Проверьте подключение и попробуйте ещё раз.', 'Could not add the plants. Check your connection and try again.'))
            return
        }

        if (unmatched.length === 0 && failed.length === 0) {
            clearWantedPlants()
        } else {
            removeWantedPlants(createdWanted)
        }

        trackEvent('plant_created', {
            hasPhoto: false,
            hasSpecies: true,
            intervalDays: chosen[0]?.intervalDays ?? 0,
            bulkCount: created
        })

        onClose?.()
        navigate('/my-plants', {
            replace: true,
            state: { addedPlants: created, addedPlantsFailed: failed }
        })
    }

    const total = selected.length
    const progressLabel = isSubmitting
        ? t(
            `Добавляем ${Math.min(progress.done + 1, progress.total)} из ${progress.total}…`,
            `Adding ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
        )
        : ''

    return (
        <div
            className='multiAddOverlay'
            onMouseDown={event => {
                if (event.target === event.currentTarget) handleClose()
            }}
        >
            <section
                className='multiAddDialog'
                role='dialog'
                aria-modal='true'
                aria-labelledby='multiAddTitle'
                aria-describedby='multiAddDescription'
                ref={dialogRef}
                tabIndex={-1}
            >
                <header className='multiAddHeader'>
                    <div>
                        <h2 id='multiAddTitle'>{t('Добавить сразу несколько', 'Add several at once')}</h2>
                        <p id='multiAddDescription'>
                            {t('Отметьте растения из справочника — интервал полива подставим готовый, потом его можно поправить в карточке.', 'Select plants from the guide — we will fill in a ready watering interval, and you can adjust it later in the plant card.')}
                        </p>
                    </div>
                    <button
                        type='button'
                        ref={closeButtonRef}
                        className='multiAddClose'
                        onClick={handleClose}
                        disabled={isSubmitting}
                        aria-label={t('Закрыть добавление нескольких растений', 'Close multi-add')}
                    >
                        ×
                    </button>
                </header>

                {handoff.matched.length > 0 && (
                    <p className='multiAddProgress' role='status'>
                        {t('Из общего сада уже отмечено:', 'Already selected from the shared garden:')}{' '}
                        {handoff.matched.map(entry => entry.plant.name).join(', ')}.{' '}
                        {t('Проверьте выбор и нажмите «Добавить».', 'Check your selection and press “Add”.')}
                    </p>
                )}

                <ul className='multiAddList' aria-label={t('Растения из справочника', 'Plants from the guide')}>
                    {plants.map(plant => {
                        const isSelected = selected.includes(plant.slug)
                        return (
                            <li key={plant.slug}>
                                <label className={`multiAddItem ${isSelected ? 'isSelected' : ''}`}>
                                    <input
                                        type='checkbox'
                                        checked={isSelected}
                                        disabled={isSubmitting}
                                        onChange={() => togglePlant(plant.slug)}
                                    />
                                    <span className='multiAddItemText'>
                                        <span className='multiAddItemName'>{plant.name}</span>
                                        <span className='multiAddItemLatin'>{plant.latin}</span>
                                        <span className='multiAddItemInterval'>
                                            {plant.intervalLabel || t(`полив каждые ${plant.intervalDays} дн.`, `watering every ${plant.intervalDays} ${daysWordEn(plant.intervalDays)}`)}
                                        </span>
                                    </span>
                                    <span className='multiAddItemCheck' aria-hidden='true'>
                                        <img src={check} alt='' />
                                    </span>
                                </label>
                            </li>
                        )
                    })}
                </ul>

                {unmatched.length > 0 && (
                    <section className='multiAddHandoff' aria-label={t('Растения из общего сада', 'Plants from the shared garden')}>
                        <p className='multiAddProgress'>
                            <strong>{t('Из общего сада.', 'From the shared garden.')}</strong>{' '}
                            {t('Этих растений нет в справочнике — добавим с названием и интервалом из общего сада.', 'These plants are not in the guide — we will add them with the name and interval from the shared garden.')}
                        </p>
                        <ul className='multiAddList'>
                            {unmatched.map((plant, index) => (
                                <li key={`${plant.name}-${plant.species}-${index}`}>
                                    <div className='multiAddItem'>
                                        <span className='multiAddItemText'>
                                            <span className='multiAddItemName'>{plant.name}</span>
                                            {plant.species && (
                                                <span className='multiAddItemLatin'>{plant.species}</span>
                                            )}
                                            <span className='multiAddItemInterval'>
                                                {plant.intervalDays
                                                    ? t(`полив каждые ${plant.intervalDays} ${daysLabel(plant.intervalDays)}`, `watering every ${plant.intervalDays} ${daysWordEn(plant.intervalDays)}`)
                                                    : t('интервал по умолчанию — раз в 7 дней', 'default interval — once every 7 days')}
                                            </span>
                                        </span>
                                        <button
                                            type='button'
                                            className='multiAddSubmit'
                                            onClick={() => handleAddUnmatched(plant)}
                                            disabled={isSubmitting || Boolean(unmatchedBusyName)}
                                        >
                                            {unmatchedBusyName === plant.name ? t('Добавляем…', 'Adding…') : t('Добавить', 'Add')}
                                        </button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                        {unmatchedNotice && (
                            <p className='multiAddProgress' role='status' aria-live='polite'>
                                {unmatchedNotice}
                            </p>
                        )}
                        {unmatchedError && (
                            <p className='multiAddError' role='alert'>{unmatchedError}</p>
                        )}
                    </section>
                )}

                {isSubmitting && (
                    <p className='multiAddProgress' role='status' aria-live='polite'>{progressLabel}</p>
                )}
                {submitError && <p className='multiAddError' role='alert'>{submitError}</p>}
                {failures.length > 0 && (
                    <p className='multiAddError'>
                        {t('Не добавлены:', 'Not added:')} {failures.join(', ')}. {t('Попробуйте добавить их отдельно.', 'Try adding them separately.')}
                    </p>
                )}

                <footer className='multiAddActions'>
                    <p className='multiAddCount'>
                        {total > 0
                            ? t(`Выбрано: ${total} ${plantsWord(total)}`, `Selected: ${total} ${plantsWord(total)}`)
                            : t('Пока ничего не выбрано', 'Nothing selected yet')}
                    </p>
                    <div>
                        <button
                            type='button'
                            className='multiAddCancel'
                            onClick={handleClose}
                            disabled={isSubmitting}
                        >
                            {t('Отмена', 'Cancel')}
                        </button>
                        <button
                            type='button'
                            className='multiAddSubmit'
                            onClick={handleSubmit}
                            disabled={isSubmitting || total === 0}
                        >
                            {isSubmitting
                                ? t('Добавляем…', 'Adding…')
                                : total > 0
                                    ? t(`Добавить ${total} ${plantsWord(total)}`, `Add ${total} ${plantsWord(total)}`)
                                    : t('Добавить', 'Add')}
                        </button>
                    </div>
                </footer>
            </section>
        </div>
    )
}

function MultiAddPlants({ open, onClose, wantedPlants = [] }) {
    if (!open) return null
    return <MultiAddDialog onClose={onClose} wantedPlants={wantedPlants} />
}

export default MultiAddPlants
