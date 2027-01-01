import {
    revokeMobileRefreshToken,
    rotateMobileRefreshToken
} from '../utils/authTokens.js'
import { buildUserPayload } from './userController.js'

function readRefreshToken(req) {
    const value = req.body?.refreshToken
    return typeof value === 'string' ? value.trim() : ''
}

class MobileAuthController {
    async refresh(req, res) {
        try {
            const refreshToken = readRefreshToken(req)
            if (!refreshToken) {
                return res.status(400).json({
                    message: 'Укажите refreshToken',
                    code: 'INVALID_REQUEST'
                })
            }

            const result = await rotateMobileRefreshToken(refreshToken)
            if (!result) {
                return res.status(401).json({
                    message: 'Сессия истекла. Войдите снова.',
                    code: 'SESSION_EXPIRED'
                })
            }

            return res.json({
                message: 'Токены обновлены',
                user: buildUserPayload(result.user),
                ...result.tokens
            })
        } catch (e) {
            console.error('❌ Ошибка обновления мобильных токенов:', e)
            return res.status(500).json({ message: 'Внутренняя ошибка сервера' })
        }
    }

    async logout(req, res) {
        try {
            const refreshToken = readRefreshToken(req)
            if (refreshToken) {
                await revokeMobileRefreshToken(refreshToken)
            }
            return res.json({ message: 'Выход выполнен успешно' })
        } catch (e) {
            console.error('❌ Ошибка выхода мобильного клиента:', e)
            return res.status(500).json({ message: 'Внутренняя ошибка сервера' })
        }
    }
}

export default new MobileAuthController()
