import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import mobileAuthController from '../controllers/mobileAuthController.js'
import { rateLimitStoreOptions } from '../utils/rateLimitStore.js'

const router = Router()

const refreshLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    message: { message: 'Слишком много запросов. Попробуйте позже.' },
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('mobile-token-refresh')
})

const logoutLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    message: { message: 'Слишком много запросов. Попробуйте позже.' },
    standardHeaders: true,
    legacyHeaders: false,
    ...rateLimitStoreOptions('mobile-token-logout')
})

router.post('/refresh', refreshLimiter, mobileAuthController.refresh)
router.post('/logout', logoutLimiter, mobileAuthController.logout)

export default router
