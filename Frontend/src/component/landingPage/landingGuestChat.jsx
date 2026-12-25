import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isApiError, sendGuestChatMessage } from '../../utils/api.js'
import {
    GUEST_CHAT_SAVE_PROMPT_AFTER_ANSWERS,
    appendGuestChatMessage,
    countGuestChatAnswers,
    guestChatStorageKey,
    readGuestChatHistory,
    saveGuestChatHistory
} from '../../utils/guestChat.js'
import { trackEvent } from '../../utils/productEvents.js'
import {
    GUEST_CHAT_GREETING as EN_GREETING,
    GUEST_CHAT_SAVE_PROMPT_AFTER_ANSWERS as EN_SAVE_PROMPT_AFTER_ANSWERS,
    GUEST_CHAT_SUGGESTIONS as EN_SUGGESTIONS,
    MAX_QUESTION_LENGTH as EN_MAX_QUESTION_LENGTH
} from './en/enGuestChatData.js'
import './landingGuestChat.css'

const MAX_QUESTION_LENGTH = 1000
const GREETING =
    'Здравствуйте! Я Алиса, помощник «Лейки». Спросите про полив, свет или почему желтеют листья — отвечу без регистрации.'

const SUGGESTIONS = [
    'Как часто поливать монстеру?',
    'Почему желтеют листья у фикуса?',
    'Сколько света нужно сансевиерии?'
]

const CYRILLIC = /[А-Яа-яЁё]/

const COPY = {
    ru: {
        lang: 'ru',
        titleId: 'landingGuestChatTitle',
        inputId: 'landing-guest-chat-input',
        inputName: 'guest-chat-question',
        greeting: GREETING,
        suggestions: SUGGESTIONS,
        maxQuestionLength: MAX_QUESTION_LENGTH,
        savePromptAfterAnswers: GUEST_CHAT_SAVE_PROMPT_AFTER_ANSWERS,
        eyebrow: 'Попробуйте до регистрации',
        title: 'Спросите о своих растениях',
        lead: 'Опишите, что происходит с растением, или спросите, как часто его поливать. ИИ-помощник «Лейки» ответит сразу — без аккаунта.',
        facts: [
            'Достаточно вопроса словами — фото не обязательно.',
            'Гостю доступно до 40 вопросов в день.',
            'После трёх ответов предложим сохранить переписку в аккаунте.'
        ],
        panelAria: 'Гостевой чат с ИИ-помощником «Лейки»',
        assistantName: 'Алиса',
        assistantRole: 'Помощник «Лейки» · онлайн',
        counter: count => `Ответов: ${count}`,
        counterEmpty: 'Без регистрации',
        logAria: 'Переписка с Алисой',
        typing: 'Алиса печатает…',
        suggestionsAria: 'Примеры вопросов',
        retry: 'Повторить вопрос',
        registerLink: 'Создать аккаунт и сохранить вопросы',
        inputLabel: 'Ваш вопрос о растении',
        placeholder: 'Например: почему желтеют листья у фикуса?',
        sending: 'Ждём ответ…',
        send: 'Спросить',
        saveStrong: 'Сохраните вопросы и продолжите.',
        saveText: 'Переписка и рекомендации перенесутся в новый аккаунт — начинать заново не придётся.',
        saveAction: 'Сохранить и продолжить',
        policyBefore: 'Ответы ИИ — ориентир по уходу, а не диагноз. Регистрация бесплатная,',
        policyLink: 'начать можно за минуту',
        policyAfter: '.',
        tooLong: 'Вопрос слишком длинный: до 1000 символов. Сократите его.'
    },
    en: {
        lang: 'en',
        titleId: 'enLandingGuestChatTitle',
        inputId: 'en-landing-guest-chat-input',
        inputName: 'en-guest-chat-question',
        greeting: EN_GREETING,
        suggestions: EN_SUGGESTIONS,
        maxQuestionLength: EN_MAX_QUESTION_LENGTH,
        savePromptAfterAnswers: EN_SAVE_PROMPT_AFTER_ANSWERS,
        eyebrow: 'Try it before you sign up',
        title: 'Ask about your plants',
        lead: "Describe what is going on with a plant, or ask how often to water it. Try Watered's AI assistant right here — no account needed.",
        facts: [
            'Just ask in plain words — no photo required.',
            'Guests get up to 40 questions a day in the app.',
            'After three answers, we will offer to save your chat to an account.'
        ],
        panelAria: "Guest chat with Watered's AI assistant",
        assistantName: 'Alice',
        assistantRole: "Watered's assistant · online",
        counter: count => `Answers: ${count}`,
        counterEmpty: 'No sign-up needed',
        logAria: 'Conversation with Alice',
        typing: 'Alice is typing…',
        suggestionsAria: 'Example questions',
        retry: 'Try again',
        registerLink: 'Create an account and save your questions',
        inputLabel: 'Your plant question',
        placeholder: 'For example: why are my ficus leaves turning yellow?',
        sending: 'Waiting…',
        send: 'Ask',
        saveStrong: 'Save your questions and keep going.',
        saveText: "Your chat and recommendations will carry over to your new account — you won't have to start over.",
        saveAction: 'Save and continue',
        policyBefore: 'AI answers are care guidance, not a diagnosis. The app interface is currently in Russian. Registration is free, and',
        policyLink: 'you can get started in a minute',
        policyAfter: '.',
        tooLong: 'That question is a little long — please keep it under 1,000 characters.'
    }
}

