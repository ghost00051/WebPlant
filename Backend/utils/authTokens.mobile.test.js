import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import jwt from 'jsonwebtoken'
import { Op } from 'sequelize'
import AuthSession from '../models/AuthSession.js'
import User from '../models/userModels.js'
import {
    issueMobileTokens,
    readBearerToken,
    revokeMobileRefreshToken,
    rotateMobileRefreshToken
} from './authTokens.js'

process.env.SECRET_KEY = 'mobile-auth-tokens-tests-secret'

const user = { id: 42, email: 'mobile@example.com', role: 'USER' }
const sessions = new Map()

const originalCreate = AuthSession.create
const originalUpdate = AuthSession.update
const originalFindByPk = User.findByPk

function hash(value) {
    return createHash('sha256').update(value).digest('hex')
}

AuthSession.create = async row => {
    sessions.set(row.token_hash, {
        user_id: row.user_id,
        token_type: row.token_type,
        revoked_at: null,
        expires_at: row.expires_at
    })
    return row
}

AuthSession.update = async (values, { where }) => {
    let affected = 0
    for (const [tokenHash, session] of sessions.entries()) {
        if (where.token_hash !== undefined && tokenHash !== where.token_hash) continue
        if (where.user_id !== undefined && session.user_id !== where.user_id) continue
        if (where.token_type !== undefined && session.token_type !== where.token_type) continue
        if (where.revoked_at === null && session.revoked_at) continue
        if (where.expires_at?.[Op.gt] && !(session.expires_at > where.expires_at[Op.gt])) continue
        session.revoked_at = values.revoked_at
        affected++
    }
    return [affected]
}

User.findByPk = async id => (id === user.id ? user : null)

test.after(() => {
    AuthSession.create = originalCreate
    AuthSession.update = originalUpdate
    User.findByPk = originalFindByPk
})

test('readBearerToken parses only Bearer authorization headers', () => {
    assert.equal(readBearerToken({ headers: { authorization: 'Bearer abc.def' } }), 'abc.def')
    assert.equal(readBearerToken({ headers: { authorization: 'bearer abc' } }), 'abc')
    assert.equal(readBearerToken({ headers: { authorization: 'Basic abc' } }), null)
    assert.equal(readBearerToken({ headers: {} }), null)
    assert.equal(readBearerToken({}), null)
})

test('issueMobileTokens creates a server-side refresh session and signed pair', async () => {
    const tokens = await issueMobileTokens(user)

    assert.equal(tokens.tokenType, 'Bearer')
    const access = jwt.verify(tokens.accessToken, process.env.SECRET_KEY)
    const refresh = jwt.verify(tokens.refreshToken, process.env.SECRET_KEY)
    assert.equal(access.tokenType, 'access')
    assert.equal(refresh.tokenType, 'refresh')
    assert.equal(access.id, user.id)
    assert.equal(refresh.id, user.id)
    assert.equal(access.sid, refresh.jti)
    assert.ok(sessions.has(hash(refresh.jti)))
    assert.equal(sessions.get(hash(refresh.jti)).token_type, 'refresh')
    assert.equal(sessions.get(hash(refresh.jti)).revoked_at, null)
    assert.ok(new Date(tokens.refreshTokenExpiresAt).getTime() > Date.now())
})

test('rotateMobileRefreshToken rotates once and rejects reuse of the old token', async () => {
    const first = await issueMobileTokens(user)
    const rotated = await rotateMobileRefreshToken(first.refreshToken)

    assert.ok(rotated)
    assert.notEqual(rotated.tokens.refreshToken, first.refreshToken)
    assert.equal(rotated.user.id, user.id)

    const oldRefreshJti = jwt.verify(first.refreshToken, process.env.SECRET_KEY).jti
    assert.ok(sessions.get(hash(oldRefreshJti)).revoked_at)

    const reused = await rotateMobileRefreshToken(first.refreshToken)
    assert.equal(reused, null)

    const next = await rotateMobileRefreshToken(rotated.tokens.refreshToken)
    assert.ok(next)
})

test('revokeMobileRefreshToken disables the session and is idempotent', async () => {
    const tokens = await issueMobileTokens(user)

    assert.equal(await revokeMobileRefreshToken(tokens.refreshToken), true)
    assert.equal(await revokeMobileRefreshToken(tokens.refreshToken), false)
    assert.equal(await rotateMobileRefreshToken(tokens.refreshToken), null)
    assert.equal(await rotateMobileRefreshToken('not-a-jwt'), null)
    assert.equal(await revokeMobileRefreshToken(''), false)
})
