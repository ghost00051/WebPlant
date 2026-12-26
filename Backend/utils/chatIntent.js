import { appTimeZone, describePlantDay, diffLocalDays, localDayKey } from './localDay.js'
import { CHAT_LANG_EN } from './chatLang.js'

export { describePlantDay }

const MAX_LOCAL_COMMAND_LENGTH = 120

const POLITE_PREFIX = /^(?:алиса|лейка|пожалуйста|скажи|подскажи|покажи-ка|покажи|ну|а)[\s,]+/
const EN_POLITE_PREFIX = /^(?:alice|lejka|watered|please|hey|hi|hello)[\s,]+/

const CARE_PROBLEM = /почему|отчего|желт|сохн|вянет|вянут|засыха|боле|пятн|гнил|гниёт|гниет|опал|сбросил|спасти|что\s+делать|не\s+растёт|не\s+растет|плохо\s+себя/

const COMMAND_PATTERNS = [
    {
        intent: 'what_to_water',
        pattern: /^(?:что|кого)(?:\s+мне)?\s+полить(?:\s+(?:сегодня|сейчас|завтра))?$|^(?:пора|нужно|надо)\s+полить$|^полить\s+сегодня$|^что\s+поливать$|^полив\s+сегодня$/
    },
    {
        intent: 'schedule',
        pattern: /^(?:покажи|показать)(?:\s+мне)?\s+(?:график|расписание|план)(?:\s+полива)?$|^(?:график|расписание|план)(?:\s+полива)?$|^когда\s+поли(?:ть|вать)(?:\s+.{1,30})?$|^следующий\s+полив$/
    },
    {
        intent: 'plants_count',
        pattern: /^сколько(?:\s+у\s+меня)?\s+растений$|^(?:мои|какие(?:\s+у\s+меня)?)\s+растения$|^список\s+растений$/
    },
    {
        intent: 'help',
        pattern: /^помощь$|^help$|^подсказки$|^что\s+ты\s+умеешь$|^чем\s+ты\s+можешь\s+помочь$|^какие\s+есть\s+(?:команды|возможности)$/
    }
]

