import { t } from '../i18n/ui.js'

export const FEEDBACK_EMAIL = 'in419264@gmail.com'

const FEEDBACK_SUBJECT_RU = 'Лейка: баг или предложение'
const FEEDBACK_SUBJECT_EN = 'Watered: bug or suggestion'

export const FEEDBACK_MAILTO = `mailto:${FEEDBACK_EMAIL}?subject=${
    encodeURIComponent(FEEDBACK_SUBJECT_RU)
}`

export function getFeedbackMailto() {
    return `mailto:${FEEDBACK_EMAIL}?subject=${
        encodeURIComponent(t(FEEDBACK_SUBJECT_RU, FEEDBACK_SUBJECT_EN))
    }`
}
