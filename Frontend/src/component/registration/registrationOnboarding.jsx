import { useEffect, useRef } from 'react'
import { PLANT_COUNT_PRESETS } from '../../utils/registrationOnboarding.js'
import { getUiLang, t } from '../../i18n/ui.js'
import './registrationOnboarding.css'

const PRESET_EN = {
    'one-three': { label: '1–3', description: 'A couple of favorite plants' },
    'four-ten': { label: '4–10', description: 'A small collection' },
    many: { label: 'Many', description: 'More than 10 — a whole garden' }
}

function answersLabel(count) {
    const value = Math.abs(Number(count)) || 0
    if (getUiLang() === 'en') {
        return `${value} ${value === 1 ? 'answer' : 'answers'}`
    }
    const mod100 = value % 100
    const mod10 = value % 10
    if (mod100 >= 11 && mod100 <= 14) return `${value} ответов`
    if (mod10 === 1 && mod100 !== 11) return `${value} ответ`
    if (mod10 >= 2 && mod10 <= 4) return `${value} ответа`
    return `${value} ответов`
}

function plantsLabel(count) {
    const value = Math.abs(Number(count)) || 0
    if (getUiLang() === 'en') {
        return `${value} ${value === 1 ? 'plant' : 'plants'}`
    }
    const mod100 = value % 100
    const mod10 = value % 10
    if (mod100 >= 11 && mod100 <= 14) return `${value} растений`
    if (mod10 === 1) return `${value} растение`
    if (mod10 >= 2 && mod10 <= 4) return `${value} растения`
    return `${value} растений`
}

function RegistrationOnboarding({
    carriedChatAnswers = 0,
    guestChatLinked = false,
    wantedPlantsCount = 0,
    onFinish
}) {
    const dialogRef = useRef(null)
    const carried = Number(carriedChatAnswers) > 0 ? Number(carriedChatAnswers) : 0
    const wanted = Number(wantedPlantsCount) > 0 ? Number(wantedPlantsCount) : 0
    const chatLinked = guestChatLinked === true
    const isEnglish = getUiLang() === 'en'

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog) return undefined

        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'

        const preset = dialog.querySelector('.registrationOnboardingPreset')
        if (preset) preset.focus()

        return () => {
            document.body.style.overflow = previousOverflow
        }
    }, [])

    const handleKeyDown = event => {
        if (event.key === 'Escape') {
            event.stopPropagation()
            onFinish({ skip: true })
            return
        }

        if (event.key !== 'Tab') return

        const dialog = dialogRef.current
        if (!dialog) return

        const focusable = Array.from(
            dialog.querySelectorAll('button:not([disabled])')
        )
        if (!focusable.length) return

        const first = focusable[0]
        const last = focusable[focusable.length - 1]

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault()
            last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault()
            first.focus()
        }
    }

    return (
        <div className='registrationOnboardingOverlay'>
            <section
                className='registrationOnboardingCard'
                role='dialog'
                aria-modal='true'
                aria-labelledby='registrationOnboardingTitle'
                aria-describedby='registrationOnboardingDescription'
                ref={dialogRef}
                onKeyDown={handleKeyDown}
            >
                <p className='registrationOnboardingEyebrow'>
                    {t('Аккаунт создан', 'Account created')}
                </p>
                <h2 id='registrationOnboardingTitle'>
                    {t('Сколько у вас растений?', 'How many plants do you have?')}
                </h2>
                <p id='registrationOnboardingDescription'>
                    {t(
                        'Подскажем, с чего начать: интервал полива, напоминания и первые шаги в «Лейке» — под размер вашего сада.',
                        'We will suggest where to start: watering intervals, reminders and first steps in Watered — tailored to the size of your garden.'
                    )}
                </p>

                {carried > 0 && (
                    <p className='registrationOnboardingCarry' role='status'>
                        <span aria-hidden='true'>✦</span>
                        <span>
                            {chatLinked
                                ? (
                                    <>
                                        <strong>
                                            {t(
                                                'Ваши вопросы и диагноз уже в аккаунте.',
                                                'Your questions and diagnosis are already in your account.'
                                            )}
                                        </strong>{' '}
                                        {t(
                                            `Перенесли ${answersLabel(carried)} из демо-чата Алисы.`,
                                            `We moved ${answersLabel(carried)} from Alice's demo chat.`
                                        )}
                                    </>
                                    )
                                : (
                                    <>
                                        <strong>
                                            {t(
                                                'Вопросы и диагноз сохранены на этом устройстве.',
                                                'Your questions and diagnosis are saved on this device.'
                                            )}
                                        </strong>{' '}
                                        {t(
                                            `${answersLabel(carried)} из демо-чата Алисы остаются в памяти браузера — перенесём их в аккаунт, когда сервер подтвердит перенос.`,
                                            `${answersLabel(carried)} from Alice's demo chat ${carried === 1 ? 'stays' : 'stay'} in your browser's memory — we will move ${carried === 1 ? 'it' : 'them'} to your account when the server confirms the transfer.`
                                        )}
                                    </>
                                    )}
                        </span>
                    </p>
                )}

                {wanted > 0 && (
                    <p className='registrationOnboardingGarden' role='status'>
                        <span aria-hidden='true'>✦</span>
                        <span>
                            <strong>
                                {t(
                                    'Растения из общего сада ждут.',
                                    'Plants from the shared garden are waiting.'
                                )}
                            </strong>{' '}
                            {t(
                                `Перенесём ${plantsLabel(wanted)} — нажмите «Добавить», и мы откроем добавление с уже отмеченными растениями.`,
                                `We will move ${plantsLabel(wanted)} — tap “Add” and we will open the add form with ${wanted === 1 ? 'the plant' : 'the plants'} already selected.`
                            )}
                        </span>
                    </p>
                )}

                <div
                    className='registrationOnboardingPresets'
                    role='group'
                    aria-label={t('Количество растений', 'Number of plants')}
                >
                    {PLANT_COUNT_PRESETS.map(preset => {
                        const localizedPreset = isEnglish
                            ? PRESET_EN[preset.id] || preset
                            : preset
                        return (
                            <button
                                type='button'
                                key={preset.id}
                                className='registrationOnboardingPreset'
                                onClick={() => onFinish({ preset: preset.id })}
                            >
                                <span className='registrationOnboardingPresetLabel'>
                                    {localizedPreset.label}
                                </span>
                                <span className='registrationOnboardingPresetHint'>
                                    {localizedPreset.description}
                                </span>
                            </button>
                        )
                    })}
                </div>

                <div className='registrationOnboardingActions'>
                    {wanted > 0 && (
                        <button
                            type='button'
                            className='registrationOnboardingChat'
                            onClick={() => onFinish({ transferWanted: true })}
                        >
                            {t(
                                `Добавить ${plantsLabel(wanted)} из общего сада`,
                                `Add ${plantsLabel(wanted)} from the shared garden`
                            )}
                        </button>
                    )}
                    {carried > 0 && (
                        <button
                            type='button'
                            className='registrationOnboardingChat'
                            onClick={() => onFinish({ openChat: true })}
                        >
                            {t('Открыть чат с Алисой', 'Open chat with Alice')}
                        </button>
                    )}
                    <button
                        type='button'
                        className='registrationOnboardingSkip'
                        onClick={() => onFinish({ skip: true })}
                    >
                        {t('Пропустить', 'Skip')}
                    </button>
                </div>
            </section>
        </div>
    )
}

export default RegistrationOnboarding
