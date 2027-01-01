import { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import './chat.css'
import './dark-theme.css'
import './adaptiv.css'
import IconLeaf from '../../assets/IconLeaf.svg'
import IconSend from '../../assets/IconSend.svg'
import NewChatBtn from '../../assets/NewChatBtn.svg'
import HistoryBtn from '../../assets/HistoryBtn.svg'
import CameraIcon from '../../assets/camera.svg'
import Paperclip from '../../assets/paperclip.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import { API_URL } from '../../utils/api.js'
import { trackEvent } from '../../utils/productEvents.js'
import { t, getUiLang } from '../../i18n/ui.js'

const CHAT_TIMEOUT_MS = 30000
const PHOTO_TIMEOUT_MS = 150000
const HISTORY_LIMIT = 50
const MAX_PHOTOS = 5
const DIAGNOSIS_MAX_PHOTOS = 3
const MAX_PHOTO_BYTES = 5 * 1024 * 1024
const PHOTO_MAX_SIDE = 1600
const MAX_INPUT_HEIGHT = 140
const NEAR_BOTTOM_PX = 120
const KEYBOARD_MIN_HEIGHT = 120
const KEYBOARD_SETTLE_DELAYS = [0, 60, 140, 260, 420, 650, 900]
const PLANTS_TIMEOUT_MS = 12000

const GENERIC_STARTERS = [
  {
    ru: 'Что полить сегодня?',
    en: 'What should I water today?'
  },
  {
    ru: 'Покажи график полива',
    en: 'Show my watering schedule'
  },
  {
    ru: 'Сколько у меня растений?',
    en: 'How many plants do I have?'
  }
]

const QUICK_INTERVALS = [3, 5, 7, 10, 14]

const CONFIDENCE_LABELS = {
  high: { ru: 'высокая', en: 'high' },
  medium: { ru: 'средняя', en: 'medium' },
  low: { ru: 'низкая', en: 'low' }
}
const SEVERITY_LABELS = {
  none: { ru: 'признаков нет', en: 'no symptoms' },
  mild: { ru: 'лёгкое', en: 'mild' },
  moderate: { ru: 'умеренное', en: 'moderate' },
  severe: { ru: 'сильное', en: 'severe' },
  unknown: { ru: 'не определено', en: 'not determined' }
}

const GREETING =
  'Привет! Я ИИ-помощник — помогу уследить за поливом и уходом за растениями. Напиши «Что полить?», «Покажи график» или «Сколько у меня растений?» — всё покажу. Можешь прикрепить до 5 фото растения — посмотрю, что с ним, и продолжу разговор по этому же растению.'
const GREETING_EN =
  "Hi! I'm your AI assistant — I'll help you keep track of watering and plant care. Ask “What should I water?”, “Show my schedule” or “How many plants do I have?” — I'll show you everything. You can attach up to 5 plant photos — I'll take a look and continue the conversation about that plant."

let localIdCounter = 0

function createLocalId(prefix) {
  localIdCounter += 1
  return `${prefix}-${Date.now()}-${localIdCounter}`
}

function createGreeting() {
  return {
    id: 'greeting',
    role: 'assistant',
    text: t(GREETING, GREETING_EN),
    createdAt: new Date().toISOString()
  }
}

function dayWord(count) {
  if (getUiLang() === 'en') return Number(count) === 1 ? 'day' : 'days'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'день'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'дня'
  return 'дней'
}

function photoWord(count) {
  if (getUiLang() === 'en') return Number(count) === 1 ? 'photo' : 'photos'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'фото'
  return 'фото'
}

function confidenceLabel(value) {
  const label = CONFIDENCE_LABELS[value] || CONFIDENCE_LABELS.medium
  return t(label.ru, label.en)
}

function severityLabel(value) {
  const label = SEVERITY_LABELS[value]
  return label ? t(label.ru, label.en) : value
}

function plantOptionLabel(plant) {
  const name = String(plant?.name || '').trim()
  const species = String(plant?.species || '').trim()
  if (name) return name
  return species || t('Растение', 'Plant')
}

function findSuggestedPlantId(plants, text) {
  const haystack = String(text || '').toLowerCase()
  if (!haystack) return null
  const found = plants.find(plant => {
    const name = String(plant?.name || '').trim().toLowerCase()
    return name.length >= 3 && haystack.includes(name)
  })
  return found ? found.id : null
}

function renderInlineMarkdown(text, keyPrefix) {
  const nodes = []
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_)/g
  let lastIndex = 0
  let match = pattern.exec(text)
  let index = 0

  while (match) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index))
    const token = match[0]
    const key = `${keyPrefix}-i${index}`
    index += 1
    if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('`')) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>)
    } else {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>)
    }
    lastIndex = match.index + token.length
    match = pattern.exec(text)
  }

  if (lastIndex < text.length) nodes.push(text.slice(lastIndex))
  return nodes
}

function MarkdownText({ text }) {
  const source = String(text || '').replace(/\r\n?/g, '\n')
  if (!source.trim()) return null

  const blocks = []
  let list = null

  const flushList = () => {
    if (!list) return
    blocks.push(list)
    list = null
  }

  source.split('\n').forEach(line => {
    const trimmed = line.trim()
    if (!trimmed) {
      flushList()
      return
    }

    const bullet = /^[-*•]\s+(.*)$/.exec(trimmed)
    const ordered = /^(\d+)[.)]\s+(.*)$/.exec(trimmed)

    if (bullet || ordered) {
      const isOrdered = Boolean(ordered)
      if (!list || list.ordered !== isOrdered) {
        flushList()
        list = { ordered: isOrdered, items: [] }
      }
      list.items.push(ordered ? ordered[2] : bullet[1])
      return
    }

    flushList()
    blocks.push({ type: 'p', text: trimmed })
  })
  flushList()

  return (
    <>
      {blocks.map((block, blockIndex) => {
        if (block.type === 'p') {
          return (
            <p key={`md-p-${blockIndex}`}>
              {renderInlineMarkdown(block.text, `md-p-${blockIndex}`)}
            </p>
          )
        }
        const items = block.items.map((item, itemIndex) => (
          <li key={`md-li-${blockIndex}-${itemIndex}`}>
            {renderInlineMarkdown(item, `md-li-${blockIndex}-${itemIndex}`)}
          </li>
        ))
        return block.ordered ? (
          <ol key={`md-list-${blockIndex}`}>{items}</ol>
        ) : (
          <ul key={`md-list-${blockIndex}`}>{items}</ul>
        )
      })}
    </>
  )
}

function historyItemToMessage(item) {
  const photoUrls = Array.isArray(item.photoUrls) && item.photoUrls.length
    ? item.photoUrls
    : (item.photoUrl ? [item.photoUrl] : [])

  return {
    id: `h-${item.id}`,
    role: item.role === 'user' ? 'user' : 'assistant',
    text: item.text,
    createdAt: item.createdAt,
    photoUrls,
    diagnosis: item.diagnosis || null
  }
}

