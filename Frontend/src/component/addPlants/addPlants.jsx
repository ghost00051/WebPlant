import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import './addPlants.css'
import './dark-theme.css'
import camera from '../../assets/camera.svg'
import leaf from '../../assets/leaf.svg'
import sparkles from '../../assets/sparkles.svg'
import plus from '../../assets/plus.svg'
import minus from '../../assets/minus.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import WateringAdviceDialog from '../wateringAdvice/WateringAdviceDialog.jsx'
import { API_URL } from '../../utils/api.js'
import { describeAiRequestError, fetchWithTimeout } from '../../utils/aiRequest.js'
import { trackEvent } from '../../utils/productEvents.js'
import { saveFirstPlantPending } from '../../utils/onboarding.js'
import { PLANTS } from '../../data/plants.js'
import {
    POPULAR_SPECIES_LIMIT,
    mapPopularSpecies
} from '../../utils/popularSpecies.js'
import {
    reminderWeekdaysForInterval,
    upcomingWateringDays,
    weekdayRestrictionApplies
} from '../../utils/date.js'
import {
    LIGHT_OPTIONS,
    ROOM_SUGGESTIONS,
    buildConditionsMetadata,
    clampIntervalDays,
    conditionsSummary,
    normalizeLight,
    normalizeRoom,
    resolveAddPlantPrefill
} from '../../utils/plantConditions.js'
import {
    isFeatureUnavailable,
    suggestSpeciesFromPhoto
} from '../../utils/plantsExtraApi.js'
import { t } from '../../i18n/ui.js'

const MAX_PHOTOS = 2
const DRAFT_STORAGE_KEY = 'webplant-add-plant-draft'
const DRAFT_TTL_MS = 12 * 60 * 60 * 1000
const ROOM_SUGGESTIONS_ID = 'plantRoomSuggestions'

function getSessionStorage() {
    try {
        return typeof window === 'undefined' ? null : window.sessionStorage
    } catch {
        return null
    }
}

function readDraft() {
    const storage = getSessionStorage()
    if (!storage) return null
    try {
        const raw = storage.getItem(DRAFT_STORAGE_KEY)
        if (!raw) return null
        const draft = JSON.parse(raw)
        if (!draft || typeof draft !== 'object') return null
        if (Number.isFinite(draft.savedAt) && Date.now() - draft.savedAt > DRAFT_TTL_MS) {
            storage.removeItem(DRAFT_STORAGE_KEY)
            return null
        }
        return draft
    } catch {
        return null
    }
}

function writeDraft(draft) {
    const storage = getSessionStorage()
    if (!storage) return
    try {
        storage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ ...draft, savedAt: Date.now() }))
    } catch {
        return
    }
}

function clearDraft() {
    const storage = getSessionStorage()
    if (!storage) return
    try {
        storage.removeItem(DRAFT_STORAGE_KEY)
    } catch {
        return
    }
}

const PRESETS = [
    { id: 'daily', label: 'Каждый день', labelEn: 'Every day', days: 1 },
    { id: '3days', label: 'Раз в 3 дня', labelEn: 'Every 3 days', days: 3 },
    { id: 'week', label: 'Раз в неделю', labelEn: 'Once a week', days: 7 },
    { id: '2weeks', label: 'Раз в 2 недели', labelEn: 'Every 2 weeks', days: 14 },
]

const WATERING = [
    { id: 'morning', label: 'Утро', labelEn: 'Morning' },
    { id: 'day', label: 'День', labelEn: 'Day' },
    { id: 'evening', label: 'Вечер', labelEn: 'Evening' },
]

const WEEKDAY = [
    { id: 1, label: 'Пн', labelEn: 'Mon' },
    { id: 2, label: 'Вт', labelEn: 'Tue' },
    { id: 3, label: 'Ср', labelEn: 'Wed' },
    { id: 4, label: 'Чт', labelEn: 'Thu' },
    { id: 5, label: 'Пт', labelEn: 'Fri' },
    { id: 6, label: 'Сб', labelEn: 'Sat' },
    { id: 0, label: 'Вс', labelEn: 'Sun' },
]

const getReminderWeekdays = (intervalDays, startDate = new Date()) =>
    reminderWeekdaysForInterval(intervalDays, startDate)

const WEEKDAY_LABELS = new Map(WEEKDAY.map(day => [day.id, day.label]))
const WEEKDAY_LABELS_EN = new Map(WEEKDAY.map(day => [day.id, day.labelEn]))

const formatPreviewDate = date =>
    `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`

function pluralDays(count) {
    const value = Math.abs(Number(count))
    if (!Number.isFinite(value)) return 'дней'
    const mod10 = value % 10
    const mod100 = value % 100
    if (mod10 === 1 && mod100 !== 11) return 'день'
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня'
    return 'дней'
}

function everyDaysLabel(intervalDays) {
    const value = Number(intervalDays)
    if (!Number.isInteger(value) || value < 1) return t('каждый день', 'every day')
    if (value === 1) return t('каждый день', 'every day')
    return t(`каждые ${value} ${pluralDays(value)}`, `every ${value} days`)
}

function wateringLabel(timeOfDay) {
    const option = WATERING.find(item => item.id === timeOfDay)
    return option ? t(option.label, option.labelEn) : ''
}

function intervalPresetFor(intervalDays) {
    return PRESETS.find(preset => preset.days === intervalDays)?.id || 'custom'
}

