import { useCallback, useEffect, useRef, useState } from 'react'
import { API_URL } from '../../utils/api.js'
import { describeAiRequestError, fetchWithTimeout } from '../../utils/aiRequest.js'
import { t } from '../../i18n/ui.js'
import './wateringAdvice.css'
import './dark-theme.css'

const DAY_WORD_FORMS = ['день', 'дня', 'дней']

function pluralEn(count, one, many) {
    return Math.abs(Number(count)) === 1 ? one : many
}

function plural(count, forms) {
    const value = Math.abs(Number(count))
    if (!Number.isFinite(value)) return forms[2]
    const mod10 = value % 10
    const mod100 = value % 100
    if (mod10 === 1 && mod100 !== 11) return forms[0]
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return forms[1]
    return forms[2]
}

function currentIntervalLabel(intervalDays) {
    const value = Number(intervalDays)
    if (!Number.isInteger(value) || value < 1) return ''
    if (value === 1) return t('раз в день', 'once a day')
    return t(
        `раз в ${value} ${plural(value, DAY_WORD_FORMS)}`,
        `once every ${value} ${pluralEn(value, 'day', 'days')}`
    )
}

function WateringAdviceDialog({
    open,
    plantName = '',
    species = '',
    location = '',
    currentIntervalDays = null,
    onClose,
    onApply,
    onAnswersChange
}) {
    const [wateringAnswers, setWateringAnswers] = useState([])
    const [wateringMessages, setWateringMessages] = useState([])
    const [wateringAnswer, setWateringAnswer] = useState('')
    const [wateringRecommendation, setWateringRecommendation] = useState(null)
    const [wateringMaxQuestions, setWateringMaxQuestions] = useState(6)
    const [isAskingWateringAdvice, setIsAskingWateringAdvice] = useState(false)
    const [wateringAdviceError, setWateringAdviceError] = useState('')

    const wateringDialogSessionRef = useRef(0)
    const wateringMessagesEndRef = useRef(null)
    const wasOpenRef = useRef(false)
    const onCloseRef = useRef(onClose)
    const onApplyRef = useRef(onApply)
    const onAnswersChangeRef = useRef(onAnswersChange)

    useEffect(() => {
        onCloseRef.current = onClose
    }, [onClose])

    useEffect(() => {
        onApplyRef.current = onApply
    }, [onApply])

    useEffect(() => {
        onAnswersChangeRef.current = onAnswersChange
    }, [onAnswersChange])

    const closeWateringAdvice = useCallback(() => {
        wateringDialogSessionRef.current++
        setIsAskingWateringAdvice(false)
        onCloseRef.current?.()
    }, [])

    const requestWateringAdvice = useCallback(async (answers, sessionId, mode = 'auto') => {
        const plantNameValue = plantName.trim()
        const speciesValue = species.trim()
        const locationValue = location.trim()
        const payload = {
            name: plantNameValue,
            species: speciesValue,
            answers,
            mode
        }
        if (locationValue) payload.location = locationValue

        setIsAskingWateringAdvice(true)
        setWateringAdviceError('')
        try {
            const response = await fetchWithTimeout(`${API_URL}/plants/watering-advice`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
            })
            const data = await response.json().catch(() => ({}))
            if (!response.ok) {
                throw new Error(data.message || t('Не удалось получить рекомендацию', 'Couldn’t get a recommendation'))
            }
            if (wateringDialogSessionRef.current !== sessionId) return

            if (Number.isInteger(data.maxQuestions) && data.maxQuestions > 0) {
                setWateringMaxQuestions(data.maxQuestions)
            }

            if (data.type === 'question' && typeof data.question === 'string') {
                setWateringMessages(messages => [...messages, {
                    role: 'assistant',
                    text: data.question,
                    options: Array.isArray(data.options)
                        ? data.options.filter(option => typeof option === 'string' && option.trim()).slice(0, 4)
                        : []
                }])
            } else if (
                data.type === 'recommendation' &&
                Number.isInteger(data.intervalDays) &&
                data.intervalDays >= 1 &&
                data.intervalDays <= 365 &&
                typeof data.reason === 'string'
            ) {
                setWateringRecommendation(data)
            } else {
                throw new Error(t(
                    'ИИ прислал некорректную рекомендацию. Попробуйте ещё раз.',
                    'The AI returned an invalid recommendation. Try again.'
                ))
            }
        } catch (error) {
            if (wateringDialogSessionRef.current !== sessionId) return
            console.error('Ошибка рекомендации частоты полива:', error)
            setWateringAdviceError(describeAiRequestError(
                error,
                t('Не удалось получить рекомендацию', 'Couldn’t get a recommendation')
            ))
        } finally {
            if (wateringDialogSessionRef.current === sessionId) {
                setIsAskingWateringAdvice(false)
            }
        }
    }, [plantName, species, location])

    useEffect(() => {
        if (!open) {
            wasOpenRef.current = false
            return
        }
        if (wasOpenRef.current) return
        wasOpenRef.current = true

        const sessionId = wateringDialogSessionRef.current + 1
        wateringDialogSessionRef.current = sessionId
        setWateringAnswers([])
        setWateringMessages([])
        setWateringAnswer('')
        setWateringRecommendation(null)
        setWateringAdviceError('')
        onAnswersChangeRef.current?.([])
        requestWateringAdvice([], sessionId)
    }, [open, requestWateringAdvice])

    useEffect(() => {
        if (!open) return
        wateringMessagesEndRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
    }, [open, isAskingWateringAdvice, wateringMessages, wateringRecommendation])

    const sendWateringAnswer = (rawAnswer, mode = 'auto') => {
        const answer = String(rawAnswer || '').trim()
        const lastQuestion = [...wateringMessages].reverse().find(
            message => message.role === 'assistant'
        )?.text
        const skip = mode === 'recommendation' && !answer
        if (!lastQuestion || isAskingWateringAdvice) return
        if (!answer && !skip) return

        const answerText = answer || 'Пропустить вопрос'
        const nextAnswers = [...wateringAnswers, {
            question: lastQuestion,
            answer: answerText
        }]
        const sessionId = wateringDialogSessionRef.current
        setWateringAnswers(nextAnswers)
        setWateringMessages(messages => [
            ...messages.map(message => ({ ...message, options: [] })),
            { role: 'user', text: answerText }
        ])
        setWateringAnswer('')
        setWateringAdviceError('')
        setWateringRecommendation(null)
        onAnswersChangeRef.current?.(nextAnswers)
        requestWateringAdvice(nextAnswers, sessionId, mode)
    }

    const submitWateringAnswer = event => {
        event.preventDefault()
        sendWateringAnswer(wateringAnswer)
    }

    const skipWateringQuestions = () => {
        sendWateringAnswer('', 'recommendation')
    }

    const refineWateringAdvice = () => {
        if (wateringAnswers.length >= wateringMaxQuestions || isAskingWateringAdvice) return
        setWateringRecommendation(null)
        setWateringAdviceError('')
        requestWateringAdvice(wateringAnswers, wateringDialogSessionRef.current, 'question')
    }

    const applyWateringRecommendation = () => {
        if (!wateringRecommendation) return
        onApplyRef.current?.(wateringRecommendation.intervalDays)
        closeWateringAdvice()
    }

    if (!open) return null

    const lastWateringMessage = wateringMessages[wateringMessages.length - 1]
    const currentQuestionOptions = lastWateringMessage?.role === 'assistant'
        ? (lastWateringMessage.options || [])
        : []
    const speciesLabel = species.trim()
    const locationLabel = location.trim()
    const intervalLabel = currentIntervalLabel(currentIntervalDays)
    const maxQuestionsReached = wateringAnswers.length >= wateringMaxQuestions
    const confidenceText =
        wateringRecommendation?.confidence === 'high'
            ? t('высокая — условий достаточно для точного ориентира', 'high — there’s enough information for an accurate estimate')
            : wateringRecommendation?.confidence === 'medium'
                ? t('средняя — условия типичные, но уточнены не все', 'medium — the conditions are typical, but not all were clarified')
                : t('низкая — данных мало, ориентир самый осторожный', 'low — there’s little data, so the estimate is the most cautious')

    return (
        <div
            className='wateringAdviceOverlay'
            onMouseDown={event => {
                if (event.target === event.currentTarget && !isAskingWateringAdvice) {
                    closeWateringAdvice()
                }
            }}
        >
            <section
                className='wateringAdviceDialog'
                role='dialog'
                aria-modal='true'
                aria-labelledby='wateringAdviceTitle'
                aria-describedby='wateringAdviceDescription'
            >
                <header className='wateringAdviceHeader'>
                    <div>
                        <h2 id='wateringAdviceTitle'>{t('Подберём график полива', 'Let’s find a watering schedule')}</h2>
                        <p id='wateringAdviceDescription'>
                            {t(
                                'Ответьте на несколько вопросов. Рекомендация будет ориентировочной.',
                                'Answer a few questions. The recommendation is an estimate.'
                            )}
                            {intervalLabel && t(` Сейчас: ${intervalLabel}.`, ` Currently: ${intervalLabel}.`)}
                        </p>
                    </div>
                    <button
                        type='button'
                        className='wateringAdviceClose'
                        onClick={closeWateringAdvice}
                        aria-label={t('Закрыть диалог', 'Close dialog')}
                    >
                        ×
                    </button>
                </header>
                <div className='wateringAdviceMessages' aria-live='polite'>
                    <p className='wateringAdvicePlant'>
                        {t('Растение:', 'Plant:')} <strong>{plantName.trim()}</strong>
                        {speciesLabel && ` · ${speciesLabel}`}
                        {locationLabel && ` · ${locationLabel}`}
                    </p>
                    <div className='wateringAdviceMessage assistant'>
                        {intervalLabel
                            ? t(
                                'Пересмотрю интервал с учётом условий растения. Это не заменяет проверку влажности грунта.',
                                'I’ll review the interval based on the plant’s conditions. This doesn’t replace checking the soil moisture.'
                            )
                            : t(
                                'Подберу стартовый интервал с учётом условий. Это не заменяет проверку влажности грунта.',
                                'I’ll pick a starting interval based on the conditions. This doesn’t replace checking the soil moisture.'
                            )}
                    </div>
                    {wateringMessages.map((message, index) => (
                        <div
                            key={`${message.role}-${index}`}
                            className={`wateringAdviceMessage ${message.role}`}
                        >
                            {message.text}
                        </div>
                    ))}
                    {isAskingWateringAdvice && (
                        <div className='wateringAdviceMessage assistant' role='status'>
                            {t('Подбираю следующий вопрос…', 'Choosing the next question…')}
                        </div>
                    )}
                    {wateringRecommendation && (
                        <div className='wateringRecommendation' role='status'>
                            <p className='wateringRecommendationInterval'>
                                {wateringRecommendation.intervalDays === 1
                                    ? t('Ориентир: раз в 1 дн.', 'Estimate: once a day.')
                                    : t(
                                        `Ориентир: раз в ${wateringRecommendation.intervalDays} дн.`,
                                        `Estimate: once every ${wateringRecommendation.intervalDays} ${pluralEn(wateringRecommendation.intervalDays, 'day', 'days')}.`
                                    )}
                            </p>
                            <p>{wateringRecommendation.reason}</p>
                            <p className='wateringRecommendationConfidence'>
                                {t(
                                    `Уверенность: ${confidenceText}. Проверяйте, просох ли грунт, и корректируйте график.`,
                                    `Confidence: ${confidenceText}. Check whether the soil is dry and adjust the schedule.`
                                )}
                            </p>
                            <div className='wateringRecommendationActions'>
                                <button
                                    type='button'
                                    className='wateringRecommendationApply'
                                    onClick={applyWateringRecommendation}
                                >
                                    {t('Применить интервал', 'Apply interval')}
                                </button>
                                {wateringAnswers.length < 4 && (
                                    <button
                                        type='button'
                                        className='wateringRecommendationRefine'
                                        onClick={refineWateringAdvice}
                                        disabled={isAskingWateringAdvice}
                                    >
                                        {t('Уточнить условия', 'Refine the conditions')}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                    <div ref={wateringMessagesEndRef} />
                </div>
                {wateringAdviceError && (
                    <div className='wateringAdviceError' role='alert'>
                        <p>{wateringAdviceError}</p>
                        <button
                            type='button'
                            onClick={() => requestWateringAdvice(wateringAnswers, wateringDialogSessionRef.current, 'auto')}
                            disabled={isAskingWateringAdvice}
                        >
                            {t('Попробовать ещё раз', 'Try again')}
                        </button>
                    </div>
                )}
                {!wateringRecommendation && currentQuestionOptions.length > 0 && (
                    <div className='wateringAdviceOptions' role='group' aria-label={t('Варианты ответа', 'Answer options')}>
                        {currentQuestionOptions.map(option => (
                            <button
                                key={option}
                                type='button'
                                onClick={() => sendWateringAnswer(option)}
                                disabled={isAskingWateringAdvice}
                            >
                                {option}
                            </button>
                        ))}
                    </div>
                )}
                {!wateringRecommendation && (
                    <form className='wateringAdviceReply' onSubmit={submitWateringAnswer}>
                        <label htmlFor='wateringAdviceAnswer'>
                            {maxQuestionsReached
                                ? t('Получаем рекомендацию', 'Getting a recommendation')
                                : t('Ваш ответ или свой вариант', 'Your answer or your own option')}
                        </label>
                        <textarea
                            id='wateringAdviceAnswer'
                            value={wateringAnswer}
                            onChange={event => setWateringAnswer(event.target.value)}
                            maxLength={500}
                            rows={3}
                            placeholder={t(
                                'Например: стоит на южном окне, грунт просыхает за 4 дня',
                                'For example: it’s on a south-facing window and the soil dries out in 4 days'
                            )}
                            disabled={
                                isAskingWateringAdvice ||
                                Boolean(wateringAdviceError) ||
                                wateringAnswers.length >= wateringMaxQuestions ||
                                !wateringMessages.some(message => message.role === 'assistant')
                            }
                        />
                        <div className='wateringAdviceFooter'>
                            <span>
                                {t(
                                    `${wateringAnswers.length}/${wateringMaxQuestions} уточнений${wateringAnswers.length >= 3 ? ' — дальше уже будет рекомендация' : ''}`,
                                    `${wateringAnswers.length}/${wateringMaxQuestions} follow-ups${wateringAnswers.length >= 3 ? ' — the next step will be a recommendation' : ''}`
                                )}
                            </span>
                            <div className='wateringAdviceFooterButtons'>
                                <button
                                    type='button'
                                    className='wateringAdviceSkip'
                                    onClick={skipWateringQuestions}
                                    disabled={
                                        isAskingWateringAdvice ||
                                        Boolean(wateringAdviceError) ||
                                        wateringAnswers.length >= wateringMaxQuestions ||
                                        !wateringMessages.some(message => message.role === 'assistant')
                                    }
                                >
                                    {t('Хватит вопросов', 'Enough questions')}
                                </button>
                                <button
                                    type='submit'
                                    disabled={
                                        !wateringAnswer.trim() ||
                                        isAskingWateringAdvice ||
                                        Boolean(wateringAdviceError) ||
                                        wateringAnswers.length >= wateringMaxQuestions
                                    }
                                >
                                    {t('Ответить', 'Answer')}
                                </button>
                            </div>
                        </div>
                    </form>
                )}
            </section>
        </div>
    )
}

export default WateringAdviceDialog