async function preparePhotoForUpload(file) {
  try {
    if (typeof createImageBitmap !== 'function') return file
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) return file
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    if (!blob) return file
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}

function DiagnosisCard({ diagnosis }) {
  if (!diagnosis) return null

  const problems = Array.isArray(diagnosis.likelyProblems) ? diagnosis.likelyProblems : []
  const symptoms = Array.isArray(diagnosis.visibleSymptoms) ? diagnosis.visibleSymptoms : []
  const advice = Array.isArray(diagnosis.careAdvice) ? diagnosis.careAdvice : []

  return (
    <div className='chatDiagnosis'>
      <span className='chatDiagnosisLabel'>{t('Предварительный разбор', 'Preliminary analysis')}</span>
      {diagnosis.plantName && (
        <p className='chatDiagnosisPlant'>{diagnosis.plantName}</p>
      )}
      {symptoms.length > 0 && (
        <div className='chatDiagnosisSection'>
          <span className='chatDiagnosisSectionTitle'>{t('Что видно', "What's visible")}</span>
          <ul className='chatDiagnosisList'>
            {symptoms.map((item, index) => (
              <li key={`s-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {problems.length > 0 && (
        <div className='chatDiagnosisSection'>
          <span className='chatDiagnosisSectionTitle'>{t('Вероятные причины', 'Likely causes')}</span>
          <ul className='chatDiagnosisList'>
            {problems.map((problem, index) => (
              <li key={`p-${index}`}>
                <span className='chatDiagnosisProblem'>
                  {problem.name}
                  <span className={`chatDiagnosisConfidence chatDiagnosisConfidence--${problem.confidence || 'medium'}`}>
                    {confidenceLabel(problem.confidence)}
                  </span>
                </span>
                {problem.why && (
                  <span className='chatDiagnosisWhy'>{problem.why}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {diagnosis.severity && diagnosis.severity !== 'unknown' && (
        <p className='chatDiagnosisSeverity'>
          {t(
            `Состояние: ${severityLabel(diagnosis.severity)}`,
            `Condition: ${severityLabel(diagnosis.severity)}`
          )}
        </p>
      )}
      {advice.length > 0 && (
        <div className='chatDiagnosisSection'>
          <span className='chatDiagnosisSectionTitle'>{t('Что сделать', 'What to do')}</span>
          <ul className='chatDiagnosisList'>
            {advice.map((item, index) => (
              <li key={`a-${index}`}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {diagnosis.needsAnotherPhoto && (
        <p className='chatDiagnosisHint'>
          {t(
            'Для уточнения лучше сделать ещё одно фото — крупным планом листьев с двух сторон.',
            'For a more precise result, take one more photo — a close-up of the leaves from both sides.'
          )}
        </p>
      )}
      <p className='chatDiagnosisDisclaimer'>
        {t(
          'Это предварительная оценка, а не диагноз. При сомнениях покажите растение специалисту.',
          'This is a preliminary assessment, not a diagnosis. If in doubt, show the plant to a specialist.'
        )}
      </p>
    </div>
  )
}

function ApplyAdvicePanel({ plants, suggestedPlantId, onSaved, onAddPlant }) {
  const initialPlant = plants.find(plant => plant.id === suggestedPlantId) || plants[0] || null
  const [plantId, setPlantId] = useState(initialPlant ? String(initialPlant.id) : '')
  const [days, setDays] = useState(String(initialPlant?.watering_interval_days || 7))
  const [status, setStatus] = useState(null)
  const [saving, setSaving] = useState(false)

  const selectedPlant = plants.find(plant => String(plant.id) === plantId) || null

  const save = async () => {
    if (!selectedPlant || saving) return
    const interval = Number.parseInt(days, 10)
    if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
      setStatus({
        tone: 'error',
        text: t('Интервал — целое число от 1 до 365 дней.', 'Interval must be a whole number from 1 to 365 days.')
      })
      return
    }

    setSaving(true)
    setStatus(null)
    try {
      const response = await fetch(`${API_URL}/plants/${selectedPlant.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ watering_interval_days: interval })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.message || t(
          `Не удалось сохранить график (HTTP ${response.status})`,
          `Could not save the schedule (HTTP ${response.status})`
        ))
      }
      const updated = data && typeof data === 'object' && data.id
        ? { ...selectedPlant, ...data, watering_interval_days: interval }
        : { ...selectedPlant, watering_interval_days: interval }
      onSaved?.(updated)
      setStatus({
        tone: 'success',
        text: t(
          `График «${selectedPlant.name}» обновлён: полив каждые ${interval} ${dayWord(interval)}.`,
          `Schedule for “${selectedPlant.name}” updated: watering every ${interval} ${dayWord(interval)}.`
        )
      })
    } catch (error) {
      console.warn('Не удалось применить совет по поливу:', error)
      setStatus({
        tone: 'error',
        text: error?.message || t(
          'Не удалось сохранить график. Проверьте подключение и попробуйте ещё раз.',
          'Could not save the schedule. Check your connection and try again.'
        )
      })
    } finally {
      setSaving(false)
    }
  }

  if (!plants.length) {
    return (
      <div className='chatAdvicePanel'>
        <p className='chatAdviceText'>
          {t(
            'Чтобы применить совет, нужно растение в вашем саду. Добавим его?',
            'To apply the advice, you need a plant in your garden. Want to add one?'
          )}
        </p>
        <div className='chatAdviceActions'>
          <button type='button' className='chatAdvicePrimary' onClick={onAddPlant}>
            {t('Добавить в растения', 'Add to my plants')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className='chatAdvicePanel'>
      <p className='chatAdviceText'>
        {t(
          'Поправлю график полива по совету. Выберите растение и интервал — сохраню сразу.',
          "I'll adjust the watering schedule based on the advice. Choose a plant and an interval — I'll save it right away."
        )}
      </p>
      <div className='chatAdviceRows'>
        <label className='chatAdviceField'>
          <span className='chatAdviceLabel'>{t('Растение', 'Plant')}</span>
          <select
            className='chatAdviceSelect'
            value={plantId}
            onChange={event => {
              const nextId = event.target.value
              const nextPlant = plants.find(plant => String(plant.id) === nextId)
              setPlantId(nextId)
              if (nextPlant) setDays(String(nextPlant.watering_interval_days || 7))
              setStatus(null)
            }}
            disabled={saving}
          >
            {plants.map(plant => (
              <option key={plant.id} value={plant.id}>
                {plantOptionLabel(plant)}
              </option>
            ))}
          </select>
        </label>
        <label className='chatAdviceField chatAdviceField--days'>
          <span className='chatAdviceLabel'>{t('Полив, дней', 'Watering, days')}</span>
          <input
            className='chatAdviceInput'
            type='number'
            inputMode='numeric'
            min='1'
            max='365'
            value={days}
            onChange={event => {
              setDays(event.target.value)
              setStatus(null)
            }}
            disabled={saving}
          />
        </label>
      </div>
      <div className='chatAdviceChips' role='group' aria-label={t('Быстрый выбор интервала', 'Quick interval selection')}>
        {QUICK_INTERVALS.map(value => (
          <button
            key={value}
            type='button'
            className={`chatAdviceChip${String(value) === String(days) ? ' is-active' : ''}`}
            onClick={() => {
              setDays(String(value))
              setStatus(null)
            }}
            disabled={saving}
          >
            {value} {dayWord(value)}
          </button>
        ))}
      </div>
      {selectedPlant && (
        <p className='chatAdviceCurrent'>
          {t(
            `Сейчас: полив каждые ${selectedPlant.watering_interval_days || 7} ${dayWord(selectedPlant.watering_interval_days || 7)}`,
            `Current: watering every ${selectedPlant.watering_interval_days || 7} ${dayWord(selectedPlant.watering_interval_days || 7)}`
          )}
        </p>
      )}
      {status && (
        <p
          className={`chatAdviceStatus chatAdviceStatus--${status.tone}`}
          role={status.tone === 'error' ? 'alert' : 'status'}
        >
          {status.text}
        </p>
      )}
      <div className='chatAdviceActions'>
        <button
          type='button'
          className='chatAdvicePrimary'
          onClick={save}
          disabled={saving || !selectedPlant}
        >
          {saving ? t('Сохраняю…', 'Saving…') : t('Применить к графику', 'Apply to schedule')}
        </button>
        <button type='button' className='chatAdviceSecondary' onClick={onAddPlant}>
          {t('Добавить в растения', 'Add to my plants')}
        </button>
      </div>
    </div>
  )
}

function AddToPlantDialog({ plants, message, busy, error, onSelect, onClose, onAddPlant }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.querySelector('button')?.focus?.()
    })
    return () => {
      window.cancelAnimationFrame(frame)
      previouslyFocused?.focus?.()
    }
  }, [])

  const diagnosisName = String(message?.diagnosis?.plantName || '').toLowerCase()
  const sorted = useMemo(() => {
    if (!diagnosisName) return plants
    return [...plants].sort((left, right) => {
      const leftMatch = String(left.name || '').toLowerCase()
      const rightMatch = String(right.name || '').toLowerCase()
      const leftScore = diagnosisName.includes(leftMatch) && leftMatch ? 1 : 0
      const rightScore = diagnosisName.includes(rightMatch) && rightMatch ? 1 : 0
      return rightScore - leftScore
    })
  }, [plants, diagnosisName])

  return (
    <div
      className='chatDialogOverlay'
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className='chatDialog'
        ref={dialogRef}
        role='dialog'
        aria-modal='true'
        aria-labelledby='chatAddToPlantTitle'
      >
        <header className='chatDialogHeader'>
          <h2 id='chatAddToPlantTitle'>{t('Добавить в растение', 'Add to plant')}</h2>
          <button
            type='button'
            className='chatDialogClose'
            onClick={onClose}
            aria-label={t('Закрыть', 'Close')}
          >
            ×
          </button>
        </header>

        <p className='chatDialogText'>
          {t(
            'Фото и разбор сохранятся в галерее растения — потом пригодятся для истории роста.',
            "The photo and analysis will be saved to the plant's gallery — useful later for its growth history."
          )}
        </p>

        {error && <p className='chatDialogError' role='alert'>{error}</p>}

        {sorted.length === 0 ? (
          <div className='chatDialogEmpty'>
            <p>
              {t(
                'В саду пока нет растений. Добавим первое — и диагноз сохранится в его карточке.',
                'There are no plants in your garden yet. Add your first one and the diagnosis will be saved to its profile.'
              )}
            </p>
            <button type='button' className='chatAdvicePrimary' onClick={onAddPlant}>
              {t('Добавить растение', 'Add a plant')}
            </button>
          </div>
        ) : (
          <ul className='chatDialogList'>
            {sorted.map(plant => (
              <li key={plant.id}>
                <button
                  type='button'
                  className='chatDialogPlant'
                  onClick={() => onSelect(plant)}
                  disabled={busy}
                >
                  <span className='chatDialogPlantName'>{plant.name}</span>
                  {plant.species && (
                    <span className='chatDialogPlantSpecies'>{plant.species}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}

        {busy && (
          <p className='chatDialogStatus' role='status'>
            {t('Сохраняю фото в растение…', 'Saving photo to plant…')}
          </p>
        )}
        <div className='chatDialogActions'>
          <button type='button' className='chatAdviceSecondary' onClick={onClose} disabled={busy}>
            {t('Отмена', 'Cancel')}
          </button>
        </div>
      </section>
    </div>
  )
}

function ChatSession({ sessionId, onOpenHistory, onNewChat, onSessionsChanged, isGuest = false }) {
  const navigate = useNavigate()
  const [messages, setMessages] = useState([createGreeting()])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(Boolean(sessionId))
  const [attachedFiles, setAttachedFiles] = useState([])
  const [attachError, setAttachError] = useState('')
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false)
  const [plants, setPlants] = useState([])
  const [diagnosisFiles, setDiagnosisFiles] = useState([])
  const [addToPlantMessage, setAddToPlantMessage] = useState(null)
  const [plantAttachBusy, setPlantAttachBusy] = useState(false)
  const [plantAttachError, setPlantAttachError] = useState('')
  const [adviceOpenId, setAdviceOpenId] = useState(null)

  const listRef = useRef(null)
  const inputRef = useRef(null)
  const diagnosisInputRef = useRef(null)
  const atBottomRef = useRef(true)
  const sessionRef = useRef(sessionId)
  const activeRequestRef = useRef(null)
  const cancelledRef = useRef(false)
  const sendingRef = useRef(false)

  const scrollToBottom = () => {
    const list = listRef.current
    if (!list) return
    list.scrollTop = list.scrollHeight
  }

  const handleMessagesScroll = () => {
    const list = listRef.current
    if (!list) return
    atBottomRef.current =
      list.scrollHeight - list.scrollTop - list.clientHeight < NEAR_BOTTOM_PX
  }

  const attachmentPreviews = useMemo(
    () => attachedFiles.map(file => ({ file, url: URL.createObjectURL(file) })),
    [attachedFiles]
  )

  const diagnosisPreviews = useMemo(
    () => diagnosisFiles.map(file => ({ file, url: URL.createObjectURL(file) })),
    [diagnosisFiles]
  )

  useEffect(() => () => {
    attachmentPreviews.forEach(preview => URL.revokeObjectURL(preview.url))
  }, [attachmentPreviews])

  useEffect(() => () => {
    diagnosisPreviews.forEach(preview => URL.revokeObjectURL(preview.url))
  }, [diagnosisPreviews])

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), PLANTS_TIMEOUT_MS)

    const loadPlants = async () => {
      try {
        const response = await fetch(`${API_URL}/plants`, {
          credentials: 'include',
          signal: controller.signal
        })
        if (!response.ok) return
        const data = await response.json().catch(() => null)
        if (cancelled || !Array.isArray(data)) return
        setPlants(data.filter(plant => plant && plant.is_active !== false))
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.warn('Не удалось загрузить растения для подсказок чата:', error)
        }
      } finally {
        window.clearTimeout(timer)
      }
    }

    loadPlants()

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [])

  const starterPrompts = useMemo(() => {
    const prompts = []
    plants.slice(0, 2).forEach(plant => {
      const name = String(plant.name || '').trim().replace(/[«»"]/g, '')
      if (!name) return
      prompts.push({
        ru: `«${name}»: почему желтеют листья?`,
        en: `“${name}”: why are the leaves turning yellow?`
      })
      prompts.push({
        ru: `«${name}»: как часто поливать?`,
        en: `“${name}”: how often should I water it?`
      })
    })
    return [...prompts, ...GENERIC_STARTERS].slice(0, 5)
  }, [plants])

  const showStarters =
    messages.length === 1 && !isTyping && !isLoadingHistory && diagnosisFiles.length === 0

  useLayoutEffect(() => {
    const root = document.documentElement
    const vv = window.visualViewport
    if (!vv) return undefined

    let frame = 0
    let settleTimers = []
    let keyboardOpen = false
    let restHeight = Math.max(vv.height, window.innerHeight)
    let restWidth = window.innerWidth

    const clearSettleTimers = () => {
      settleTimers.forEach(timer => window.clearTimeout(timer))
      settleTimers = []
    }

    const resetPageScroll = () => {
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0)
      if (root.scrollTop) root.scrollTop = 0
      if (document.body.scrollTop) document.body.scrollTop = 0
    }

    const sync = () => {
      frame = 0
      const height = Math.max(1, Math.round(vv.height))
      const layoutHeight = window.innerHeight
      const inputFocused = document.activeElement === inputRef.current

      if (window.innerWidth !== restWidth) {
        restWidth = window.innerWidth
        restHeight = Math.max(height, layoutHeight)
      }
      if (!inputFocused) restHeight = Math.max(restHeight, height)

      const isKeyboardOpen =
        inputFocused && restHeight - height > KEYBOARD_MIN_HEIGHT

      const maxTop = Math.max(0, layoutHeight - height)
      const shouldAnchor = inputFocused && (isKeyboardOpen || vv.offsetTop > 0)
      const top = shouldAnchor
        ? Math.min(Math.max(0, Math.round(vv.offsetTop)), maxTop)
        : 0

      root.style.setProperty('--visual-viewport-top', `${top}px`)
      root.style.setProperty('--visual-viewport-height', `${height}px`)
      document.body.classList.toggle('keyboard-open', isKeyboardOpen)

      if (isKeyboardOpen !== keyboardOpen) {
        keyboardOpen = isKeyboardOpen
        window.requestAnimationFrame(() => {
          if (isKeyboardOpen || atBottomRef.current) scrollToBottom()
        })
      }
    }

    const settle = () => {
      clearSettleTimers()
      settleTimers = KEYBOARD_SETTLE_DELAYS.map(delay => window.setTimeout(() => {
        resetPageScroll()
        sync()
        if (atBottomRef.current) scrollToBottom()
      }, delay))
    }

    const schedule = () => {
      if (frame) return
      frame = window.requestAnimationFrame(sync)
    }

    const handleViewportChange = () => {
      schedule()
      settle()
    }

    const handleFocusChange = () => {
      schedule()
      settle()
    }

    sync()
    vv.addEventListener('resize', handleViewportChange)
    vv.addEventListener('scroll', schedule)
    window.addEventListener('resize', handleViewportChange)
    window.addEventListener('orientationchange', handleViewportChange)
    window.addEventListener('focusin', handleFocusChange)
    window.addEventListener('focusout', handleFocusChange)
    window.addEventListener('pageshow', handleViewportChange)

    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      clearSettleTimers()
      vv.removeEventListener('resize', handleViewportChange)
      vv.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', handleViewportChange)
      window.removeEventListener('orientationchange', handleViewportChange)
      window.removeEventListener('focusin', handleFocusChange)
      window.removeEventListener('focusout', handleFocusChange)
      window.removeEventListener('pageshow', handleViewportChange)
      root.style.removeProperty('--visual-viewport-top')
      root.style.removeProperty('--visual-viewport-height')
      document.body.classList.remove('keyboard-open')
    }
  }, [])

  useEffect(() => () => {
    cancelledRef.current = true
    activeRequestRef.current?.controller?.abort()
    activeRequestRef.current = null
    sendingRef.current = false
  }, [])

  useEffect(() => {
    if (!diagnosisFiles.length && !addToPlantMessage) return undefined

    const handleKeyDown = event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (addToPlantMessage) {
        setAddToPlantMessage(null)
        setPlantAttachError('')
      } else {
        setDiagnosisFiles([])
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [diagnosisFiles.length, addToPlantMessage])

  useEffect(() => {
    if (!sessionId) return undefined

    let cancelled = false
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 15000)

    const loadHistory = async () => {
      try {
        const res = await fetch(
          `${API_URL}/chat/history?sessionId=${encodeURIComponent(sessionId)}&limit=${HISTORY_LIMIT}`,
          {
            credentials: 'include',
            signal: controller.signal
          }
        )
        if (!res.ok) return

        const data = await res.json()
        if (cancelled) return

        const items = Array.isArray(data?.items) ? data.items : []
        if (!items.length) return

        setMessages([createGreeting(), ...items.map(historyItemToMessage)])
      } catch (error) {
        if (error?.name !== 'AbortError')
          console.error('Chat history error:', error)
      } finally {
        window.clearTimeout(timer)
        if (!cancelled) setIsLoadingHistory(false)
      }
    }

    loadHistory()

    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [sessionId])

  useEffect(() => {
    const last = messages[messages.length - 1]
    if (!last) return undefined
    if (last.role !== 'user' && !atBottomRef.current) return undefined

    atBottomRef.current = true
    const frame = window.requestAnimationFrame(scrollToBottom)
    return () => window.cancelAnimationFrame(frame)
  }, [messages, isTyping])

  useLayoutEffect(() => {
    const field = inputRef.current
    if (!field) return

    const previousHeight = field.offsetHeight
    field.style.height = 'auto'
    const nextHeight = Math.min(field.scrollHeight, MAX_INPUT_HEIGHT)
    field.style.height = `${nextHeight}px`
    field.style.overflowY =
      field.scrollHeight > MAX_INPUT_HEIGHT ? 'auto' : 'hidden'

    if (nextHeight > previousHeight && atBottomRef.current) {
      window.requestAnimationFrame(scrollToBottom)
    }
  }, [input])

  const notifySessionsChanged = () => {
    onSessionsChanged?.()
  }

  const beginSending = () => {
    if (sendingRef.current) return false
    sendingRef.current = true
    return true
  }

  const addErrorMessage = (requestSession, error, { cancelled, timedOut, fallback, retry, kind }) => {
    if (sessionRef.current !== requestSession) return
    setMessages(prev => [
      ...prev,
      {
        id: createLocalId('e'),
        role: 'assistant',
        text: cancelled
          ? kind === 'photo'
            ? t('Разбор фото отменён. Можно отправить фото ещё раз.', 'Photo analysis cancelled. You can send the photo again.')
            : t('Ответ отменён. Можно спросить ещё раз.', 'Response cancelled. You can ask again.')
          : timedOut
            ? kind === 'photo'
              ? t(
                '⏳ Разбор фото занял слишком много времени. Попробуйте ещё раз — модель иногда думает долго.',
                '⏳ Photo analysis took too long. Please try again — the model sometimes needs more time.'
              )
              : t(
                '⏳ ИИ-помощник не успел ответить. Попробуйте ещё раз — я на связи.',
                "⏳ The AI assistant didn't respond in time. Please try again — I'm here."
              )
            : error?.message && error.message !== 'Failed to fetch'
              ? `⚠️ ${error.message}`
              : fallback,
        createdAt: new Date().toISOString(),
        error: true,
        fromPhoto: kind === 'photo',
        retry
      }
    ])
  }

  const sendMessage = async (rawText, options = {}) => {
    const text = String(rawText ?? input).trim()
    const appendUser = options.appendUser !== false
    if (!text || isTyping) return
    if (!beginSending()) return

    const requestSession = sessionId
    const userMsg = {
      id: createLocalId('u'),
      role: 'user',
      text,
      createdAt: new Date().toISOString()
    }

    if (appendUser) setMessages(prev => [...prev, userMsg])
    setInput('')
    setIsTyping(true)
    setIsAnalyzingPhoto(false)
    setAdviceOpenId(null)
    cancelledRef.current = false

    const controller = new AbortController()
    activeRequestRef.current = { controller, kind: 'message' }
    const timer = window.setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS)

    try {
      const res = await fetch(`${API_URL}/chat/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          sessionId: sessionId || undefined,
          lang: getUiLang() === 'en' ? 'en' : undefined
        })
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || `HTTP ${res.status}`)
      }

      const data = await res.json()
      const answerText = typeof data?.text === 'string' ? data.text.trim() : ''

      trackEvent('chat_message', { hasPhoto: false, isGuest: Boolean(isGuest) })

      if (!answerText) {
        throw new Error(t('ИИ вернул пустой ответ. Повторите запрос.', 'The AI returned an empty response. Please try again.'))
      }

      if (sessionRef.current === requestSession) {
        setMessages(prev => [
          ...prev,
          {
            id: createLocalId('a'),
            role: 'assistant',
            text: data.text,
            createdAt: new Date().toISOString()
          }
        ])
      }
      notifySessionsChanged()
    } catch (e) {
      const cancelled = cancelledRef.current
      const timedOut = e?.name === 'AbortError' && !cancelled
      if (!cancelled) console.error('Chat error:', e)
      addErrorMessage(requestSession, e, {
        cancelled,
        timedOut,
        kind: 'message',
        fallback: t('⚠️ Что-то пошло не так. Попробуй ещё раз.', '⚠️ Something went wrong. Please try again.'),
        retry: { kind: 'message', text }
      })
    } finally {
      window.clearTimeout(timer)
      if (activeRequestRef.current?.controller === controller) {
        activeRequestRef.current = null
      }
      sendingRef.current = false
      if (sessionRef.current === requestSession) setIsTyping(false)
    }
  }

  const cancelAiResponse = () => {
    const active = activeRequestRef.current
    if (!active) return
    cancelledRef.current = true
    active.controller.abort()
    setIsTyping(false)
  }

  const sendPhotos = async (files, options = {}) => {
    const diagnosis = options.diagnosis === true
    const appendUser = options.appendUser !== false
    const rawText = options.text !== undefined ? options.text : input
    const text = String(rawText || '').trim()

    if (!files.length || isTyping) return

    if (files.length > MAX_PHOTOS) {
      setAttachError(t(
        `Можно прикрепить не больше ${MAX_PHOTOS} фото`,
        `You can attach no more than ${MAX_PHOTOS} ${photoWord(MAX_PHOTOS)}`
      ))
      return
    }
    if (diagnosis && files.length > DIAGNOSIS_MAX_PHOTOS) {
      setAttachError(t(
        `Для диагностики — не больше ${DIAGNOSIS_MAX_PHOTOS} фото за раз`,
        `For diagnostics — no more than ${DIAGNOSIS_MAX_PHOTOS} ${photoWord(DIAGNOSIS_MAX_PHOTOS)} at a time`
      ))
      return
    }
    if (files.some(file => file.size > MAX_PHOTO_BYTES)) {
      setAttachError(t('Фото больше 5 МБ. Пожалуйста, выберите файл поменьше.', 'The photo is larger than 5 MB. Please choose a smaller file.'))
      return
    }
    if (!beginSending()) return

    const requestSession = sessionId
    const messageId = createLocalId('u')
    const localPhotoUrls = files.map(file => URL.createObjectURL(file))
    const userText = text || (diagnosis
      ? t('Диагностика по фото', 'Photo diagnosis')
      : t('Проверьте, пожалуйста, фото растения', 'Please check the plant photo'))

    if (appendUser) {
      setMessages(prev => [
        ...prev,
        {
          id: messageId,
          role: 'user',
          text: userText,
          photoUrls: localPhotoUrls,
          createdAt: new Date().toISOString()
        }
      ])
    }
    setInput('')
    setAttachedFiles([])
    setDiagnosisFiles([])
    setAttachError('')
    setIsTyping(true)
    setIsAnalyzingPhoto(true)
    setAdviceOpenId(null)
    cancelledRef.current = false

    const controller = new AbortController()
    activeRequestRef.current = { controller, kind: 'photo' }
    const timer = window.setTimeout(() => controller.abort(), PHOTO_TIMEOUT_MS)

    try {
      const uploadFiles = await Promise.all(files.map(preparePhotoForUpload))
      const formData = new FormData()
      uploadFiles.forEach((file, index) => {
        formData.append('photo', file, file.name || `photo-${index + 1}.jpg`)
      })
      if (text) formData.append('message', text)
      else if (diagnosis) formData.append('message', t('Диагностика по фото', 'Photo diagnosis'))
      if (sessionId) formData.append('sessionId', sessionId)
      if (getUiLang() === 'en') formData.append('lang', 'en')

      const res = await fetch(`${API_URL}/chat/photo${getUiLang() === 'en' ? '?lang=en' : ''}`, {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
        body: formData
      })

      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`)
      if (!data?.text || !String(data.text).trim()) {
        throw new Error(t('Не удалось получить разбор фото. Попробуйте ещё раз.', 'Could not get the photo analysis. Please try again.'))
      }

      trackEvent('chat_message', { hasPhoto: true, isGuest: Boolean(isGuest) })
      trackEvent('photo_added')

      const uploadedPhotoUrls = Array.isArray(data.photoUrls) && data.photoUrls.length
        ? data.photoUrls
        : (data.photoUrl ? [data.photoUrl] : [])

      if (sessionRef.current === requestSession) {
        setMessages(prev => [
          ...prev,
          {
            id: createLocalId('a'),
            role: 'assistant',
            text: data.text,
            diagnosis: data.diagnosis || null,
            fromPhoto: true,
            photos: files,
            createdAt: new Date().toISOString()
          }
        ])

        if (uploadedPhotoUrls.length) {
          setMessages(prev => prev.map(message => (
            message.id === messageId
              ? { ...message, photoUrls: uploadedPhotoUrls }
              : message
          )))
        }
      }

      if (uploadedPhotoUrls.length) {
        localPhotoUrls.forEach(url => URL.revokeObjectURL(url))
      }

      notifySessionsChanged()
    } catch (e) {
      const cancelled = cancelledRef.current
      const timedOut = e?.name === 'AbortError' && !cancelled
      if (!cancelled) console.error('Photo chat error:', e)
      addErrorMessage(requestSession, e, {
        cancelled,
        timedOut,
        kind: 'photo',
        fallback: t('⚠️ Не удалось разобрать фото. Попробуйте другое фото.', '⚠️ Could not analyze the photo. Try another photo.'),
        retry: { kind: 'photo', files, text, diagnosis }
      })
    } finally {
      window.clearTimeout(timer)
      if (activeRequestRef.current?.controller === controller) {
        activeRequestRef.current = null
      }
      sendingRef.current = false
      if (sessionRef.current === requestSession) {
        setIsTyping(false)
        setIsAnalyzingPhoto(false)
      }
    }
  }

  const retryFailed = errorMessage => {
    if (!errorMessage?.retry || isTyping) return
    setMessages(prev => prev.filter(message => message.id !== errorMessage.id))
    const retry = errorMessage.retry
    if (retry.kind === 'photo') {
      void sendPhotos(retry.files || [], {
        diagnosis: retry.diagnosis,
        text: retry.text,
        appendUser: false
      })
      return
    }
    void sendMessage(retry.text, { appendUser: false })
  }

  const handleSend = () => {
    if (attachedFiles.length) return sendPhotos(attachedFiles)
    return sendMessage()
  }

  const handleKeyDown = e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const removeAttachedFile = index => {
    setAttachedFiles(prev => prev.filter((_, fileIndex) => fileIndex !== index))
    setAttachError('')
  }

  const handleFileChange = e => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
    if (!selected.length) return

    if (selected.some(file => file.size > MAX_PHOTO_BYTES)) {
      setAttachError(t('Фото больше 5 МБ. Пожалуйста, выберите файл поменьше.', 'The photo is larger than 5 MB. Please choose a smaller file.'))
      return
    }

    const next = [...attachedFiles, ...selected]
    if (next.length > MAX_PHOTOS) {
      setAttachError(t(
        `Можно прикрепить не больше ${MAX_PHOTOS} фото — лишние не добавлены.`,
        `You can attach no more than ${MAX_PHOTOS} ${photoWord(MAX_PHOTOS)} — extra files were not added.`
      ))
      setAttachedFiles(next.slice(0, MAX_PHOTOS))
      return
    }

    setAttachError('')
    setAttachedFiles(next)
  }

  const openDiagnosisPicker = () => {
    if (isTyping) return
    diagnosisInputRef.current?.click()
  }

  const handleDiagnosisFiles = e => {
    const selected = Array.from(e.target.files || [])
    e.target.value = ''
    if (!selected.length) return

    if (selected.length > DIAGNOSIS_MAX_PHOTOS) {
      setAttachError(t(
        `Для диагностики — не больше ${DIAGNOSIS_MAX_PHOTOS} фото за раз`,
        `For diagnostics — no more than ${DIAGNOSIS_MAX_PHOTOS} ${photoWord(DIAGNOSIS_MAX_PHOTOS)} at a time`
      ))
      return
    }
    if (selected.some(file => file.size > MAX_PHOTO_BYTES)) {
      setAttachError(t('Фото больше 5 МБ. Пожалуйста, выберите файл поменьше.', 'The photo is larger than 5 MB. Please choose a smaller file.'))
      return
    }

    setAttachError('')
    setDiagnosisFiles(selected)
  }

  const startDiagnosis = () => {
    const files = diagnosisFiles
    if (!files.length) return
    setDiagnosisFiles([])
    void sendPhotos(files, { diagnosis: true })
  }

  const closeAddToPlant = () => {
    if (plantAttachBusy) return
    setAddToPlantMessage(null)
    setPlantAttachError('')
  }

  const attachToPlant = async (message, plant) => {
    if (!message || !plant || plantAttachBusy) return
    const files = Array.isArray(message.photos) ? message.photos : []
    if (!files.length) {
      setPlantAttachError(t(
        'Фото уже не под рукой — пришлите его ещё раз и попробуйте снова.',
        'The photo is no longer available — send it again and try once more.'
      ))
      return
    }

    setPlantAttachBusy(true)
    setPlantAttachError('')

    try {
      const urls = []
      for (let index = 0; index < files.length; index += 2) {
        const chunk = files.slice(index, index + 2)
        const formData = new FormData()
        chunk.forEach(file => formData.append('photos', file))
        const uploadResponse = await fetch(`${API_URL}/upload`, {
          method: 'POST',
          credentials: 'include',
          body: formData
        })
        const uploadData = await uploadResponse.json().catch(() => ({}))
        if (!uploadResponse.ok) {
          throw new Error(uploadData.message || t(
            `Не удалось загрузить фото (HTTP ${uploadResponse.status})`,
            `Could not upload the photo (HTTP ${uploadResponse.status})`
          ))
        }
        if (!Array.isArray(uploadData.urls) || !uploadData.urls.length) {
          throw new Error(t('Сервер не вернул ссылки на фото. Попробуйте ещё раз.', 'The server did not return photo links. Please try again.'))
        }
        urls.push(...uploadData.urls)
      }

      const photoMetadata = message.diagnosis
        ? {
            diagnosis: message.diagnosis,
            ...(typeof message.text === 'string' && message.text.trim()
              ? { diagnosis_text: message.text.trim().slice(0, 2000) }
              : {})
          }
        : null
      const response = await fetch(`${API_URL}/plants/${plant.id}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          photos: urls.map(url => (photoMetadata ? { url, metadata: photoMetadata } : { url }))
        })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(data.message || t(
          `Не удалось добавить фото к растению (HTTP ${response.status})`,
          `Could not add the photo to the plant (HTTP ${response.status})`
        ))
      }

      setMessages(prev => prev.map(entry => (
        entry.id === message.id
          ? { ...entry, addedToPlant: { id: plant.id, name: plant.name } }
          : entry
      )))
      setAddToPlantMessage(null)
      setPlantAttachError('')
    } catch (error) {
      console.warn('Не удалось добавить диагноз в растение:', error)
      setPlantAttachError(
        error?.message || t(
          'Не удалось добавить фото в растение. Проверьте подключение и попробуйте ещё раз.',
          'Could not add the photo to the plant. Check your connection and try again.'
        )
      )
    } finally {
      setPlantAttachBusy(false)
    }
  }

  const handlePlantUpdated = updatedPlant => {
    if (!updatedPlant?.id) return
    setPlants(prev => prev.map(plant => (plant.id === updatedPlant.id ? updatedPlant : plant)))
  }

  const suggestedPlantIdFor = text => findSuggestedPlantId(plants, text)

  return (
    <div className='chatWindow'>
      <div className='chatHeader'>
        <div className='chatHeaderLeft'>
          <div className='chatAvatar'>
            <img src={IconLeaf} alt='' />
          </div>
          <div>
            <p className='chatHeaderTitle'>{t('ИИ-помощник Лейка', 'Watered AI assistant')}</p>
            <p className='chatHeaderSubtitle'>
              {t('Онлайн • помню контекст разговора', 'Online • remembers the conversation context')}
            </p>
          </div>
        </div>
        <div className='chatHeaderActions'>
          <button
            className='chatMenuBtn chatNewChatBtn'
            type='button'
            aria-label={t('Новый чат', 'New chat')}
            title={t('Новый чат', 'New chat')}
            onClick={onNewChat}
          >
            <ThemedIcon src={NewChatBtn} alt='' />
          </button>
          <button
            className='chatMenuBtn chatHistoryBtn'
            type='button'
            aria-label={t('История чатов', 'Chat history')}
            title={t('История чатов', 'Chat history')}
            onClick={onOpenHistory}
          >
            <ThemedIcon src={HistoryBtn} alt='' />
          </button>
        </div>
      </div>
      <div
        className='chatMessages'
        ref={listRef}
        onScroll={handleMessagesScroll}
        role='log'
        aria-live='polite'
        aria-relevant='additions'
        aria-label={t('Сообщения чата', 'Chat messages')}
      >
        {messages.map(m => (
          <div
            key={m.id}
            className={`chatRow ${m.role === 'user' ? 'chatRowUser' : ''}`}
          >
            <div
              className={`chatBubble ${
                m.role === 'user' ? 'chatBubbleUser' : 'chatBubbleAi'
              }${m.error ? ' chatBubbleError' : ''}`}
            >
              {m.role === 'user' && m.photoUrls?.length > 0 && (
                <div
                  className={`chatPhotoGrid ${
                    m.photoUrls.length > 1 ? 'chatPhotoGrid--multiple' : 'chatPhotoGrid--single'
                  }`}
                >
                  {m.photoUrls.map((url, index) => (
                    <img
                      key={`${m.id}-photo-${index}`}
                      className='chatPhoto'
                      src={url}
                      alt={t(`Фото растения ${index + 1}`, `Plant photo ${index + 1}`)}
                      loading='lazy'
                      onLoad={() => {
                        if (atBottomRef.current) scrollToBottom()
                      }}
                    />
                  ))}
                </div>
              )}
              {m.diagnosis ? (
                <DiagnosisCard diagnosis={m.diagnosis} />
              ) : m.role === 'user' ? (
                <p className='chatBubbleText'>{m.text}</p>
              ) : (
                <div className='chatBubbleText chatBubbleMarkdown'>
                  <MarkdownText text={m.text} />
                </div>
              )}
              {m.advice && (
                <div className='chatAiAdviceBox'>
                  <span className='chatAiAdviceLabel'>{t('Совет ИИ', 'AI advice')}</span>
                  <p className='chatAiAdviceText'>{m.advice}</p>
                </div>
              )}
              {m.role === 'assistant' && (m.diagnosis || m.fromPhoto) && (
                <div className='chatDiagnosisActions'>
                  {m.addedToPlant ? (
                    <>
                      <span className='chatDiagnosisAdded'>
                        {t(
                          `Фото добавлено в «${m.addedToPlant.name}»`,
                          `Photo added to “${m.addedToPlant.name}”`
                        )}
                      </span>
                      <button
                        type='button'
                        className='chatDiagnosisSecondary'
                        onClick={() => navigate(`/my-plants?plant=${m.addedToPlant.id}`)}
                      >
                        {t('К растению', 'Go to plant')}
                      </button>
                    </>
                  ) : (
                    <button
                      type='button'
                      className='chatDiagnosisAddBtn'
                      onClick={() => {
                        setPlantAttachError('')
                        setAddToPlantMessage(m)
                      }}
                    >
                      {t('Добавить в растение', 'Add to plant')}
                    </button>
                  )}
                </div>
              )}
              {m.error && (
                <div className='chatErrorActions'>
                  {m.retry && (
                    <button
                      type='button'
                      className='chatErrorRetry'
                      onClick={() => retryFailed(m)}
                      disabled={isTyping}
                    >
                      {t('Повторить', 'Retry')}
                    </button>
                  )}
                  <button
                    type='button'
                    className='chatErrorLink'
                    onClick={() => navigate('/my-plants')}
                  >
                    {t('Проверить в карточке растения', 'Check plant profile')}
                  </button>
                </div>
              )}
              {m.role === 'assistant' && m.id !== 'greeting' && !m.error && m.text && (
                <div className='chatAiActions'>
                  <button
                    type='button'
                    className={`chatAdviceToggle${adviceOpenId === m.id ? ' is-open' : ''}`}
                    aria-expanded={adviceOpenId === m.id}
                    onClick={() => {
                      setAdviceOpenId(current => (current === m.id ? null : m.id))
                    }}
                  >
                    {t('Применить совет', 'Apply advice')}
                  </button>
                  {adviceOpenId === m.id && (
                    <ApplyAdvicePanel
                      plants={plants}
                      suggestedPlantId={suggestedPlantIdFor(m.text)}
                      onSaved={handlePlantUpdated}
                      onAddPlant={() => navigate('/add-plant')}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {showStarters && (
          <div className='chatStarters' aria-label={t('Стартовые вопросы', 'Starter questions')}>
            <p className='chatStartersTitle'>
              {plants.length
                ? t('Спросите про свои растения', 'Ask about your plants')
                : t('С чего начать', 'Where to start')}
            </p>
            <div className='chatStartersList'>
              {starterPrompts.map(prompt => {
                const label = t(prompt.ru, prompt.en)
                return (
                  <button
                    key={prompt.ru}
                    type='button'
                    className='chatStarter'
                    onClick={() => sendMessage(label)}
                    disabled={isTyping}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {isLoadingHistory && !isTyping && (
          <div className='chatRow'>
            <div className='chatBubble chatBubbleAi chatBubbleTyping'>
              <span className='chatDot' />
              <span className='chatDot' />
              <span className='chatDot' />
              <span className='chatTypingLabel'>{t('Загружаю историю…', 'Loading history…')}</span>
            </div>
          </div>
        )}

        {isTyping && (
          <div className='chatRow chatRowTyping'>
            <div className='chatBubble chatBubbleAi chatBubbleTyping' aria-hidden='true'>
              <span className='chatDot' />
              <span className='chatDot' />
              <span className='chatDot' />
              <span className='chatTypingLabel'>
                {isAnalyzingPhoto ? t('Изучаю фото…', 'Analyzing photo…') : t('Печатает…', 'Typing…')}
              </span>
            </div>
            <button
              type='button'
              className='chatCancelBtn'
              onClick={cancelAiResponse}
            >
              {t('Отмена', 'Cancel')}
            </button>
          </div>
        )}
      </div>

      <span className='visuallyHidden' role='status' aria-live='polite'>
        {isTyping
          ? (isAnalyzingPhoto
            ? t('Изучаю фото растения…', 'Analyzing the plant photo…')
            : t('ИИ-помощник печатает ответ…', 'AI assistant is typing…'))
          : plantAttachBusy
            ? t('Сохраняю фото в растение…', 'Saving photo to plant…')
            : ''}
      </span>

      <div className='chatInputArea'>
        {attachError && (
          <p className='chatAttachError' role='alert'>{attachError}</p>
        )}
        {diagnosisFiles.length > 0 && (
          <div
            className='chatDiagnosisPreview'
            role='group'
            aria-label={t('Фото для диагностики', 'Photos for diagnosis')}
          >
            <div className='chatDiagnosisPreviewList'>
              {diagnosisPreviews.map((preview, index) => (
                <img
                  key={`${preview.file.name}-${index}`}
                  className='chatDiagnosisPreviewPhoto'
                  src={preview.url}
                  alt={t(`Фото для диагностики ${index + 1}`, `Diagnosis photo ${index + 1}`)}
                />
              ))}
            </div>
            <div className='chatDiagnosisPreviewBody'>
              <p className='chatDiagnosisPreviewText'>
                {t(
                  `${diagnosisFiles.length} ${photoWord(diagnosisFiles.length)} — посмотрю, что с растением. Чем больше ракурсов, тем точнее разбор.`,
                  `${diagnosisFiles.length} ${photoWord(diagnosisFiles.length)} — I'll take a look at what's going on with the plant. The more angles, the more accurate the analysis.`
                )}
              </p>
              <div className='chatDiagnosisPreviewButtons'>
                <button
                  type='button'
                  className='chatDiagnosisSend'
                  onClick={startDiagnosis}
                  disabled={isTyping}
                >
                  {t('Проверить по фото', 'Analyze photo')}
                </button>
                <button
                  type='button'
                  className='chatDiagnosisCancel'
                  onClick={() => setDiagnosisFiles([])}
                  disabled={isTyping}
                >
                  {t('Отмена', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        )}
        {attachedFiles.length > 0 && (
          <div className='chatAttachments'>
            <div className='chatAttachmentsList'>
              {attachedFiles.map((file, index) => (
                <div className='chatAttachmentChip' key={`${file.name}-${file.lastModified}-${index}`}>
                  <img
                    className='chatAttachmentThumb'
                    src={attachmentPreviews[index]?.url || Paperclip}
                    alt=''
                    aria-hidden='true'
                  />
                  <span className='chatAttachmentName' title={file.name}>
                    {file.name}
                  </span>
                  <button
                    type='button'
                    className='chatAttachmentRemove'
                    onClick={() => removeAttachedFile(index)}
                    aria-label={t(`Убрать ${file.name}`, `Remove ${file.name}`)}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <span className='chatAttachmentsCount'>
              {t(`${attachedFiles.length} из ${MAX_PHOTOS}`, `${attachedFiles.length} of ${MAX_PHOTOS}`)}
            </span>
          </div>
        )}
        <div className='chatComposerTools'>
          <button
            type='button'
            className='chatDiagnosisBtn'
            onClick={openDiagnosisPicker}
            disabled={isTyping}
            title={t('Диагностика по фото: 1–3 фото', 'Photo diagnosis: 1–3 photos')}
          >
            <img src={CameraIcon} alt='' aria-hidden='true' />
            <span>{t('Диагностика по фото', 'Photo diagnosis')}</span>
          </button>
          <span className='chatComposerHint'>{t('1–3 фото', '1–3 photos')}</span>
          <input
            ref={diagnosisInputRef}
            type='file'
            className='fileForAlice'
            accept='image/jpeg,image/png,image/webp,image/heic'
            multiple
            onChange={handleDiagnosisFiles}
            aria-label={t('Фото для диагностики, от 1 до 3', 'Photos for diagnosis, 1 to 3')}
            tabIndex={-1}
            disabled={isTyping}
          />
        </div>
        <div className='chatInputWrapper'>
          <label className='fileLabelForAlice'>
            <input
              type='file'
              className='fileForAlice'
              accept='image/jpeg,image/png,image/webp,image/heic'
              multiple
              onChange={handleFileChange}
              aria-label={t(
                `Прикрепить фото растения, до ${MAX_PHOTOS}`,
                `Attach up to ${MAX_PHOTOS} plant ${photoWord(MAX_PHOTOS)}`
              )}
              disabled={isTyping}
            />
            <img src={Paperclip} alt='' aria-hidden='true' />
          </label>
          <textarea
            ref={inputRef}
            className='chatInputField'
            aria-label={t('Сообщение ИИ-помощнику', 'Message to AI assistant')}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('Спросите про полив или фото', 'Ask about watering or send a photo')}
            rows={1}
            disabled={isTyping}
          />
          <button
            type='button'
            className='chatActionBtn'
            onClick={handleSend}
            disabled={isTyping || (!input.trim() && !attachedFiles.length)}
            aria-label={t('Отправить', 'Send')}
          >
            <img src={IconSend} alt='' />
          </button>
        </div>
      </div>

      {addToPlantMessage && (
        <AddToPlantDialog
          plants={plants}
          message={addToPlantMessage}
          busy={plantAttachBusy}
          error={plantAttachError}
          onSelect={plant => attachToPlant(addToPlantMessage, plant)}
          onClose={closeAddToPlant}
          onAddPlant={() => {
            setAddToPlantMessage(null)
            navigate('/add-plant')
          }}
        />
      )}
    </div>
  )
}

function Chat(props) {
  return <ChatSession key={props.sessionId || 'new'} {...props} />
}

export default Chat
