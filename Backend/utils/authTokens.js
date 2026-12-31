import { createHash, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { Op } from 'sequelize'
import AuthSession from '../models/AuthSession.js'
import User from '../models/userModels.js'

export const ACCESS_TOKEN_LIFETIME = '15m'
export const SESSION_TOKEN_LIFETIME = '24h'
export const REFRESH_TOKEN_LIFETIME = '30d'
export const REFRESH_TOKEN_COOKIE_LIFETIME = 30 * 24 * 60 * 60 * 1000
export const MOBILE_ACCESS_TOKEN_LIFETIME = '15m'
export const MOBILE_REFRESH_TOKEN_LIFETIME = '30d'
const MOBILE_ACCESS_TOKEN_LIFETIME_MS = 15 * 60 * 1000
const MOBILE_REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000
const SESSION_TOKEN_LIFETIME_MS = 24 * 60 * 60 * 1000

export function readBearerToken(req) {
    const header = req?.headers?.authorization
    if (typeof header !== 'string') return null
    const match = /^Bearer\s+(\S+)\s*$/i.exec(header)
    return match ? match[1] : null
}

function hashTokenId(tokenId) {
    return createHash('sha256').update(tokenId).digest('hex')
}

function cookieDomain(isProd) {
    const raw = String(process.env.AUTH_COOKIE_DOMAIN ?? '').trim()
    if (raw) {
        const normalized = raw.toLowerCase()
        if (['none', 'host-only', 'hostonly', 'false', 'off', 'disabled'].includes(normalized)) return undefined
        return raw
    }
    return isProd ? '.checktheplants.ru' : undefined
}

function baseCookieOptions() {
    const isProd = process.env.NODE_ENV === 'production'
    return {
        httpOnly: true,
        secure: isProd,
        sameSite: isProd ? 'none' : 'lax',
        domain: cookieDomain(isProd),
        path: '/'
    }
}

function signToken(user, tokenType, expiresIn, { jti, sid } = {}) {
    const payload = {
        id: user.id,
        email: user.email,
        role: user.role,
        tokenType
    }
    if (jti) payload.jti = jti
    if (sid) payload.sid = sid

    return jwt.sign(
        payload,
        process.env.SECRET_KEY,
        { expiresIn }
    )
}

async function createAuthSession(user, tokenId, tokenType, expiresInMs) {
    await AuthSession.create({
        user_id: user.id,
        token_hash: hashTokenId(tokenId),
        token_type: tokenType,
        expires_at: new Date(Date.now() + expiresInMs)
    })
}

export async function isAuthTokenActive(payload) {
    if (!payload || !Number.isInteger(payload.id)) return false

    let tokenId
    let tokenType
    if (payload.tokenType === 'session' || payload.tokenType === 'refresh') {
        tokenId = payload.jti
        tokenType = payload.tokenType
    } else if (payload.tokenType === 'access') {
        tokenId = payload.sid
        tokenType = 'refresh'
    } else {
        return false
    }

    if (typeof tokenId !== 'string' || !tokenId) return false

    const session = await AuthSession.findOne({
        where: {
            user_id: payload.id,
            token_hash: hashTokenId(tokenId),
            token_type: tokenType,
            revoked_at: null,
            expires_at: { [Op.gt]: new Date() }
        },
        attributes: ['id']
    })
    return Boolean(session)
}

export async function revokeAuthToken(token) {
    if (typeof token !== 'string' || !token) return

    let payload
    try {
        payload = jwt.verify(token, process.env.SECRET_KEY)
    } catch {
        return
    }

    if (!Number.isInteger(payload.id)) return

    let tokenId
    let tokenType
    if (payload.tokenType === 'session' || payload.tokenType === 'refresh') {
        tokenId = payload.jti
        tokenType = payload.tokenType
    } else if (payload.tokenType === 'access') {
        tokenId = payload.sid
        tokenType = 'refresh'
    }
    if (typeof tokenId !== 'string' || !tokenId || !tokenType) return

    await AuthSession.update(
        { revoked_at: new Date() },
        {
            where: {
                user_id: payload.id,
                token_hash: hashTokenId(tokenId),
                token_type: tokenType,
                revoked_at: null
            }
        }
    )
}

export async function revokeAuthTokens(cookies = {}) {
    const tokens = new Set([cookies.token, cookies.refresh_token])
    for (const token of tokens) {
        await revokeAuthToken(token)
    }
}

export async function setSessionAuth(res, user) {
    const sessionId = randomUUID()
    await createAuthSession(
        user,
        sessionId,
        'session',
        SESSION_TOKEN_LIFETIME_MS
    )
    res.cookie(
        'token',
        signToken(user, 'session', SESSION_TOKEN_LIFETIME, { jti: sessionId }),
        baseCookieOptions()
    )
    clearRefreshTokenCookie(res)
}

export async function setRememberedAuth(res, user) {
    const sessionId = randomUUID()
    await createAuthSession(
        user,
        sessionId,
        'refresh',
        REFRESH_TOKEN_COOKIE_LIFETIME
    )
    res.cookie(
        'token',
        signToken(user, 'access', ACCESS_TOKEN_LIFETIME, { sid: sessionId }),
        baseCookieOptions()
    )
    res.cookie(
        'refresh_token',
        signToken(user, 'refresh', REFRESH_TOKEN_LIFETIME, { jti: sessionId }),
        {
            ...baseCookieOptions(),
            maxAge: REFRESH_TOKEN_COOKIE_LIFETIME
        }
    )
}

export function renewAccessToken(res, user, sessionId) {
    const token = signToken(user, 'access', ACCESS_TOKEN_LIFETIME, {
        sid: sessionId
    })
    res.cookie(
        'token',
        token,
        baseCookieOptions()
    )
    return token
}

export function clearRefreshTokenCookie(res) {
    res.clearCookie('refresh_token', baseCookieOptions())
}

export function clearAuthCookies(res) {
    res.clearCookie('token', baseCookieOptions())
    clearRefreshTokenCookie(res)
}

export async function issueMobileTokens(user) {
    const sessionId = randomUUID()
    await createAuthSession(
        user,
        sessionId,
        'refresh',
        MOBILE_REFRESH_TOKEN_LIFETIME_MS
    )
    const now = Date.now()

    return {
        tokenType: 'Bearer',
        accessToken: signToken(
            user,
            'access',
            MOBILE_ACCESS_TOKEN_LIFETIME,
            { sid: sessionId }
        ),
        refreshToken: signToken(
            user,
            'refresh',
            MOBILE_REFRESH_TOKEN_LIFETIME,
            { jti: sessionId }
        ),
        accessTokenExpiresAt: new Date(
            now + MOBILE_ACCESS_TOKEN_LIFETIME_MS
        ).toISOString(),
        refreshTokenExpiresAt: new Date(
            now + MOBILE_REFRESH_TOKEN_LIFETIME_MS
        ).toISOString()
    }
}

function readMobileRefreshPayload(refreshToken) {
    if (typeof refreshToken !== 'string' || !refreshToken) return null
    let payload
    try {
        payload = jwt.verify(refreshToken, process.env.SECRET_KEY)
    } catch {
        return null
    }
    if (
        payload.tokenType !== 'refresh' ||
        !Number.isInteger(payload.id) ||
        typeof payload.jti !== 'string' ||
        !payload.jti
    ) {
        return null
    }
    return payload
}

export async function rotateMobileRefreshToken(refreshToken) {
    const payload = readMobileRefreshPayload(refreshToken)
    if (!payload) return null

    const now = new Date()
    const [revokedCount] = await AuthSession.update(
        { revoked_at: now },
        {
            where: {
                user_id: payload.id,
                token_hash: hashTokenId(payload.jti),
                token_type: 'refresh',
                revoked_at: null,
                expires_at: { [Op.gt]: now }
            }
        }
    )
    if (revokedCount !== 1) return null

    const user = await User.findByPk(payload.id)
    if (!user) return null

    const tokens = await issueMobileTokens(user)
    return { tokens, user }
}

export async function revokeMobileRefreshToken(refreshToken) {
    const payload = readMobileRefreshPayload(refreshToken)
    if (!payload) return false

    const [revokedCount] = await AuthSession.update(
        { revoked_at: new Date() },
        {
            where: {
                user_id: payload.id,
                token_hash: hashTokenId(payload.jti),
                token_type: 'refresh',
                revoked_at: null
            }
        }
    )
    return revokedCount === 1
}
