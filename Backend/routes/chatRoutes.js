import { Router } from 'express'
import rateLimit, { ipKeyGenerator } from 'express-rate-limit'
import chatController from '../controllers/chatController.js'
import { optionalAuth } from '../middleware/auth.js'
import { MAX_CHAT_PHOTOS, uploadChatPhoto, validateChatPhoto } from '../middleware/upload.js'
import { rateLimitStoreOptions } from '../utils/rateLimitStore.js'
import { aiMetricsDay } from '../utils/aiMetrics.js'
import { CHAT_LANG_EN, chatLangFromRequest } from '../utils/chatLang.js'

const router = Router()

router.use(optionalAuth)

const DAY_MS = 24 * 60 * 60 * 1000

function positiveInt(value, fallback) {
    const parsed = Number.parseInt(value, 10)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function dailyKey(req) {
    return req.user
        ? `user:${req.user.id}:${aiMetricsDay()}`
        : `ip:${ipKeyGenerator(req.ip)}:${aiMetricsDay()}`
}

function chatKey(req) {
    return req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip)
}

function rateLimitMessage(req, ru, en) {
    return {
        message: chatLangFromRequest(req) === CHAT_LANG_EN ? en : ru
    }
}

const GUEST_DAILY_LIMIT = positiveInt(process.env.AI_CHAT_GUEST_DAILY_LIMIT, 40)
const USER_DAILY_LIMIT = positiveInt(process.env.AI_CHAT_USER_DAILY_LIMIT, 300)

const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 15,
    keyGenerator: chatKey,
    message: req => rateLimitMessage(
        req,
        'Слишком много сообщений. Подожди минуту 🌱',
        'Too many messages. Please wait a minute 🌱'
    ),
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('chat')
})

const chatGuestDailyLimiter = rateLimit({
    windowMs: DAY_MS,
    limit: GUEST_DAILY_LIMIT,
    skip: req => Boolean(req.user),
    keyGenerator: dailyKey,
    message: req => rateLimitMessage(
        req,
        'На сегодня лимит сообщений исчерпан. Зарегистрируйтесь — и продолжим без ограничений 🌱',
        "You have reached today's guest message limit. Create an account to keep going without limits 🌱"
    ),
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('chat-guest-daily')
})

const chatUserDailyLimiter = rateLimit({
    windowMs: DAY_MS,
    limit: USER_DAILY_LIMIT,
    skip: req => !req.user,
    keyGenerator: dailyKey,
    message: req => rateLimitMessage(
        req,
        'На сегодня лимит сообщений исчерпан. Алиса вернётся завтра 🌱',
        "You have reached today's message limit. Alice will be back tomorrow 🌱"
    ),
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('chat-user-daily')
})

const chatHistoryLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    keyGenerator: chatKey,
    message: req => rateLimitMessage(
        req,
        'Слишком много запросов истории. Подожди минуту 🌱',
        'Too many history requests. Please wait a minute 🌱'
    ),
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('chat-history')
})

const chatPhotoLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 12,
    keyGenerator: (req) => req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip),
    message: req => rateLimitMessage(
        req,
        'Слишком много фото за час. Подожди немного 🌱',
        'Too many photos this hour. Please wait a little while 🌱'
    ),
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('chat-photo')
})

function chatPhotoUpload(req, res, next) {
    uploadChatPhoto.array('photo', MAX_CHAT_PHOTOS)(req, res, error => {
        if (!error) return next()
        const isEnglish = chatLangFromRequest(req) === CHAT_LANG_EN

        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
                message: isEnglish
                    ? 'The photo is too large. Maximum 5 MB per file.'
                    : 'Фото слишком большое. Максимум 5 МБ на файл.'
            })
        }
        if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                message: isEnglish
                    ? `You can attach no more than ${MAX_CHAT_PHOTOS} photos in one message.`
                    : `Можно прикрепить не больше ${MAX_CHAT_PHOTOS} фото в одном сообщении`
            })
        }
        return next(error)
    })
}

router.post('/chat', chatLimiter, chatGuestDailyLimiter, chatUserDailyLimiter, chatController.send)
router.post(
    '/photo',
    chatLimiter,
    chatPhotoLimiter,
    chatGuestDailyLimiter,
    chatUserDailyLimiter,
    chatPhotoUpload,
    validateChatPhoto,
    chatController.analyzePhoto
)
router.get('/history', chatHistoryLimiter, chatController.history)
router.get('/sessions', chatHistoryLimiter, chatController.sessions)
router.delete('/history', chatHistoryLimiter, chatController.clear)

export default router