function englishServerMessage(error, fallback) {
    const message = typeof error?.message === 'string' ? error.message.trim() : ''
    return message && !CYRILLIC.test(message) ? message : fallback
}

function describeChatError(error, lang = 'ru') {
    const status = Number(error?.status) || 0

    if (lang === 'en') {
        if (error?.code === 'timeout') {
            return {
                kind: 'unavailable',
                message:
                    'Alice did not answer in time. Check your connection and try again — your question was not lost.'
            }
        }

        if (error?.code === 'network') {
            return {
                kind: 'unavailable',
                message:
                    "We couldn't reach the server. Check your connection and try again — or create an account and we'll save your questions."
            }
        }

        if (status === 401) {
            return {
                kind: 'auth',
                message:
                    'The guest chat could not be opened. Sign in or create an account — Alice can answer your questions there.'
            }
        }

        if (status === 429) {
            return {
                kind: 'limit',
                message: englishServerMessage(
                    error,
                    "You've reached today's guest question limit. Create an account to keep going."
                )
            }
        }

        if (status === 503) {
            return {
                kind: 'unavailable',
                message: englishServerMessage(
                    error,
                    "Alice is temporarily unavailable. Try again a little later — or create an account and we'll keep your questions."
                )
            }
        }

        if (isApiError(error) && error.message) {
            return {
                kind: 'error',
                message: englishServerMessage(
                    error,
                    'Something went wrong while getting an answer. Check your connection and try again.'
                )
            }
        }

        return {
            kind: 'error',
            message:
                'Something went wrong while getting an answer. Check your connection and try again.'
        }
    }

    if (error?.code === 'timeout') {
        return {
            kind: 'unavailable',
            message:
                'Алиса не успела ответить. Проверьте связь и попробуйте ещё раз — ваш вопрос не потерялся.'
        }
    }

    if (error?.code === 'network') {
        return {
            kind: 'unavailable',
            message:
                'Не удалось связаться с сервером. Проверьте подключение и попробуйте ещё раз — или создайте аккаунт, и мы сохраним вопросы.'
        }
    }

    if (status === 401) {
        return {
            kind: 'auth',
            message:
                'Гостевой чат не открылся. Войдите или создайте аккаунт — там Алиса ответит на ваши вопросы.'
        }
    }

    if (status === 429) {
        return {
            kind: 'limit',
            message:
                error?.message ||
                'На сегодня лимит вопросов без регистрации исчерпан. Создайте аккаунт, чтобы продолжить.'
        }
    }

    if (status === 503) {
        return {
            kind: 'unavailable',
            message:
                error?.message ||
                'Алиса временно недоступна. Попробуйте чуть позже — или создайте аккаунт, и мы сохраним ваши вопросы.'
        }
    }

    if (isApiError(error) && error.message) {
        return { kind: 'error', message: error.message }
    }

    return {
        kind: 'error',
        message:
            'Не получилось получить ответ. Проверьте подключение и попробуйте ещё раз.'
    }
}

