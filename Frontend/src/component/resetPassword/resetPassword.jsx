import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import BackBtn from '../../assets/BackBtn.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import IconBadge from '../../assets/IconBadge.svg'
import mail from '../../assets/mail.svg'
import lock from '../../assets/lock.svg'
import send from '../../assets/send.svg'
import checkCircle from '../../assets/check-circle.svg'
import alertTriangle from '../../assets/alert-triangle.svg'
import shieldCheck from '../../assets/shield-check.svg'
import { API_URL } from '../../utils/api.js'
import { t } from '../../i18n/ui.js'
import './resetPassword.css'
import './adaptiv.css'

const RESEND_COOLDOWN_SECONDS = 60
const MIN_PASSWORD_LENGTH = 8
const RESET_PASSWORD_PATH = '/reset-password'

function readResetToken (searchParams) {
  if (typeof window === 'undefined') return searchParams.get('token') || ''

  const rawHash = window.location.hash.replace(/^#/, '')
  if (rawHash) {
    const hashToken = new URLSearchParams(rawHash).get('token') || ''
    if (hashToken) return hashToken
  }

  return searchParams.get('token') || ''
}

function stripResetTokenFromUrl () {
  if (typeof window === 'undefined') return
  if (!window.location.search && !window.location.hash) return
  window.history.replaceState(window.history.state, '', RESET_PASSWORD_PATH)
}

async function getResponseMessage (response, fallback) {
  try {
    const data = await response.json()
    return typeof data.message === 'string' ? data.message : fallback
  } catch {
    return fallback
  }
}

function ResetPassword () {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [token] = useState(() => readResetToken(searchParams))

  const [step, setStep] = useState(token ? 'checking' : 'request')
  const [email, setEmail] = useState('')
  const [maskedEmail, setMaskedEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordRepeat, setPasswordRepeat] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    stripResetTokenFromUrl()
  }, [])

  const checkToken = useCallback(async signal => {
    try {
      const response = await fetch(
        `${API_URL}/users/password-reset/verify?token=${encodeURIComponent(token)}`,
        { method: 'GET', credentials: 'include', signal }
      )

      if (!response.ok) {
        setFormError(
          await getResponseMessage(
            response,
            t(
              'Ссылка недействительна или устарела. Запросите новую.',
              'The link is invalid or has expired. Request a new one.'
            )
          )
        )
        setStep('invalid')
        return
      }

      const data = await response.json()
      setMaskedEmail(typeof data.email === 'string' ? data.email : '')
      setStep('reset')
    } catch (error) {
      if (error.name === 'AbortError') return
      console.error('Ошибка проверки ссылки сброса пароля:', error)
      setFormError(
        t(
          'Не удалось проверить ссылку. Попробуйте ещё раз.',
          'Could not verify the link. Please try again.'
        )
      )
      setStep('invalid')
    }
  }, [token])

  useEffect(() => {
    if (!token) return undefined

    const controller = new AbortController()
    Promise.resolve().then(() => checkToken(controller.signal))
    return () => controller.abort()
  }, [token, checkToken])

  useEffect(() => {
    if (cooldown <= 0) return undefined

    const timer = setInterval(() => {
      setCooldown(seconds => (seconds > 0 ? seconds - 1 : 0))
    }, 1000)

    return () => clearInterval(timer)
  }, [cooldown])

  const sendResetLink = async ({ markSent }) => {
    if (isSubmitting) return

    setIsSubmitting(true)
    setFormError('')
    try {
      const response = await fetch(`${API_URL}/users/password-reset/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
        credentials: 'include'
      })

      if (!response.ok) {
        throw new Error(
          await getResponseMessage(
            response,
            t('Не удалось отправить ссылку.', 'Could not send the link.')
          )
        )
      }

      if (markSent) setStep('sent')
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (error) {
      console.error('Ошибка отправки ссылки сброса пароля:', error)
      setFormError(
        error.message ||
          t(
            'Не удалось отправить ссылку. Попробуйте ещё раз.',
            'Could not send the link. Please try again.'
          )
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRequest = event => {
    event.preventDefault()
    return sendResetLink({ markSent: true })
  }

  const handleResend = () => sendResetLink({ markSent: false })

  const handleReset = async event => {
    event.preventDefault()
    if (isSubmitting) return

    if (password.length < MIN_PASSWORD_LENGTH) {
      setFormError(
        t(
          `Пароль должен содержать минимум ${MIN_PASSWORD_LENGTH} символов`,
          `The password must be at least ${MIN_PASSWORD_LENGTH} characters long`
        )
      )
      return
    }
    if (password !== passwordRepeat) {
      setFormError(t('Пароли не совпадают', 'Passwords do not match'))
      return
    }

    setIsSubmitting(true)
    setFormError('')
    try {
      const response = await fetch(`${API_URL}/users/password-reset/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
        credentials: 'include'
      })

      if (!response.ok) {
        throw new Error(
          await getResponseMessage(
            response,
            t(
              'Не удалось сохранить новый пароль.',
              'Could not save the new password.'
            )
          )
        )
      }

      setStep('done')
    } catch (error) {
      console.error('Ошибка смены пароля:', error)
      setFormError(
        error.message ||
          t(
            'Не удалось сохранить новый пароль. Попробуйте ещё раз.',
            'Could not save the new password. Please try again.'
          )
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const backToRequest = () => {
    setPassword('')
    setPasswordRepeat('')
    setFormError('')
    setEmail('')
    setStep('request')
  }

  const steps = {
    request: {
      badge: true,
      title: t('Сброс пароля', 'Reset password'),
      description:
        t(
          'Укажите email аккаунта — отправим ссылку для создания нового пароля. Ссылка действует 30 минут.',
          'Enter your account email and we will send you a link to create a new password. The link is valid for 30 minutes.'
        )
    },
    sent: {
      icon: checkCircle,
      tone: 'success',
      title: t('Ссылка отправлена', 'Link sent'),
      description:
        t(
          `Проверьте почту ${email.trim()} — письмо от «Лейки». ` +
            'Если письма нет, посмотрите в папке «Спам».',
          `Check your inbox at ${email.trim()} — the email is from Watered. ` +
            'If you cannot find it, check your Spam folder.'
        )
    },
    checking: {
      badge: true,
      title: t('Проверяем ссылку…', 'Checking the link…'),
      description: t('Это займёт пару секунд.', 'This will take a couple of seconds.')
    },
    reset: {
      badge: true,
      title: t('Новый пароль', 'New password'),
      description:
        t(
          (maskedEmail
            ? `Придумайте новый пароль для аккаунта ${maskedEmail}. `
            : 'Придумайте новый пароль. ') +
            `Минимум ${MIN_PASSWORD_LENGTH} символов. ` +
            'После смены пароля все активные сессии будут закрыты.',
          (maskedEmail
            ? `Create a new password for the account ${maskedEmail}. `
            : 'Create a new password. ') +
            `At least ${MIN_PASSWORD_LENGTH} characters. ` +
            'After you change your password, all active sessions will be signed out.'
        )
    },
    invalid: {
      icon: alertTriangle,
      tone: 'warning',
      title: t('Ссылка не работает', 'This link does not work'),
      description:
        formError ||
        t(
          'Ссылка недействительна или устарела. Запросите новую.',
          'The link is invalid or has expired. Request a new one.'
        )
    },
    done: {
      icon: shieldCheck,
      tone: 'success',
      title: t('Пароль изменён', 'Password changed'),
      description:
        t(
          'Теперь войдите в аккаунт с новым паролем. Все прежние сессии закрыты — ' +
            'на других устройствах потребуется войти заново.',
          'Now log in to your account with your new password. All previous sessions are closed — ' +
            'you will need to log in again on your other devices.'
        )
    }
  }

  const current = steps[step] ?? steps.request

  return (
    <main className='resetPasswordBLocks'>
      <section className='resetPasswordCard'>
        <div className='headerresetPassword'>
          <button
            type='button'
            onClick={() => navigate('/home')}
            aria-label={t('Вернуться на главную', 'Back to home')}
          >
            <ThemedIcon src={BackBtn} alt='' />
          </button>
          <p>{t('Восстановление пароля', 'Password recovery')}</p>
        </div>

        <div className='resetPasswordHero' aria-live='polite'>
          <div className='iconOfReset'>
            {current.badge ? (
              <img src={IconBadge} alt='' />
            ) : (
              <img
                className={`resetPasswordStepIcon resetPasswordStepIcon--${current.tone}`}
                src={current.icon}
                alt=''
              />
            )}
          </div>
          <div className='mainResetColor'>
            <h1>{current.title}</h1>
            <p>{current.description}</p>
          </div>
        </div>

        <div className='resetPasswordBody'>
          {step === 'request' && (
            <form
              className='resetPasswordForm'
              onSubmit={handleRequest}
              aria-busy={isSubmitting}
            >
              <label className='emailResetPassword'>
                <span>Email</span>
                <div className='inputShellResetPassword'>
                  <img src={mail} alt='' />
                  <input
                    type='email'
                    name='login-email'
                    placeholder='name@example.com'
                    autoComplete='username'
                    autoCapitalize='none'
                    spellCheck='false'
                    required
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                  />
                </div>
              </label>
              {formError && <p className='resetError' role='alert'>{formError}</p>}
              <button
                className='buttonResetPassword'
                type='submit'
                disabled={isSubmitting}
              >
                <img src={send} alt='' />
                <span>
                  {isSubmitting
                    ? t('Отправляем…', 'Sending…')
                    : t('Отправить ссылку', 'Send link')}
                </span>
              </button>
            </form>
          )}

          {step === 'sent' && (
            <>
              {formError && <p className='resetError' role='alert'>{formError}</p>}
              <div className='buttonOfPasswordReset'>
                <button
                  className='resetPasswordGhost'
                  type='button'
                  onClick={handleResend}
                  disabled={cooldown > 0 || isSubmitting}
                >
                  <span>
                    {isSubmitting
                      ? t('Отправляем…', 'Sending…')
                      : t('Отправить снова', 'Send again')}
                  </span>
                </button>
                <p className='passwordResetTimer' aria-live='polite'>
                  {cooldown > 0
                    ? (
                        <>
                          {t('Повторно через', 'Try again in')}{' '}
                          <b>
                            {cooldown} {t('с', 's')}
                          </b>
                        </>
                      )
                    : t('Можно отправить сейчас', 'You can send it now')}
                </p>
              </div>
            </>
          )}

          {step === 'checking' && (
            <div className='resetPasswordSpinner' aria-hidden='true' />
          )}

          {step === 'reset' && (
            <form
              className='resetPasswordForm'
              onSubmit={handleReset}
              aria-busy={isSubmitting}
            >
              <label className='emailResetPassword'>
                <span>{t('Новый пароль', 'New password')}</span>
                <div className='inputShellResetPassword'>
                  <img src={lock} alt='' />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name='new-password'
                    placeholder={t('Минимум 8 символов', 'At least 8 characters')}
                    autoComplete='new-password'
                    required
                    minLength={MIN_PASSWORD_LENGTH}
                    value={password}
                    onChange={event => setPassword(event.target.value)}
                  />
                </div>
              </label>
              <label className='emailResetPassword'>
                <span>{t('Повторите пароль', 'Repeat password')}</span>
                <div className='inputShellResetPassword'>
                  <img src={lock} alt='' />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name='new-password-repeat'
                    placeholder={t('Повторите пароль', 'Repeat password')}
                    autoComplete='new-password'
                    required
                    value={passwordRepeat}
                    onChange={event => setPasswordRepeat(event.target.value)}
                  />
                </div>
              </label>
              <label className='resetShowPassword'>
                <input
                  type='checkbox'
                  checked={showPassword}
                  onChange={event => setShowPassword(event.target.checked)}
                />
                <span>{t('Показать пароль', 'Show password')}</span>
              </label>
              {formError && <p className='resetError' role='alert'>{formError}</p>}
              <button
                className='buttonResetPassword'
                type='submit'
                disabled={isSubmitting}
              >
                <span>
                  {isSubmitting
                    ? t('Сохраняем…', 'Saving…')
                    : t('Сохранить новый пароль', 'Save new password')}
                </span>
              </button>
            </form>
          )}

          {step === 'invalid' && (
            <div className='buttonOfPasswordReset'>
              <button type='button' onClick={backToRequest}>
                <span>{t('Запросить новую ссылку', 'Request a new link')}</span>
              </button>
            </div>
          )}

          {step === 'done' && (
            <div className='buttonOfPasswordReset'>
              <button type='button' onClick={() => navigate('/login')}>
                <span>{t('Войти', 'Log in')}</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

export default ResetPassword