function AddPlants() {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const [queryPrefill] = useState(() => resolveAddPlantPrefill(searchParams))
    const hasQueryPrefill = Boolean(
        queryPrefill.matchedGuide ||
        queryPrefill.name ||
        queryPrefill.species ||
        Number.isInteger(queryPrefill.intervalDays)
    )
    const [initialDraft] = useState(() => (hasQueryPrefill ? null : readDraft()))
    const prefilledDays = (() => {
        const restored = Number(initialDraft?.days)
        if (Number.isInteger(restored) && restored >= 1 && restored <= 365) return restored
        if (Number.isInteger(queryPrefill.intervalDays)) return queryPrefill.intervalDays
        return 7
    })()
    const [previews, setPreviews] = useState([])
    const filesRef = useRef([])
    const urlsRef = useRef([])
    const timeoutRef = useRef(null)
    const nameInputRef = useRef(null)
    const intervalEditorRef = useRef(null)
    const [saveCompleted, setSaveCompleted] = useState(false)

    const [step, setStep] = useState(1)
    const [leaving, setLeaving] = useState(null)
    const [days, setDays] = useState(prefilledDays)
    const [selectedPreset, setSelectedPreset] = useState(() => {
        if (PRESETS.some(preset => preset.id === initialDraft?.selectedPreset)) {
            return initialDraft.selectedPreset
        }
        return intervalPresetFor(prefilledDays)
    })
    const [selectedWatering, setSelectedWatering] = useState(() =>
        WATERING.some(option => option.id === initialDraft?.selectedWatering)
            ? initialDraft.selectedWatering
            : 'morning'
    )
    const [selectedDays, setSelectedDays] = useState(() => {
        if (Array.isArray(initialDraft?.selectedDays)) {
            return initialDraft.selectedDays.filter(id => Number.isInteger(id) && id >= 0 && id <= 6)
        }
        return getReminderWeekdays(prefilledDays)
    })
    const [notifyMorning, setNotifyMorning] = useState(() =>
        typeof initialDraft?.notifyMorning === 'boolean' ? initialDraft.notifyMorning : true
    )
    const [notifyDayBefore, setNotifyDayBefore] = useState(() =>
        typeof initialDraft?.notifyDayBefore === 'boolean' ? initialDraft.notifyDayBefore : false
    )
    const [justWatered, setJustWatered] = useState(() =>
        typeof initialDraft?.justWatered === 'boolean' ? initialDraft.justWatered : true
    )
    const [name, setName] = useState(() => {
        if (typeof initialDraft?.name === 'string' && initialDraft.name) return initialDraft.name
        return queryPrefill.name.slice(0, 255)
    })
    const [species, setSpecies] = useState(() => {
        if (typeof initialDraft?.species === 'string' && initialDraft.species) return initialDraft.species
        return queryPrefill.species
    })
    const [room, setRoom] = useState(() => {
        if (typeof initialDraft?.room === 'string') return initialDraft.room
        return queryPrefill.room
    })
    const [light, setLight] = useState(() => {
        if (typeof initialDraft?.light === 'string' && normalizeLight(initialDraft.light)) {
            return normalizeLight(initialDraft.light)
        }
        return queryPrefill.light
    })
    const [draftRestored, setDraftRestored] = useState(Boolean(initialDraft))
    const [nameError, setNameError] = useState('')
    const [isSuggestingSpecies, setIsSuggestingSpecies] = useState(false)
    const [speciesSuggestionError, setSpeciesSuggestionError] = useState('')
    const [popularSpecies, setPopularSpecies] = useState(() =>
        mapPopularSpecies([], { plants: PLANTS })
    )
    const [popularSpeciesLoading, setPopularSpeciesLoading] = useState(true)
    const [isWateringDialogOpen, setIsWateringDialogOpen] = useState(false)
    const [wateringAnswers, setWateringAnswers] = useState([])
    const [isAskingWateringTime, setIsAskingWateringTime] = useState(false)
    const [isWateringTimeDialogOpen, setIsWateringTimeDialogOpen] = useState(false)
    const [wateringTimeAdvice, setWateringTimeAdvice] = useState(null)
    const [wateringTimeAdviceError, setWateringTimeAdviceError] = useState('')
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState('')

    const [autoInterval, setAutoInterval] = useState(null)
    const [autoIntervalState, setAutoIntervalState] = useState('idle')
    const intervalTouchedRef = useRef(hasQueryPrefill || Boolean(initialDraft))
    const adviceRequestRef = useRef('')

    const [photoSpeciesState, setPhotoSpeciesState] = useState('idle')
    const [photoSpeciesSuggestions, setPhotoSpeciesSuggestions] = useState([])
    const photoSpeciesAvailableRef = useRef(true)
    const photoSpeciesSignatureRef = useRef('')

    const [toast, setToast] = useState(null)
    const [toastLeaving, setToastLeaving] = useState(false)
    const toastTimerRef = useRef(null)
    const navigateTimerRef = useRef(null)
    const wateringMessagesEndRef = useRef(null)

    const closeToast = () => {
        if (toastLeaving) return
        setToastLeaving(true)
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
        toastTimerRef.current = setTimeout(() => {
            setToast(null)
            setToastLeaving(false)
        }, 250)
    }

    const toggleDay = (id) => {
        setSelectedDays(prev =>
            prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]
        )
    }

    const applyIntervalDays = useCallback((value, { automatic = false } = {}) => {
        const interval = clampIntervalDays(value)
        setDays(interval)
        setSelectedDays(getReminderWeekdays(interval))
        setSelectedPreset(intervalPresetFor(interval))
        intervalTouchedRef.current = !automatic
    }, [])

    const setManualInterval = (value) => {
        applyIntervalDays(value)
        setAutoIntervalState(current => current === 'applied' ? 'ready' : current)
    }

    const dec = () => {
        setManualInterval(Math.max(1, days - 1))
    }

    const inc = () => {
        setManualInterval(Math.min(365, days + 1))
    }

    const focusIntervalEditor = () => {
        const node = intervalEditorRef.current
        if (!node) return
        node.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        node.focus?.({ preventScroll: true })
    }

    const canRestrictWeekdays = weekdayRestrictionApplies(days)
    const weekdayPreview = canRestrictWeekdays ? [] : upcomingWateringDays(days, new Date(), 4)
    const previewWeekdays = new Set(weekdayPreview.map(item => item.weekday))

    const currentRoom = normalizeRoom(room)
    const currentLight = normalizeLight(light)
    const conditionsLabel = conditionsSummary(currentRoom, currentLight)

    const draftHasContent =
        Boolean(name.trim()) ||
        Boolean(species.trim()) ||
        Boolean(currentRoom) ||
        Boolean(currentLight) ||
        !justWatered ||
        days !== 7 ||
        selectedPreset !== 'custom' ||
        selectedWatering !== 'morning' ||
        !notifyMorning ||
        notifyDayBefore ||
        selectedDays.join(',') !== getReminderWeekdays(days).join(',')

    const goToStep = (next) => {
        setLeaving(step)
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        timeoutRef.current = setTimeout(() => {
            setStep(next)
            setLeaving(null)
            window.scrollTo({ top: 0, behavior: 'smooth' })
        }, 350)
    }

    const validateName = () => {
        if (!name.trim()) return t('Введите название растения', 'Enter a plant name')
        if (name.trim().length > 255) return t('Название должно содержать не более 255 символов', 'The name must be no more than 255 characters')
        return ''
    }

    const focusNameInput = () => {
        setStep(1)
        window.setTimeout(() => {
            const input = nameInputRef.current
            if (!input) return
            input.focus()
            input.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
        }, 80)
    }

    const goNextFromStep1 = () => {
        const message = validateName()
        if (message) {
            setNameError(message)
            setSubmitError('')
            focusNameInput()
            return
        }
        setNameError('')
        setSubmitError('')
        void requestAutoInterval()
        goToStep(2)
    }

    const backToIntervalStep = () => {
        void requestAutoInterval()
        goToStep(2)
    }

    const adviceSignature = [
        name.trim().toLowerCase(),
        species.trim().toLowerCase(),
        currentRoom.toLowerCase(),
        currentLight
    ].join('|')

    const requestAutoInterval = async () => {
        if (!name.trim()) return
        if (adviceRequestRef.current === adviceSignature) return
        adviceRequestRef.current = adviceSignature
        setAutoIntervalState('loading')
        setAutoInterval(null)

        const payload = {
            name: name.trim(),
            species: species.trim(),
            answers: [],
            mode: 'recommendation'
        }
        if (conditionsLabel) payload.location = conditionsLabel

        try {
            const response = await fetchWithTimeout(`${API_URL}/plants/watering-advice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
            })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) {
                setAutoIntervalState('unavailable')
                return
            }
            const intervalDays = Number(data?.intervalDays)
            if (
                data?.type === 'recommendation' &&
                Number.isInteger(intervalDays) &&
                intervalDays >= 1 &&
                intervalDays <= 365
            ) {
                setAutoInterval({
                    intervalDays,
                    reason: typeof data.reason === 'string' ? data.reason.trim() : '',
                    confidence: typeof data.confidence === 'string' ? data.confidence : ''
                })
                if (intervalTouchedRef.current) {
                    setAutoIntervalState('ready')
                    return
                }
                applyIntervalDays(intervalDays, { automatic: true })
                setAutoIntervalState('applied')
                return
            }
            setAutoIntervalState('unavailable')
        } catch (error) {
            console.warn('Не удалось подобрать интервал автоматически:', error)
            setAutoIntervalState('unavailable')
        }
    }

    const runPhotoSpeciesSuggestion = async file => {
        if (!file || !photoSpeciesAvailableRef.current) return
        const signature = `${file.name}|${file.size}|${file.lastModified}`
        if (photoSpeciesSignatureRef.current === signature) return
        photoSpeciesSignatureRef.current = signature
        setPhotoSpeciesState('loading')

        try {
            const items = await suggestSpeciesFromPhoto(file)
            if (!Array.isArray(items) || !items.length) {
                setPhotoSpeciesSuggestions([])
                setPhotoSpeciesState('empty')
                return
            }
            setPhotoSpeciesSuggestions(items)
            setPhotoSpeciesState('ready')
        } catch (error) {
            if (isFeatureUnavailable(error)) {
                photoSpeciesAvailableRef.current = false
                setPhotoSpeciesSuggestions([])
                setPhotoSpeciesState('hidden')
                return
            }
            console.warn('Не удалось подобрать вид по фото:', error)
            setPhotoSpeciesSuggestions([])
            setPhotoSpeciesState('hidden')
        }
    }

    const applyPhotoSpeciesSuggestion = suggestion => {
        setSpecies(suggestion.species || suggestion.latin || suggestion.name)
        setPhotoSpeciesState('applied')
    }

    const handleSuggestSpecies = async () => {
        const plantName = name.trim()
        if (!plantName || isSuggestingSpecies) return

        setIsSuggestingSpecies(true)
        setSpeciesSuggestionError('')
        try {
            const response = await fetchWithTimeout(`${API_URL}/plants/suggest-species`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ name: plantName })
            })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) {
                throw new Error(data.message || t('Не удалось определить вид растения', 'Could not identify the plant species'))
            }
            if (typeof data.species !== 'string' || !data.species.trim()) {
                throw new Error(t('Не удалось получить название вида. Попробуйте ещё раз.', 'Could not get the species name. Please try again.'))
            }
            setSpecies(data.species.trim())
        } catch (error) {
            console.error('Ошибка подсказки вида растения:', error)
            setSpeciesSuggestionError(describeAiRequestError(error, t('Не удалось определить вид растения', 'Could not identify the plant species')))
        } finally {
            setIsSuggestingSpecies(false)
        }
    }

    const requestWateringTimeAdvice = async () => {
        if (!name.trim() || isAskingWateringTime) return

        setIsWateringTimeDialogOpen(true)
        setIsAskingWateringTime(true)
        setWateringTimeAdvice(null)
        setWateringTimeAdviceError('')
        try {
            const payload = {
                name: name.trim(),
                species: species.trim(),
                intervalDays: days
            }
            if (conditionsLabel) payload.location = conditionsLabel
            const response = await fetchWithTimeout(`${API_URL}/plants/watering-time-advice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
            })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) {
                throw new Error(data.message || t('Не удалось подобрать время полива', 'Could not find a watering time'))
            }
            if (
                !WATERING.some(option => option.id === data.timeOfDay) ||
                typeof data.reason !== 'string' ||
                !data.reason.trim()
            ) {
                throw new Error(t('ИИ прислал некорректную рекомендацию. Попробуйте ещё раз.', 'AI returned an invalid recommendation. Please try again.'))
            }
            setWateringTimeAdvice(data)
        } catch (error) {
            console.error('Ошибка рекомендации времени полива:', error)
            setWateringTimeAdviceError(describeAiRequestError(error, t('Не удалось подобрать время полива', 'Could not find a watering time')))
        } finally {
            setIsAskingWateringTime(false)
        }
    }

    const applyWateringTimeAdvice = () => {
        if (!wateringTimeAdvice) return
        setSelectedWatering(wateringTimeAdvice.timeOfDay)
        setIsWateringTimeDialogOpen(false)
        setWateringTimeAdvice(null)
    }

    const openWateringAdvice = () => {
        if (!name.trim()) return
        setIsWateringDialogOpen(true)
    }

    const closeWateringAdvice = () => {
        setIsWateringDialogOpen(false)
    }

    const applyWateringRecommendation = intervalDays => {
        setManualInterval(intervalDays)
        setAutoIntervalState('ready')
    }

    const handleFileChange = (e) => {
        const newFiles = Array.from(e.target.files)
        if (!newFiles.length) return

        const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
        if (newFiles.some(file => !allowedTypes.has(file.type) || file.size > 5 * 1024 * 1024)) {
            setSubmitError(t('Выберите JPEG, PNG, WebP или HEIC размером до 5 МБ', 'Choose a JPEG, PNG, WebP or HEIC file up to 5 MB'))
            e.target.value = ''
            return
        }

        const freeSlots = MAX_PHOTOS - filesRef.current.length
        if (freeSlots <= 0) {
            setSubmitError(t(`Можно добавить не более ${MAX_PHOTOS} фотографий`, `You can add up to ${MAX_PHOTOS} photos`))
            e.target.value = ''
            return
        }
        if (newFiles.length > freeSlots) {
            setSubmitError(t(`Можно добавить ещё ${freeSlots} фотографии`, `You can add ${freeSlots} more photo${freeSlots === 1 ? '' : 's'}`))
            e.target.value = ''
            return
        }

        const newUrls = newFiles.map(file => URL.createObjectURL(file))

        filesRef.current = [...filesRef.current, ...newFiles]
        urlsRef.current = [...urlsRef.current, ...newUrls]
        setPreviews([...urlsRef.current])
        setSubmitError('')
        void runPhotoSpeciesSuggestion(filesRef.current[0])

        e.target.value = ''
    }

    const handleRemove = (index) => {
        URL.revokeObjectURL(urlsRef.current[index])
        filesRef.current = filesRef.current.filter((_, i) => i !== index)
        urlsRef.current = urlsRef.current.filter((_, i) => i !== index)
        setPreviews([...urlsRef.current])
        if (!filesRef.current.length) {
            photoSpeciesSignatureRef.current = ''
            setPhotoSpeciesSuggestions([])
            setPhotoSpeciesState('idle')
            return
        }
        if (index === 0) void runPhotoSpeciesSuggestion(filesRef.current[0])
    }

    useEffect(() => {
        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current)
            if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
            if (navigateTimerRef.current) clearTimeout(navigateTimerRef.current)
            urlsRef.current.forEach(url => URL.revokeObjectURL(url))
            urlsRef.current = []
        }
    }, [])

    useEffect(() => {
        if (!draftHasContent || saveCompleted) {
            clearDraft()
            return
        }
        writeDraft({
            name,
            species,
            room,
            light,
            days,
            selectedPreset,
            selectedWatering,
            selectedDays,
            notifyMorning,
            notifyDayBefore,
            justWatered,
            step
        })
    }, [
        draftHasContent,
        saveCompleted,
        name,
        species,
        room,
        light,
        days,
        selectedPreset,
        selectedWatering,
        selectedDays,
        notifyMorning,
        notifyDayBefore,
        justWatered,
        step
    ])

    useEffect(() => {
        if (!draftHasContent || saveCompleted) return undefined
        const handleBeforeUnload = event => {
            event.preventDefault()
            event.returnValue = ''
            return ''
        }
        window.addEventListener('beforeunload', handleBeforeUnload)
        return () => window.removeEventListener('beforeunload', handleBeforeUnload)
    }, [draftHasContent, saveCompleted])

    useEffect(() => {
        let cancelled = false

        const loadPopularSpecies = async () => {
            try {
                const response = await fetchWithTimeout(
                    `${API_URL}/plants/popular-species?limit=${POPULAR_SPECIES_LIMIT}`,
                    { method: 'GET', credentials: 'include' }
                )
                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`)
                }
                const data = await response.json().catch(() => ({}))
                if (cancelled) return
                setPopularSpecies(mapPopularSpecies(data?.items, { plants: PLANTS }))
            } catch (error) {
                if (cancelled) return
                console.warn('Не удалось загрузить популярные виды:', error)
                setPopularSpecies(mapPopularSpecies([], { plants: PLANTS }))
            } finally {
                if (!cancelled) setPopularSpeciesLoading(false)
            }
        }

        loadPopularSpecies()
        return () => {
            cancelled = true
        }
    }, [])

    const markJustWatered = async plantId => {
        if (!plantId) return false
        try {
            const response = await fetchWithTimeout(`${API_URL}/plants/${plantId}/water`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({})
            })
            return response.ok
        } catch (error) {
            console.warn('Не удалось отметить первый полив:', error)
            return false
        }
    }

    const addPlant = async (event) => {
        event.preventDefault()
        if (isSubmitting) return

        const validationMessage = validateName()
        if (validationMessage) {
            setNameError(validationMessage)
            setSubmitError('')
            focusNameInput()
            return
        }

        setNameError('')
        setIsSubmitting(true)
        setSubmitError('')

        try {
            let uploadedUrls = []
            if (filesRef.current.length > 0) {
                const formData = new FormData()
                filesRef.current.forEach(file => formData.append('photos', file))

                const uploadRes = await fetch(`${API_URL}/upload`, {
                    method: 'POST',
                    body: formData,
                    credentials: 'include'
                })

                const uploadData = await uploadRes.json().catch(() => ({}))
                if (!uploadRes.ok) {
                    throw new Error(uploadData.message || t('Не удалось загрузить фото', 'Could not upload the photo'))
                }
                uploadedUrls = Array.isArray(uploadData.urls) ? uploadData.urls : []
            }

            const metadata = buildConditionsMetadata(
                currentLight,
                wateringAnswers.length
                    ? {
                        care_hints: {
                            watering_answers: wateringAnswers
                        }
                    }
                    : {}
            )

            const response = await fetch(`${API_URL}/plants`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: name.trim(),
                    species: species.trim(),
                    location: currentRoom || null,
                    light: currentLight || undefined,
                    photos: uploadedUrls,
                    watering_interval_days: days,
                    watering_time_of_day: selectedWatering,
                    notify_morning: notifyMorning,
                    notify_day_before: notifyDayBefore,
                    reminder_weekdays: selectedDays,
                    metadata: Object.keys(metadata).length ? metadata : undefined
                }),
                credentials: 'include'
            })

            const responseData = await response.json().catch(() => ({}))

            if (response.ok) {
                const createdId = responseData.id ?? responseData.plant?.id ?? null
                const waterMarked = justWatered ? await markJustWatered(createdId) : false
                const hasPhoto = uploadedUrls.length > 0
                trackEvent('plant_created', {
                    hasPhoto,
                    hasSpecies: Boolean(species.trim()),
                    intervalDays: Number(days) || 0,
                    hasConditions: Boolean(currentRoom || currentLight)
                })
                if (hasPhoto) trackEvent('photo_added')
                if (waterMarked) trackEvent('watering_marked', { onTime: true })

                saveFirstPlantPending({
                    id: createdId,
                    name: name.trim(),
                    intervalDays: Number(days)
                })

                setSaveCompleted(true)
                clearDraft()
                urlsRef.current.forEach(url => URL.revokeObjectURL(url))
                urlsRef.current = []
                filesRef.current = []

                let subtitle = name.trim()
                if (justWatered) {
                    subtitle = waterMarked
                        ? t(`${name.trim()} · первый полив отмечен`, `${name.trim()} · first watering marked`)
                        : t(`${name.trim()} · полив не отмечен — отметьте на главной`, `${name.trim()} · watering not marked — mark it on the home page`)
                }

                setToast({
                    title: t('Растение добавлено', 'Plant added'),
                    subtitle,
                })

                navigateTimerRef.current = setTimeout(() => {
                    navigate('/home', { replace: true })
                }, 1600)
            } else {
                throw new Error(responseData.message || t('Не удалось сохранить растение', 'Could not save the plant'))
            }
        } catch (error) {
            console.error('Add plant error:', error)
            setSubmitError(error.message || t('Ошибка при сохранении. Попробуйте ещё раз.', 'Saving failed. Please try again.'))
        } finally {
            setIsSubmitting(false)
        }
    }

    const photoSpeciesVisible =
        photoSpeciesState === 'loading' ||
        photoSpeciesState === 'ready' ||
        (photoSpeciesState === 'applied' && photoSpeciesSuggestions.length > 0)

    return (
        <div className='formForPlant'>
            <p className='headerOfBlockAddPlants'>{t('Новое растение', 'New plant')}</p>
            {draftRestored && (
                <div className='draftRestoreNotice' role='status'>
                    <p>
                        {t('Черновик восстановлен — можно продолжить с того же места. Фотографии нужно добавить заново.', 'Draft restored — you can continue where you left off. Photos need to be added again.')}
                    </p>
                    <button
                        type='button'
                        onClick={() => setDraftRestored(false)}
                        aria-label={t('Скрыть уведомление о черновике', 'Hide draft notice')}
                    >
                        ×
                    </button>
                </div>
            )}
            <div className='godOfbarCheckFilling'>
                <div className="barCheckFilling">
                    <span className='numbersOfFirstStep'>1</span>
                    <span className={`firstStep ${step >= 2 ? 'active' : ''}`}></span>
                    <span className={`numbersOfSecondStep ${step >= 2 ? 'active' : ''}`}>2</span>
                    <span className={`secondStep ${step >= 3 ? 'active' : ''}`}></span>
                    <span className={`numbersOfThirdStep ${step >= 3 ? 'active' : ''}`}>3</span>
                </div>
            </div>
            <div>
                <form onSubmit={addPlant} noValidate>
                    <div className={`firstStepCheck ${step === 1 ? 'active' : ''} ${leaving === 1 ? 'leaving' : ''}`}>
                        <div className='headerfirstStepCheck'>
                            <p>{t('Шаг 1 из 3 · Вид и название', 'Step 1 of 3 · Species and name')}</p>
                            <p>{t('Дальше: частота полива и напоминания', 'Next: watering frequency and reminders')}</p>
                        </div>
                        <div className='addPhotoPlant'>
                            <p>{t('Фото растения', 'Plant photo')}</p>
                            <p>{t('Сфотографируйте растение или выберите снимок из галереи', 'Take a photo of the plant or choose a picture from the gallery')}</p>
                            <div className='upload-row'>
                                <label className="add-photo-btn">
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,image/heic"
                                        multiple
                                        className="addPhotoPlantInput"
                                        aria-label={t('Добавить фотографии растения', 'Add plant photos')}
                                        onChange={handleFileChange}
                                    />
                                    <img src={camera} alt="" aria-hidden="true" className="add-photo-icon" />
                                    <span className="add-photo-text">{t('Добавить', 'Add')}</span>
                                </label>
                                {[0, 1].map((i) => (
                                    <div
                                        key={i}
                                        className={`preview-box ${previews[i] ? 'has-preview' : ''}`}
                                    >
                                        {previews[i] ? (
                                            <>
                                                <img
                                                    src={previews[i]}
                                                    alt={t(`Фото ${i + 1}`, `Photo ${i + 1}`)}
                                                    className="preview-img"
                                                />
                                                <button
                                                    type="button"
                                                    className="preview-remove"
                                                    onClick={() => handleRemove(i)}
                                                    aria-label={t('Удалить фото', 'Remove photo')}
                                                >
                                                    ×
                                                </button>
                                            </>
                                        ) : (
                                            <img
                                                src={leaf}
                                                alt=""
                                                className="preview-placeholder-icon"
                                                aria-hidden="true"
                                            />
                                        )}
                                    </div>
                                ))}
                            </div>
                            {photoSpeciesVisible && (
                                <div className='photoSpeciesSuggestion' aria-live='polite'>
                                    {photoSpeciesState === 'loading' && (
                                        <p className='photoSpeciesLoading' role='status'>
                                            {t('Смотрю фото и подбираю вид…', 'Looking at the photo and identifying the species…')}
                                        </p>
                                    )}
                                    {photoSpeciesState === 'ready' && (
                                        <>
                                            <p className='photoSpeciesTitle'>{t('Похоже на…', 'Looks like…')}</p>
                                            <div className='photoSpeciesChips'>
                                                {photoSpeciesSuggestions.map(suggestion => (
                                                    <button
                                                        key={suggestion.species}
                                                        type='button'
                                                        className='photoSpeciesChip'
                                                        onClick={() => applyPhotoSpeciesSuggestion(suggestion)}
                                                        title={suggestion.latin || suggestion.species}
                                                    >
                                                        {suggestion.name}
                                                    </button>
                                                ))}
                                            </div>
                                            <p className='photoSpeciesHint'>
                                                {t('Вид можно поменять вручную ниже.', 'You can change the species manually below.')}
                                            </p>
                                        </>
                                    )}
                                    {photoSpeciesState === 'applied' && (
                                        <p className='photoSpeciesLoading'>
                                            {t('Вид подставлен:', 'Species filled in:')} {species || '—'}. {t('Можно изменить вручную ниже.', 'You can change it manually below.')}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className='addNamePlant'>
                            <p className='headerOfaddNamePlant'>{t('Название и вид', 'Name and species')}</p>
                            <div className='nameOfPlant'>
                                <p>{t('Название', 'Name')}</p>
                                <input
                                    id='plantName'
                                    type="text"
                                    placeholder={t('Монстера Анна', 'Monstera Anna')}
                                    maxLength={255}
                                    aria-label={t('Название растения', 'Plant name')}
                                    aria-invalid={nameError ? 'true' : undefined}
                                    aria-describedby={nameError ? 'plantNameError' : undefined}
                                    ref={nameInputRef}
                                    disabled={isSuggestingSpecies}
                                    value={name}
                                    onChange={(e) => {
                                        setName(e.target.value)
                                        setSubmitError('')
                                        if (nameError) setNameError('')
                                    }}
                                    required
                                />
                                {nameError && (
                                    <p id='plantNameError' className='fieldError' role='alert'>
                                        {nameError}
                                    </p>
                                )}
                            </div>
                            <div className='speciesName'>
                                <div>
                                    <p>{t('Вид растения', 'Plant species')}</p>
                                    <div>
                                        <img src={sparkles} alt="" aria-hidden="true" />
                                        <button
                                            type="button"
                                            onClick={handleSuggestSpecies}
                                            disabled={!name.trim() || isSuggestingSpecies}
                                            aria-busy={isSuggestingSpecies}
                                        >
                                            {isSuggestingSpecies ? t('Подбираю…', 'Identifying…') : t('Подсказать вид', 'Suggest species')}
                                        </button>
                                    </div>
                                </div>
                                <div className={`speciesInputShell ${isSuggestingSpecies ? 'isLoading' : ''}`}>
                                    <input
                                        type="text"
                                        placeholder='Monstera deliciosa'
                                        maxLength={255}
                                        aria-label={t('Вид растения', 'Plant species')}
                                        aria-describedby={speciesSuggestionError ? 'speciesSuggestionError' : undefined}
                                        disabled={isSuggestingSpecies}
                                        value={species}
                                        onChange={(e) => setSpecies(e.target.value)}
                                        required
                                    />
                                </div>
                                {speciesSuggestionError && (
                                    <p id="speciesSuggestionError" className="speciesSuggestionError" role="alert">
                                        {speciesSuggestionError}
                                    </p>
                                )}
                            </div>
                            <div className='plantConditions'>
                                <p className='plantConditionsTitle'>{t('Условия содержания', 'Growing conditions')}</p>
                                <p className='plantConditionsSubtitle'>
                                    {t('Подскажем интервал полива с учётом места и света', 'We will suggest a watering interval based on the place and light')}
                                </p>
                                <label className='plantConditionField' htmlFor='plantRoom'>
                                    <span>{t('Комната', 'Room')}</span>
                                    <input
                                        id='plantRoom'
                                        type='text'
                                        maxLength={255}
                                        list={ROOM_SUGGESTIONS_ID}
                                        placeholder={t('Гостиная', 'Living room')}
                                        value={room}
                                        onChange={event => setRoom(event.target.value)}
                                    />
                                </label>
                                <datalist id={ROOM_SUGGESTIONS_ID}>
                                    {ROOM_SUGGESTIONS.map(option => (
                                        <option key={option} value={option} />
                                    ))}
                                </datalist>
                                <fieldset className='plantLightChoices'>
                                    <legend>{t('Свет', 'Light')}</legend>
                                    <div>
                                        {LIGHT_OPTIONS.map(option => (
                                            <label
                                                key={option.id}
                                                className={`plantLightChoice ${currentLight === option.id ? 'active' : ''}`}
                                                title={option.hint}
                                            >
                                                <input
                                                    type='radio'
                                                    name='plantLight'
                                                    value={option.id}
                                                    checked={currentLight === option.id}
                                                    onChange={() => setLight(option.id)}
                                                />
                                                <span>{option.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <p className='plantLightHint'>
                                        {LIGHT_OPTIONS.find(option => option.id === currentLight)?.hint
                                            ?? t('Выберите, сколько света получает растение', 'Choose how much light the plant gets')}
                                    </p>
                                </fieldset>
                            </div>
                            <div className='popularTypes'>
                                <p>{t('Популярные виды', 'Popular species')}</p>
                                <div
                                    aria-busy={popularSpeciesLoading || undefined}
                                    aria-label={t('Популярные виды растений', 'Popular plant species')}
                                    className='gridPopular'
                                    role='group'
                                >
                                    {popularSpecies.map(item => (
                                        <button
                                            key={item.species}
                                            type="button"
                                            title={item.species}
                                            aria-label={t(`Подставить вид «${item.label}»`, `Use species “${item.label}”`)}
                                            onClick={() => setSpecies(item.species)}
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            className='nextSlidewatering'
                            onClick={goNextFromStep1}
                        >
                            {t('Далее: Частота полива', 'Next: Watering frequency')}
                        </button>
                    </div>
                    <div className={`secondSection ${step === 2 ? 'active' : ''} ${leaving === 2 ? 'leaving' : ''}`}>
                        <div className='headerfirstStepCheck'>
                            <p>{t('Шаг 2 из 3 · Частота полива', 'Step 2 of 3 · Watering frequency')}</p>
                            <p>{t('Дальше: напоминания и заметки', 'Next: reminders and notes')}</p>
                            <div className='wateringFrequency'>
                                <div>
                                    <div className='headerOfBlockWatering'>
                                        <p>{t('Частота полива', 'Watering frequency')}</p>
                                    </div>
                                </div>
                                <div className='autoIntervalBlock' aria-live='polite'>
                                    {autoIntervalState === 'loading' && (
                                        <p className='autoIntervalHint' role='status'>
                                            <span className='autoIntervalSpinner' aria-hidden='true' />
                                            {t('Подбираю интервал по виду и условиям…', 'Choosing an interval based on the species and conditions…')}
                                        </p>
                                    )}
                                    {autoIntervalState === 'applied' && autoInterval && (
                                        <p className='autoIntervalHint autoIntervalHint--ready'>
                                            {t('Подставили интервал', 'Interval set:')} {everyDaysLabel(autoInterval.intervalDays)}
                                            {conditionsLabel
                                                ? t(` — с учётом «${conditionsLabel}»`, ` — based on “${conditionsLabel}”`)
                                                : t(' — по виду растения', ' — based on the plant species')}.
                                        </p>
                                    )}
                                    {autoIntervalState === 'ready' && autoInterval && (
                                        <div className='autoIntervalHint autoIntervalHint--offer'>
                                            <p>
                                                {t(`ИИ предлагает ${everyDaysLabel(autoInterval.intervalDays)}.`, `AI suggests ${everyDaysLabel(autoInterval.intervalDays)}.`)}
                                                {autoInterval.reason ? ` ${autoInterval.reason}` : ''}
                                            </p>
                                            <button
                                                type='button'
                                                className='autoIntervalApply'
                                                onClick={() => {
                                                    applyIntervalDays(autoInterval.intervalDays, { automatic: true })
                                                    setAutoIntervalState('applied')
                                                }}
                                            >
                                                {t('Применить', 'Apply')}
                                            </button>
                                        </div>
                                    )}
                                    {autoIntervalState === 'unavailable' && (
                                        <p className='autoIntervalHint autoIntervalHint--muted'>
                                            {t('Не удалось подобрать интервал автоматически — выберите вручную ниже.', 'Could not choose an interval automatically — select one manually below.')}
                                        </p>
                                    )}
                                    {autoInterval && (
                                        <button
                                            type='button'
                                            className='autoIntervalEdit'
                                            onClick={focusIntervalEditor}
                                        >
                                            {t('Поправить интервал', 'Adjust interval')}
                                        </button>
                                    )}
                                </div>
                                <div
                                    className='intervalEditor'
                                    ref={intervalEditorRef}
                                    tabIndex={-1}
                                    role='group'
                                    aria-label={t('Интервал полива', 'Watering interval')}
                                >
                                    <div className='buttonHoldWatering'>
                                        {PRESETS.map(p => (
                                            <button
                                                key={p.id}
                                                type='button'
                                                className={`wateringPreset ${selectedPreset === p.id ? 'active' : ''}`}
                                                onClick={() => {
                                                    applyIntervalDays(p.days)
                                                }}
                                            >
                                                {t(p.label, p.labelEn)}
                                            </button>
                                        ))}
                                    </div>
                                    <div className={`customSchedule ${selectedPreset === 'custom' ? 'active' : ''}`}>
                                        <div>
                                            <p>{t('Свой график', 'Custom schedule')}</p>
                                            <p>{t('Поливать', 'Water')} {everyDaysLabel(days)}</p>
                                        </div>
                                        <div style={{ display: 'flex', gap: 8 }}>
                                            <button type='button' className='counterBtn' onClick={dec} aria-label={t('Уменьшить', 'Decrease')}>
                                                <ThemedIcon src={minus} alt="" aria-hidden="true" />
                                            </button>
                                            <button type='button' className='counterBtn' onClick={inc} aria-label={t('Увеличить', 'Increase')}>
                                                <img src={plus} alt="" aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div className='plantAdviceRow'>
                                    <button
                                        type='button'
                                        className='plantAdviceTextLink'
                                        onClick={openWateringAdvice}
                                        disabled={!name.trim()}
                                    >
                                        {t('Уточнить у ИИ, если условия необычные', 'Ask AI if the conditions are unusual')}
                                    </button>
                                </div>
                            </div>
                            <div className='presetPlantCheck'>
                                <div>
                                    <div className='headerOfBlockWatering'>
                                        <p>{t('Когда поливать', 'When to water')}</p>
                                        <button
                                            type='button'
                                            className='askAI wateringAdviceTrigger plantAdviceLink'
                                            onClick={requestWateringTimeAdvice}
                                            disabled={!name.trim() || isAskingWateringTime}
                                            aria-busy={isAskingWateringTime}
                                        >
                                            <img src={sparkles} alt="" aria-hidden="true" />
                                            <span>{isAskingWateringTime ? t('Подбираю…', 'Choosing…') : t('Спросить ИИ', 'Ask AI')}</span>
                                        </button>
                                    </div>
                                    <div className='buttonHoldPreset'>
                                        {WATERING.map(w => (
                                            <button
                                                key={w.id}
                                                type='button'
                                                className={`wateringPreset ${selectedWatering === w.id ? 'active' : ''}`}
                                                onClick={() => setSelectedWatering(w.id)}
                                            >
                                                {t(w.label, w.labelEn)}
                                            </button>
                                        ))}
                                    </div>
                                    <p className='commentOfPreset'>{t('Выберите время напоминания. Частоту подбирайте с учётом вида растения и того, как просыхает грунт.', 'Choose the reminder time. Adjust the frequency based on the plant species and how the soil dries out.')}</p>
                                </div>
                            </div>
                            <div className='buttonOfslider'>
                                <button
                                    type="button"
                                    className='backSlidewatering'
                                    onClick={() => goToStep(1)}
                                >
                                    {t('Назад', 'Back')}
                                </button>
                                <button
                                    type="button"
                                    className='nextSlidewatering'
                                    onClick={() => goToStep(3)}
                                >
                                    {t('Далее: Напоминания', 'Next: Reminders')}
                                </button>
                            </div>
                        </div>
                    </div>
                    <div className={`thirdSection ${step === 3 ? 'active' : ''} ${leaving === 3 ? 'leaving' : ''}`}>
                        <div className='headerfirstStepCheck'>
                            <p>{t('Шаг 3 из 3 · Напоминания и заметки', 'Step 3 of 3 · Reminders and notes')}</p>
                            <p>{t('Готово — сохраните растение', 'Done — save the plant')}</p>
                        </div>
                        <div className='blocksOfWeekDay'>
                            <div className='headerOfBlockWatering'>
                                <p>{t('Напоминания', 'Reminders')}</p>
                            </div>
                            <div className='godblocksOfNotification'>
                                <div className='blocksOfNotification'>
                                    <p>{t('Утреннее напоминание', 'Morning reminder')}</p>
                                    <p>{t('В день полива', 'On watering day')}</p>
                                </div>
                                <label className="apple-switch">
                                    <input
                                        type="checkbox"
                                        checked={notifyMorning}
                                        aria-label={t('Утреннее напоминание', 'Morning reminder')}
                                        onChange={(e) => setNotifyMorning(e.target.checked)}
                                    />
                                    <span className="slider"></span>
                                </label>
                            </div>

                            <div className='godblocksOfNotification'>
                                <div className='blocksOfNotification'>
                                    <p>{t('Напоминать за день', 'Remind a day before')}</p>
                                    <p>{t('За день до полива', 'One day before watering')}</p>
                                </div>
                                <label className="apple-switch">
                                    <input
                                        type="checkbox"
                                        checked={notifyDayBefore}
                                        aria-label={t('Напоминать за день', 'Remind a day before')}
                                        onChange={(e) => setNotifyDayBefore(e.target.checked)}
                                    />
                                    <span className="slider"></span>
                                </label>
                            </div>
                            <p className='commentOfPreset'>
                                {!canRestrictWeekdays
                                    ? t('Полив попадает на разные дни недели — дни ниже показывают ближайшие поливы, а напоминание придёт в каждый день полива. Ограничить дни недели можно при графике «каждый день» или кратном 7.', 'Watering falls on different weekdays — the days below show upcoming waterings, and a reminder will arrive on each watering day. You can restrict weekdays with an “every day” schedule or an interval that is a multiple of 7.')
                                    : selectedDays.length === 0
                                        ? t('Напоминание придёт в каждый день полива. При необходимости ограничьте дни недели.', 'A reminder will arrive on each watering day. Restrict the weekdays if needed.')
                                        : t('Дни выбраны по частоте полива. При необходимости измените их вручную.', 'The days are selected based on the watering frequency. Change them manually if needed.')}
                            </p>
                            <div className='buttonHoldWeekday'>
                                {WEEKDAY.map(w => {
                                    const isSelected = canRestrictWeekdays && selectedDays.includes(w.id)
                                    const isPreview = !canRestrictWeekdays && previewWeekdays.has(w.id)

                                    return (
                                        <button
                                            key={w.id}
                                            type="button"
                                            className={[
                                                'wateringWeekday',
                                                isSelected && 'active',
                                                isPreview && 'preview'
                                            ].filter(Boolean).join(' ')}
                                            onClick={() => toggleDay(w.id)}
                                            disabled={!canRestrictWeekdays}
                                            aria-pressed={canRestrictWeekdays ? isSelected : undefined}
                                        >
                                            {t(w.label, w.labelEn)}
                                        </button>
                                    )
                                })}
                            </div>
                            {weekdayPreview.length > 0 && (
                                <p className='wateringWeekdayPreview'>
                                    {weekdayPreview.map(item => (
                                        <span key={item.date.getTime()}>
                                            {formatPreviewDate(item.date)}
                                            <b>{t(WEEKDAY_LABELS.get(item.weekday), WEEKDAY_LABELS_EN.get(item.weekday))}</b>
                                        </span>
                                    ))}
                                </p>
                            )}
                        </div>
                        <label className='justWateredOption'>
                            <input
                                type='checkbox'
                                checked={justWatered}
                                onChange={event => setJustWatered(event.target.checked)}
                            />
                            <span>
                                <span className='justWateredTitle'>{t('Я только что полил', 'I just watered it')}</span>
                                <span className='justWateredHint'>
                                    {t('Создадим первую запись в истории и отсчитаем график от сегодня', 'We will create the first history entry and count the schedule from today')}
                                </span>
                            </span>
                        </label>
                        <div className='buttonOfslider'>
                            <button
                                type="button"
                                className='backSlidewatering'
                                onClick={backToIntervalStep}
                            >
                                {t('Назад', 'Back')}
                            </button>
                            <button
                                type="submit"
                                className='nextSlidewatering'
                                disabled={isSubmitting}
                            >
                                {isSubmitting ? t('Сохраняем…', 'Saving…') : t('Сохранить растение', 'Save plant')}
                            </button>
                        </div>
                    </div>
                    {submitError && <p className='addPlantError' role='alert'>{submitError}</p>}
                </form>
                {isWateringTimeDialogOpen && (
                    <div
                        className='wateringAdviceOverlay'
                        onMouseDown={event => {
                            if (event.target === event.currentTarget) {
                                setIsWateringTimeDialogOpen(false)
                            }
                        }}
                    >
                        <section
                            className='wateringAdviceDialog'
                            role='dialog'
                            aria-modal='true'
                            aria-labelledby='wateringTimeAdviceTitle'
                            aria-describedby='wateringTimeAdviceDescription'
                        >
                            <header className='wateringAdviceHeader'>
                                <div>
                                    <h2 id='wateringTimeAdviceTitle'>{t('Когда лучше поливать?', 'When is the best time to water?')}</h2>
                                    <p id='wateringTimeAdviceDescription'>
                                        {t('Подберу время с учётом растения и частоты полива.', 'I will choose a time based on the plant and watering frequency.')}
                                    </p>
                                </div>
                                <button
                                    type='button'
                                    className='wateringAdviceClose'
                                    onClick={() => setIsWateringTimeDialogOpen(false)}
                                    aria-label={t('Закрыть рекомендацию', 'Close recommendation')}
                                >
                                    ×
                                </button>
                            </header>
                            <div className='wateringAdviceMessages' aria-live='polite'>
                                <p className='wateringAdvicePlant'>
                                    {t('Растение:', 'Plant:')} <strong>{name.trim()}</strong>
                                    {species.trim() && ` · ${species.trim()}`}
                                    {' · '}{t('полив', 'watering')}{' '}{everyDaysLabel(days)}
                                </p>
                                {isAskingWateringTime && (
                                    <div className='wateringAdviceMessage assistant' role='status'>
                                        {t('Подбираю подходящее время…', 'Choosing a suitable time…')}
                                    </div>
                                )}
                                {wateringTimeAdvice && (
                                    <div className='wateringRecommendation' role='status'>
                                        <p className='wateringRecommendationInterval'>
                                            {t('ИИ рекомендует:', 'AI recommends:')} {wateringLabel(wateringTimeAdvice.timeOfDay)}
                                        </p>
                                        <p>{wateringTimeAdvice.reason}</p>
                                        <button
                                            type='button'
                                            className='wateringRecommendationApply'
                                            onClick={applyWateringTimeAdvice}
                                        >
                                            {t('Применить время', 'Apply time')}
                                        </button>
                                    </div>
                                )}
                                <div ref={wateringMessagesEndRef} />
                            </div>
                            {wateringTimeAdviceError && (
                                <div className='wateringAdviceError' role='alert'>
                                    <p>{wateringTimeAdviceError}</p>
                                    <button
                                        type='button'
                                        onClick={requestWateringTimeAdvice}
                                        disabled={isAskingWateringTime}
                                    >
                                        {t('Попробовать ещё раз', 'Try again')}
                                    </button>
                                </div>
                            )}
                        </section>
                    </div>
                )}
                {isWateringDialogOpen && (
                    <WateringAdviceDialog
                        open
                        plantName={name}
                        species={species}
                        location={conditionsLabel}
                        currentIntervalDays={days}
                        onClose={closeWateringAdvice}
                        onApply={applyWateringRecommendation}
                        onAnswersChange={setWateringAnswers}
                    />
                )}
                {toast && (
                    <div className={`toast ${toastLeaving ? 'leaving' : ''}`} role="status" aria-live="polite">
                        <div className="toastText">
                            <p className="toastTitle">{toast.title}</p>
                            <p className="toastSubtitle">{toast.subtitle}</p>
                        </div>
                        <button
                            type="button"
                            className="toastClose"
                            onClick={closeToast}
                            aria-label={t('Закрыть уведомление', 'Close notification')}
                        >
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}

export default AddPlants