const EN_COMMAND_PATTERNS = [
    {
        intent: 'what_to_water',
        pattern: /^(?:what|which)(?:\s+plants?)?\s+(?:should|do|can)\s+i\s+water(?:\s+today)?$|^what\s+to\s+water(?:\s+today)?$|^what\s+needs?\s+water(?:ing)?(?:\s+today)?$/
    },
    {
        intent: 'schedule',
        pattern: /^(?:show(?:\s+me)?\s+)?(?:my\s+)?(?:watering\s+)?(?:schedule|plan)$|^(?:show(?:\s+me)?\s+)?my\s+watering$|^when(?:'s| is)\s+(?:the\s+)?next\s+watering$/
    },
    {
        intent: 'plants_count',
        pattern: /^how\s+many\s+plants(?:\s+do\s+i\s+have)?$|^(?:show(?:\s+me)?\s+)?(?:my\s+)?plants$|^list\s+(?:my\s+)?plants$/
    },
    {
        intent: 'help',
        pattern: /^what\s+can\s+you\s+do$|^what\s+do\s+you\s+do$|^how\s+can\s+you\s+help(?:\s+me)?$/
    }
]

export function normalizeLocalCommand(message, lang = 'ru') {
    if (typeof message !== 'string') return ''
    let text = message.trim().toLowerCase().replace(/\s+/g, ' ')
    text = text.replace(/[?!.…\s]+$/u, '')
    const prefix = lang === CHAT_LANG_EN ? EN_POLITE_PREFIX : POLITE_PREFIX
    for (let i = 0; i < 3 && prefix.test(text); i += 1) {
        text = text.replace(prefix, '')
    }
    return text.trim()
}

export function detectChatIntent(message, lang = 'ru') {
    const text = normalizeLocalCommand(message, lang)
    if (!text || text.length > MAX_LOCAL_COMMAND_LENGTH) return null
    if (CARE_PROBLEM.test(text)) return null
    const patterns = lang === CHAT_LANG_EN
        ? [...EN_COMMAND_PATTERNS, ...COMMAND_PATTERNS]
        : COMMAND_PATTERNS
    const match = patterns.find(item => item.pattern.test(text))
    return match ? match.intent : null
}

function isDue(plant, now) {
    const next = plant?.nextWatering ? new Date(plant.nextWatering) : null
    if (!next || Number.isNaN(next.getTime())) return false
    return next.getTime() <= now.getTime()
}

function dueToday(plant, options) {
    const next = plant?.nextWatering ? new Date(plant.nextWatering) : null
    if (!next || Number.isNaN(next.getTime())) return false
    return localDayKey(next, options.timeZone) === localDayKey(options.now, options.timeZone)
}

function formatLocalDayEn(value, timeZone) {
    if (value === null || value === undefined || value === '') return null
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return null
    return new Intl.DateTimeFormat('en-US', {
        timeZone,
        day: 'numeric',
        month: 'long'
    }).format(date)
}

function describePlantDayEn(value, { now = new Date(), timeZone = appTimeZone() } = {}) {
    const diffDays = diffLocalDays(value, now, timeZone)
    if (diffDays === null) return null

    if (diffDays === 0) return 'today'
    if (diffDays === 1) return 'tomorrow'
    if (diffDays === -1) return 'yesterday'
    if (diffDays < -1) return `overdue by ${Math.abs(diffDays)} days`
    if (diffDays <= 7) return `in ${diffDays} ${diffDays === 1 ? 'day' : 'days'}`
    return formatLocalDayEn(value, timeZone)
}

function plantLine(plant, options, lang = 'ru') {
    const when = lang === CHAT_LANG_EN
        ? describePlantDayEn(plant.nextWatering, options)
        : describePlantDay(plant.nextWatering, options)
    const species = plant.species ? ` (${plant.species})` : ''
    return when ? `• ${plant.name}${species} — ${when}` : `• ${plant.name}${species}`
}

function plural(count, one, few, many) {
    const mod10 = count % 10
    const mod100 = count % 100
    if (mod10 === 1 && mod100 !== 11) return one
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few
    return many
}

function pluralEn(count, one, many) {
    return count === 1 ? one : many
}

function buildPlantsOverviewRu({ plants, isAuthorized, now, timeZone }) {
    if (!isAuthorized) {
        return 'Чтобы рассказать про ваши растения, нужно войти в аккаунт. После входа спросите: «Что полить?» или «Покажи график».'
    }
    if (!plants.length) {
        return 'У вас пока нет растений в «Лейке». Добавьте первое — и я подскажу, когда его поливать.'
    }

    const options = { now, timeZone }
    const due = plants.filter(plant => isDue(plant, now))
    const soon = plants
        .filter(plant => !isDue(plant, now))
        .slice(0, 5)

    const lines = [`У вас ${plants.length} ${plural(plants.length, 'растение', 'растения', 'растений')}.`]
    if (due.length) {
        lines.push('', `Пора полить (${due.length}):`)
        lines.push(...due.slice(0, 10).map(plant => plantLine(plant, options)))
    } else {
        lines.push('', 'Сейчас поливать ничего не нужно — все растения политы.')
    }
    if (soon.length) {
        lines.push('', 'Дальше по графику:')
        lines.push(...soon.map(plant => plantLine(plant, options)))
    }
    return lines.join('\n')
}

function buildPlantsOverviewEn({ plants, isAuthorized, now, timeZone }) {
    if (!isAuthorized) {
        return 'To tell you about your plants, please sign in to your account. Once signed in, ask: “What should I water?” or “Show my watering schedule”.'
    }
    if (!plants.length) {
        return 'You do not have any plants in Watered yet. Add your first one and I will tell you when to water it.'
    }

    const options = { now, timeZone }
    const due = plants.filter(plant => isDue(plant, now))
    const soon = plants
        .filter(plant => !isDue(plant, now))
        .slice(0, 5)

    const lines = [`You have ${plants.length} ${pluralEn(plants.length, 'plant', 'plants')}.`]
    if (due.length) {
        lines.push('', `Time to water (${due.length}):`)
        lines.push(...due.slice(0, 10).map(plant => plantLine(plant, options, CHAT_LANG_EN)))
    } else {
        lines.push('', 'Nothing needs watering right now — all your plants are watered.')
    }
    if (soon.length) {
        lines.push('', 'Coming up next:')
        lines.push(...soon.map(plant => plantLine(plant, options, CHAT_LANG_EN)))
    }
    return lines.join('\n')
}

export function buildPlantsOverview({
    plants = [],
    isAuthorized = false,
    now = new Date(),
    timeZone = appTimeZone(),
    lang = 'ru'
} = {}) {
    const options = { plants, isAuthorized, now, timeZone }
    return lang === CHAT_LANG_EN
        ? buildPlantsOverviewEn(options)
        : buildPlantsOverviewRu(options)
}

function resolveLocalChatAnswerRu({ intent, plants, isAuthorized, now, timeZone }) {
    const options = { now, timeZone }

    if (intent === 'help') {
        return {
            intent,
            text: [
                'Я умею:',
                '• подсказывать, что полить сегодня («Что полить?»);',
                '• показывать график полива («Покажи график»);',
                '• считать ваши растения («Сколько у меня растений?»);',
                '• советовать частоту и время полива для нового растения.',
                '',
                'Спросите своими словами — я пойму.'
            ].join('\n')
        }
    }

    if (!isAuthorized) {
        return {
            intent,
            text: 'Чтобы отвечать по вашим растениям, войдите в аккаунт. А ещё я могу подсказать частоту и время полива для нового растения.'
        }
    }

    if (!plants.length) {
        return {
            intent,
            text: 'У вас пока нет растений в «Лейке». Добавьте первое — и я подскажу, когда его поливать.'
        }
    }

    if (intent === 'plants_count') {
        const names = plants.slice(0, 10).map(plant => `• ${plant.name}`).join('\n')
        const rest = plants.length > 10 ? `\n…и ещё ${plants.length - 10}.` : ''
        return {
            intent,
            text: `У вас ${plants.length} ${plural(plants.length, 'растение', 'растения', 'растений')}:\n${names}${rest}`
        }
    }

    if (intent === 'what_to_water') {
        const due = plants.filter(plant => isDue(plant, now))
        const today = plants.filter(plant => !isDue(plant, now) && dueToday(plant, options))
        if (!due.length && !today.length) {
            const nearest = plants[0]
            const when = nearest ? describePlantDay(nearest.nextWatering, options) : null
            return {
                intent,
                text: when
                    ? `Сейчас поливать ничего не нужно. Ближайший полив: ${nearest.name} — ${when}.`
                    : 'Сейчас поливать ничего не нужно — все растения политы.'
            }
        }
        const lines = []
        if (due.length) {
            lines.push(`Пора полить (${due.length}):`)
            lines.push(...due.slice(0, 10).map(plant => plantLine(plant, options)))
        }
        if (today.length) {
            if (lines.length) lines.push('')
            lines.push(`Сегодня по графику (${today.length}):`)
            lines.push(...today.slice(0, 10).map(plant => plantLine(plant, options)))
        }
        lines.push('', 'Проверьте грунт пальцем на 2–3 см — если сухо, поливайте.')
        return { intent, text: lines.join('\n') }
    }

    if (intent === 'schedule') {
        const upcoming = [...plants]
            .filter(plant => plant.nextWatering)
            .sort((a, b) => new Date(a.nextWatering) - new Date(b.nextWatering))
            .slice(0, 7)
        if (!upcoming.length) {
            return { intent, text: 'Пока нет дат полива — добавьте растения и укажите частоту, и я построю график.' }
        }
        return {
            intent,
            text: ['Ближайшие поливы:', ...upcoming.map(plant => plantLine(plant, options))].join('\n')
        }
    }

    return null
}

function resolveLocalChatAnswerEn({ intent, plants, isAuthorized, now, timeZone }) {
    const options = { now, timeZone }

    if (intent === 'help') {
        return {
            intent,
            text: [
                'Here is what I can do:',
                '• tell you what to water today (“What should I water?”);',
                '• show your watering schedule (“Show my watering schedule”);',
                '• count your plants (“How many plants do I have?”);',
                '• advise on watering frequency and timing for a new plant.',
                '',
                'Just ask in your own words — I will understand.'
            ].join('\n')
        }
    }

    if (!isAuthorized) {
        return {
            intent,
            text: 'To answer questions about your plants, please sign in to your account. I can also advise on watering frequency and timing for a new plant.'
        }
    }

    if (!plants.length) {
        return {
            intent,
            text: 'You do not have any plants in Watered yet. Add your first one and I will tell you when to water it.'
        }
    }

    if (intent === 'plants_count') {
        const names = plants.slice(0, 10).map(plant => `• ${plant.name}`).join('\n')
        const rest = plants.length > 10 ? `\n…and ${plants.length - 10} more.` : ''
        return {
            intent,
            text: `You have ${plants.length} ${pluralEn(plants.length, 'plant', 'plants')}:\n${names}${rest}`
        }
    }

    if (intent === 'what_to_water') {
        const due = plants.filter(plant => isDue(plant, now))
        const today = plants.filter(plant => !isDue(plant, now) && dueToday(plant, options))
        if (!due.length && !today.length) {
            const nearest = plants[0]
            const when = nearest ? describePlantDayEn(nearest.nextWatering, options) : null
            return {
                intent,
                text: when
                    ? `Nothing needs watering right now. Next watering: ${nearest.name} — ${when}.`
                    : 'Nothing needs watering right now — all your plants are watered.'
            }
        }
        const lines = []
        if (due.length) {
            lines.push(`Time to water (${due.length}):`)
            lines.push(...due.slice(0, 10).map(plant => plantLine(plant, options, CHAT_LANG_EN)))
        }
        if (today.length) {
            if (lines.length) lines.push('')
            lines.push(`Scheduled for today (${today.length}):`)
            lines.push(...today.slice(0, 10).map(plant => plantLine(plant, options, CHAT_LANG_EN)))
        }
        lines.push('', 'Check the soil 2–3 cm down with your finger — if it is dry, water.')
        return { intent, text: lines.join('\n') }
    }

    if (intent === 'schedule') {
        const upcoming = [...plants]
            .filter(plant => plant.nextWatering)
            .sort((a, b) => new Date(a.nextWatering) - new Date(b.nextWatering))
            .slice(0, 7)
        if (!upcoming.length) {
            return { intent, text: 'There are no watering dates yet — add plants and set a frequency, and I will build a schedule.' }
        }
        return {
            intent,
            text: ['Upcoming waterings:', ...upcoming.map(plant => plantLine(plant, options, CHAT_LANG_EN))].join('\n')
        }
    }

    return null
}

export function resolveLocalChatAnswer({
    message,
    plants = [],
    isAuthorized = false,
    now = new Date(),
    timeZone = appTimeZone(),
    lang = 'ru'
} = {}) {
    const intent = detectChatIntent(message, lang)
    if (!intent) return null

    const options = { intent, plants, isAuthorized, now, timeZone }
    return lang === CHAT_LANG_EN
        ? resolveLocalChatAnswerEn(options)
        : resolveLocalChatAnswerRu(options)
}

export { diffLocalDays, localDayKey }