function canRetryChatError(error) {
    return error?.kind === 'unavailable' || error?.kind === 'error'
}

function LandingGuestChat({ lang = 'ru' }) {
    const copy = COPY[lang] ?? COPY.ru
    const storageKey = guestChatStorageKey(lang)

    const [messages, setMessages] = useState(() => [
        { id: 'greeting', role: 'assistant', text: copy.greeting }
    ])
    const [input, setInput] = useState('')
    const [isSending, setIsSending] = useState(false)
    const [error, setError] = useState(null)
    const [answerCount, setAnswerCount] = useState(0)
    const [lastQuestion, setLastQuestion] = useState('')
    const storedRef = useRef({ version: 1, sessionId: null, messages: [] })
    const sessionIdRef = useRef(null)
    const idRef = useRef(0)
    const hydratedRef = useRef(false)
    const requestRef = useRef(null)
    const logRef = useRef(null)

    useEffect(() => {
        if (hydratedRef.current) return
        hydratedRef.current = true

        const stored = readGuestChatHistory({ storageKey })
        if (!stored.messages.length) return

        storedRef.current = stored
        sessionIdRef.current = stored.sessionId
        setMessages(previous => [
            ...previous,
            ...stored.messages.map(message => ({
                id: `stored-${++idRef.current}`,
                role: message.role,
                text: message.text
            }))
        ])
        setAnswerCount(countGuestChatAnswers(stored))
    }, [storageKey])

    useEffect(() => {
        return () => {
            requestRef.current?.abort()
        }
    }, [])

    useEffect(() => {
        const log = logRef.current
        if (!log) return
        log.scrollTop = log.scrollHeight
    }, [messages, isSending])

    const requestAnswer = async question => {
        setIsSending(true)
        setError(null)
        setLastQuestion(question)

        const controller = new AbortController()
        requestRef.current = controller

        try {
            const answer = await sendGuestChatMessage({
                message: question,
                sessionId: sessionIdRef.current,
                lang: copy.lang,
                signal: controller.signal
            })

            if (answer.sessionId) sessionIdRef.current = answer.sessionId

            setMessages(previous => [
                ...previous,
                {
                    id: `answer-${++idRef.current}`,
                    role: 'assistant',
                    text: answer.text
                }
            ])

            let history = appendGuestChatMessage(storedRef.current, {
                role: 'user',
                text: question
            })
            history = appendGuestChatMessage(history, {
                role: 'assistant',
                text: answer.text
            })
            history.sessionId = sessionIdRef.current
            storedRef.current = history
            saveGuestChatHistory(history, { storageKey })
            setAnswerCount(countGuestChatAnswers(history))
            setLastQuestion('')
            trackEvent('chat_message', { hasPhoto: false, isGuest: true })
        } catch (requestError) {
            if (requestError?.name === 'AbortError' || requestError?.code === 'aborted') {
                return
            }
            setError(describeChatError(requestError, copy.lang))
        } finally {
            requestRef.current = null
            setIsSending(false)
        }
    }

    const sendMessage = rawQuestion => {
        const question = (rawQuestion ?? input).trim()
        if (!question || isSending) return

        if (question.length > copy.maxQuestionLength) {
            setError({
                kind: 'validation',
                message: copy.tooLong
            })
            return
        }

        setInput('')
        setError(null)
        setMessages(previous => [
            ...previous,
            { id: `question-${++idRef.current}`, role: 'user', text: question }
        ])
        void requestAnswer(question)
    }

    const handleSubmit = event => {
        event.preventDefault()
        sendMessage()
    }

    const retryLastQuestion = () => {
        if (!lastQuestion || isSending) return
        void requestAnswer(lastQuestion)
    }

    const showSuggestions = messages.length === 1 && !isSending
    const showSaveCta = answerCount >= copy.savePromptAfterAnswers

    return (
        <section className='landingGuestChat' aria-labelledby={copy.titleId}>
            <div className='landingGuestChatIntro'>
                <p className='landingEyebrow'>{copy.eyebrow}</p>
                <h2 id={copy.titleId}>{copy.title}</h2>
                <p className='landingGuestChatLead'>{copy.lead}</p>
                <ul className='landingGuestChatFacts'>
                    {copy.facts.map(fact => (
                        <li key={fact}>{fact}</li>
                    ))}
                </ul>
            </div>

            <div
                className='landingChatPanel'
                role='group'
                aria-label={copy.panelAria}
            >
                <div className='landingChatHeader'>
                    <span className='landingChatAvatar' aria-hidden='true'>
                        ✦
                    </span>
                    <span className='landingChatHeaderText'>
                        <strong>{copy.assistantName}</strong>
                        <small>{copy.assistantRole}</small>
                    </span>
                    <span className='landingChatCounter'>
                        {answerCount > 0
                            ? copy.counter(answerCount)
                            : copy.counterEmpty}
                    </span>
                </div>

                <div
                    className='landingChatLog'
                    role='log'
                    aria-live='polite'
                    aria-relevant='additions'
                    aria-busy={isSending}
                    aria-label={copy.logAria}
                    ref={logRef}
                >
                    {messages.map(message => (
                        <p
                            key={message.id}
                            className={`landingChatMessage landingChatMessage-${message.role}`}
                        >
                            {message.text}
                        </p>
                    ))}
                    {isSending && (
                        <p className='landingChatMessage landingChatMessage-assistant landingChatTyping'>
                            <span aria-hidden='true'>{copy.typing}</span>
                            <span className='landingChatDots' aria-hidden='true'>
                                <i />
                                <i />
                                <i />
                            </span>
                        </p>
                    )}
                </div>

                {showSuggestions && (
                    <div
                        className='landingChatSuggestions'
                        role='group'
                        aria-label={copy.suggestionsAria}
                    >
                        {copy.suggestions.map(suggestion => (
                            <button
                                key={suggestion}
                                type='button'
                                className='landingChatSuggestion'
                                onClick={() => sendMessage(suggestion)}
                            >
                                {suggestion}
                            </button>
                        ))}
                    </div>
                )}

                {error && (
                    <div className='landingChatError' role='alert'>
                        <p>{error.message}</p>
                        <div className='landingChatErrorActions'>
                            {lastQuestion && canRetryChatError(error) && (
                                <button
                                    type='button'
                                    className='landingChatRetry'
                                    onClick={retryLastQuestion}
                                    disabled={isSending}
                                >
                                    {copy.retry}
                                </button>
                            )}
                            <Link className='landingChatRegisterLink' to='/register'>
                                {copy.registerLink}
                            </Link>
                        </div>
                    </div>
                )}

                <form className='landingChatForm' onSubmit={handleSubmit}>
                    <label className='landingChatInputLabel' htmlFor={copy.inputId}>
                        {copy.inputLabel}
                    </label>
                    <div className='landingChatFormRow'>
                        <input
                            id={copy.inputId}
                            className='landingChatInput'
                            type='text'
                            name={copy.inputName}
                            placeholder={copy.placeholder}
                            autoComplete='off'
                            maxLength={copy.maxQuestionLength}
                            value={input}
                            disabled={isSending}
                            onChange={event => setInput(event.target.value)}
                        />
                        <button
                            type='submit'
                            className='landingChatSend'
                            disabled={isSending || !input.trim()}
                        >
                            {isSending ? copy.sending : copy.send}
                        </button>
                    </div>
                </form>

                {showSaveCta && (
                    <div className='landingChatSave'>
                        <p>
                            <strong>{copy.saveStrong}</strong> {copy.saveText}
                        </p>
                        <Link className='landingChatSaveAction' to='/register'>
                            {copy.saveAction}
                        </Link>
                    </div>
                )}

                <p className='landingChatPolicy'>
                    {copy.policyBefore}{' '}
                    <Link to='/register'>{copy.policyLink}</Link>
                    {copy.policyAfter}
                </p>
            </div>
        </section>
    )
}

export default LandingGuestChat
