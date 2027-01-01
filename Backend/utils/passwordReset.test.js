import assert from 'node:assert/strict'
import test from 'node:test'
import {
    buildAndroidResetUrl,
    buildResetUrl,
    generateResetToken
} from './passwordReset.js'

test('buildResetUrl builds the web link with the token in the hash', () => {
    const token = generateResetToken()
    assert.equal(
        buildResetUrl(token, 'https://checktheplants.ru/'),
        `https://checktheplants.ru/reset-password#token=${token}`
    )
})

test('buildAndroidResetUrl builds the app deep link', () => {
    const token = generateResetToken()
    assert.equal(
        buildAndroidResetUrl(token),
        `leika://reset-password?token=${token}`
    )
})

test('buildAndroidResetUrl rejects malformed tokens', () => {
    assert.throws(() => buildAndroidResetUrl('short'))
    assert.throws(() => buildAndroidResetUrl(''))
})
