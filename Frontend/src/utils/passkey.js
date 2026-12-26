import {
    startRegistration,
    startAuthentication,
    browserSupportsWebAuthn,
    platformAuthenticatorIsAvailable,
} from '@simplewebauthn/browser'
import { API_URL } from './api.js'
import { t } from '../i18n/ui.js'

const API = API_URL

export async function isPasskeySupported() {
    if (typeof window === 'undefined') return false
    if (!browserSupportsWebAuthn()) return false
    try {
        return await platformAuthenticatorIsAvailable()
    } catch {
        return false
    }
}

function mapError(e) {
    if (!e) return t('Неизвестная ошибка', 'Unknown error')
    switch (e.name) {
        case 'NotAllowedError':
            return t('Отменено. Попробуйте ещё раз', 'Cancelled. Try again')
        case 'InvalidStateError':
            return t('Этот ключ уже зарегистрирован', 'This passkey is already registered')
        case 'SecurityError':
            return t('Требуется HTTPS', 'HTTPS is required')
        case 'AbortError':
            return t('Устройство не ответило', 'The device did not respond')
        case 'ConstraintError':
            return t(
                'Устройство не поддерживает нужный алгоритм',
                'The device does not support the required algorithm'
            )
        case 'NotSupportedError':
            return t(
                'Устройство не поддерживает вход с ключом доступа',
                'The device does not support passkey sign-in'
            )
        case 'TimeoutError':
            return t('Превышено время ожидания', 'Timed out')
        default:
            return e.message || t('Ошибка', 'Error')
    }
}

export async function registerPasskey(deviceName) {
    const startRes = await fetch(`${API}/users/passkey/register/start`, {
        method: 'POST',
        credentials: 'include'
    })

    if (!startRes.ok) {
        const err = await startRes.json().catch(() => ({}))
        throw new Error(err.message || t('Не удалось начать регистрацию', 'Could not start registration'))
    }

    const options = await startRes.json()
    const { _key, ...publicKeyOptions } = options

    let attResp
    try {
        attResp = await startRegistration(publicKeyOptions)
    } catch (e) {
        throw new Error(mapError(e), { cause: e })
    }

    const finishRes = await fetch(`${API}/users/passkey/register/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ...attResp, _key, deviceName })
    })

    if (!finishRes.ok) {
        const err = await finishRes.json().catch(() => ({}))
        throw new Error(err.message || t('Не удалось сохранить ключ', 'Could not save the passkey'))
    }

    return finishRes.json()
}

export async function loginWithPasskey(email, rememberMe = false) {
    if (typeof window === 'undefined' || !window.isSecureContext) {
        throw new Error(
            t(
                'Вход с ключом доступа доступен только через HTTPS. Откройте production-сайт или настройте HTTPS для локального адреса.',
                'Passkey sign-in is only available over HTTPS. Open the production site or set up HTTPS for the local address.'
            )
        )
    }

    if (!browserSupportsWebAuthn()) {
        throw new Error(
            t(
                'Этот браузер не предоставляет WebAuthn. Откройте сайт в Safari по HTTPS и попробуйте снова.',
                'This browser does not provide WebAuthn. Open the site in Safari over HTTPS and try again.'
            )
        )
    }

    const startRes = await fetch(`${API}/users/passkey/login/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email || undefined })
    })

    if (!startRes.ok) {
        const err = await startRes.json().catch(() => ({}))
        throw new Error(err.message || t('Не удалось начать вход', 'Could not start sign-in'))
    }

    const options = await startRes.json()
    const { _key, ...publicKeyOptions } = options

    let assertion
    try {
        assertion = await startAuthentication(publicKeyOptions)
    } catch (e) {
        throw new Error(mapError(e), { cause: e })
    }

    const finishRes = await fetch(`${API}/users/passkey/login/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ...assertion, _key, rememberMe })
    })

    if (!finishRes.ok) {
        const err = await finishRes.json().catch(() => ({}))
        throw new Error(err.message || t('Не удалось войти', 'Could not sign in'))
    }

    return finishRes.json()
}

export async function listPasskeys() {
    const res = await fetch(`${API}/users/passkey`, { credentials: 'include' })
    if (!res.ok) throw new Error(t('Не удалось получить список', 'Could not load the passkey list'))
    return res.json()
}

export async function renamePasskey(id, deviceName) {
    const res = await fetch(`${API}/users/passkey/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ device_name: deviceName })
    })
    if (!res.ok) throw new Error(t('Не удалось переименовать', 'Could not rename the passkey'))
    return res.json()
}

export async function deletePasskey(id) {
    const res = await fetch(`${API}/users/passkey/${id}`, {
        method: 'DELETE',
        credentials: 'include'
    })
    if (!res.ok) throw new Error(t('Не удалось удалить', 'Could not delete the passkey'))
    return res.json()
}

export async function hasAnyPasskey(email) {
    const res = await fetch(
        `${API}/users/passkey/exists?email=${encodeURIComponent(email)}`,
        { credentials: 'include' }
    )
    if (!res.ok) return false
    const data = await res.json()
    return !!data.hasPasskey
}
