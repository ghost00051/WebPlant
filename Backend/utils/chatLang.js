export const CHAT_LANG_RU = 'ru'
export const CHAT_LANG_EN = 'en'

export function normalizeChatLang(value) {
    if (typeof value !== 'string') return CHAT_LANG_RU
    return value.trim().toLowerCase() === CHAT_LANG_EN ? CHAT_LANG_EN : CHAT_LANG_RU
}

export function chatLangFromRequest(req) {
    const header = typeof req?.get === 'function'
        ? req.get('x-chat-lang')
        : req?.headers?.['x-chat-lang']
    const candidates = [req?.body?.lang, req?.query?.lang, header]
    for (const candidate of candidates) {
        if (normalizeChatLang(candidate) === CHAT_LANG_EN) return CHAT_LANG_EN
    }
    return CHAT_LANG_RU
}
