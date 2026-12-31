import assert from 'node:assert/strict'
import test from 'node:test'
import { androidPasskeyOrigins } from './passkeyConfig.js'

test('androidPasskeyOrigins converts SHA-256 certificate fingerprints to WebAuthn Android origins', () => {
    const hex = 'ab'.repeat(32)
    const expected = `android:apk-key-hash:${Buffer.from(hex, 'hex').toString('base64url')}`

    assert.deepEqual(
        androidPasskeyOrigins({ ANDROID_PASSKEY_CERT_SHA256: hex }),
        [expected]
    )
    assert.deepEqual(
        androidPasskeyOrigins({
            ANDROID_PASSKEY_CERT_SHA256: `AB:${Array(31).fill('AB').join(':')}`
        }),
        [expected]
    )
})

test('androidPasskeyOrigins ignores empty, malformed and duplicate fingerprints', () => {
    const hex = '01'.repeat(32)
    assert.deepEqual(androidPasskeyOrigins({}), [])
    assert.deepEqual(androidPasskeyOrigins({ ANDROID_PASSKEY_CERT_SHA256: '' }), [])
    assert.deepEqual(androidPasskeyOrigins({ ANDROID_PASSKEY_CERT_SHA256: 'not-a-fingerprint' }), [])
    assert.deepEqual(
        androidPasskeyOrigins({ ANDROID_PASSKEY_CERT_SHA256: `${hex}, ${hex.toUpperCase()}` }).length,
        1
    )
})
