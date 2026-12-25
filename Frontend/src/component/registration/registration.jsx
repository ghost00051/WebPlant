import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { resolveAddPlantPrefill } from '../../utils/plantConditions.js'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import './registration.css'
import './dark-theme.css'
import './adaptiv.css'
import {
  subscribeToPush,
  isPushDisabledOnThisDevice,
  isPushSupported,
  isIOS,
  isStandalone
} from '../../utils/pushNotifications.js'
import LogoBox from '../../assets/LogoBox.svg'
import mail from '../../assets/mail.svg'
import lock from '../../assets/lock.svg'
import eye from '../../assets/eye.svg'
import fingerprint from '../../assets/fingerprint.svg'
import user from '../../assets/user.svg'
import shieldcheck from '../../assets/shield-check.svg'
import sparkles from '../../assets/sparkles.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import { loginWithPasskey } from '../../utils/passkey.js'
import { API_URL } from '../../utils/api.js'
import { trackEvent, observeProductView } from '../../utils/productEvents.js'
import { getUiLang, t } from '../../i18n/ui.js'
import {
  clearGuestChatHistory,
  countGuestChatAnswers,
  readGuestChatHistory,
  readGuestLinkResult
} from '../../utils/guestChat.js'
import {
  buildOnboardingAddPlantPath,
  savePlantCountPreset
} from '../../utils/registrationOnboarding.js'
import { readWantedPlants } from '../../utils/gardenHandoff.js'
import RegistrationOnboarding from './registrationOnboarding.jsx'
import {
  clearShareToken,
  readShareToken,
  readUtmShareToken
} from '../../utils/gardenShare.js'
import { detectTimeZone } from '../../utils/timeZone.js'
import { LEGAL_DOCS } from '../../i18n/legalDocs.js'

function formatAnswersCount (count) {
  const value = Math.abs(Number(count)) || 0
  if (getUiLang() === 'en') {
    return `${value} ${value === 1 ? 'answer' : 'answers'}`
  }
  const mod100 = value % 100
  const mod10 = value % 10
  if (mod100 >= 11 && mod100 <= 14) return `${value} ответов`
  if (mod10 === 1) return `${value} ответ`
  if (mod10 >= 2 && mod10 <= 4) return `${value} ответа`
  return `${value} ответов`
}

async function getResponseMessage (response, fallback) {
  try {
    const data = await response.json()
    return typeof data.message === 'string' ? data.message : fallback
  } catch {
    return fallback
  }
}

const PUSH_REATTACH_TIMEOUT_MS = 3000
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function waitAtMost (promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise(resolve => setTimeout(resolve, timeoutMs))
  ])
}

function Registration ({ initialMode = 'login' }) {
  const [isLogin, setIsLogin] = useState(initialMode !== 'register')
  const [mobilePanelsHeight, setMobilePanelsHeight] = useState(null)
  const blocksWrapperRef = useRef(null)
  const loginPanelRef = useRef(null)
  const registrationPanelRef = useRef(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false)
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [marketingConsent, setMarketingConsent] = useState(false)
  const [emailEntr, setEmailEntr] = useState('')
  const [passwordEntr, setPasswordEntr] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [showRegistrationPassword, setShowRegistrationPassword] =
    useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPasskeyLoginLoading, setIsPasskeyLoginLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [loginErrorField, setLoginErrorField] = useState('')
  const [registerErrorField, setRegisterErrorField] = useState('')
  const [loginAttempted, setLoginAttempted] = useState(false)
  const [registerAttempted, setRegisterAttempted] = useState(false)
  const [guestChatAnswers, setGuestChatAnswers] = useState(() =>
    countGuestChatAnswers(readGuestChatHistory())
  )
  const [carriedChatAnswers, setCarriedChatAnswers] = useState(0)
  const [guestChatLinked, setGuestChatLinked] = useState(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [wantedPlantsCount] = useState(() => readWantedPlants().length)
  const loginEmailRef = useRef(null)
  const loginPasswordRef = useRef(null)
  const registerNameRef = useRef(null)
  const registerEmailRef = useRef(null)
  const registerPasswordRef = useRef(null)
  const privacyConsentRef = useRef(null)
  const termsConsentRef = useRef(null)
  const navigate = useNavigate()
  const [query] = useSearchParams()
  const selection = resolveAddPlantPrefill(query)
  const destination = selection.matchedGuide
    ? '/add-plant?' + new URLSearchParams({ species: selection.slug, days: selection.intervalDays })
    : '/home'
  useEffect(() => {
    if (!isLogin) return observeProductView('register_view', { lang: getUiLang(), species: selection.slug })
  }, [isLogin, selection.slug])

  useLayoutEffect(() => {
    const wrapper = blocksWrapperRef.current
    const activePanel = isLogin
      ? loginPanelRef.current
      : registrationPanelRef.current
    if (!wrapper || !activePanel) return undefined

    const mobileQuery = window.matchMedia('(max-width: 767px)')
    const updateHeight = () => {
      setMobilePanelsHeight(
        mobileQuery.matches ? Math.ceil(activePanel.scrollHeight) + 1 : null
      )
    }

    updateHeight()
    const observer = new ResizeObserver(updateHeight)
    observer.observe(activePanel)
    window.addEventListener('resize', updateHeight)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateHeight)
    }
  }, [isLogin])

  useEffect(() => {
    const controller = new AbortController()

    const checkAuth = async () => {
      try {
        const response = await fetch(`${API_URL}/users/me`, {
          method: 'GET',
          credentials: 'include',
          signal: controller.signal
        })

        if (response.ok) {
          navigate(destination, { replace: true })
        } else if (response.status !== 401) {
          console.error('Не удалось проверить авторизацию:', response.status)
        }
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Ошибка проверки авторизации:', error)
        }
      }
    }

    checkAuth()
    return () => controller.abort()
  }, [navigate, destination])

  const applyGuestLinkResult = payload => {
    const result = readGuestLinkResult(payload)
    const chatTransferred =
      result.linked && (!result.chatCountKnown || result.chatMessages > 0)
    setGuestChatLinked(chatTransferred)
    if (chatTransferred) {
      clearGuestChatHistory()
      setGuestChatAnswers(0)
    }
    return result
  }

  const finishOnboarding = ({ preset, openChat, transferWanted, skip } = {}) => {
    if (preset) savePlantCountPreset(preset)
    setShowOnboarding(false)

    if (skip) {
      navigate(destination, { replace: true })
      return
    }

    if (openChat) {
      navigate('/home', { replace: true, state: { activeTab: 'chat' } })
      return
    }

    if (preset || transferWanted) {
      const handoffQuery = transferWanted ? '?handoff=1' : ''
      navigate(preset ? buildOnboardingAddPlantPath(preset) : `/add-plant${handoffQuery}`, {
        replace: true
      })
      return
    }

    navigate(destination, { replace: true })
  }

  const reattachPush = async () => {
    if (!isPushSupported()) return
    if (isIOS() && !isStandalone()) return
    if (Notification.permission !== 'granted') return
    if (isPushDisabledOnThisDevice()) return

    try {
      await subscribeToPush()
    } catch (error) {
      console.warn('Не удалось привязать push-подписку:', error)
    }
  }

  const focusField = ref => {
    window.setTimeout(() => {
      ref.current?.focus()
    }, 0)
  }

  const clearLoginFieldError = field => {
    if (loginErrorField === field) {
      setFormError('')
      setLoginErrorField('')
    }
  }

  const clearRegisterFieldError = field => {
    if (registerErrorField === field) {
      setFormError('')
      setRegisterErrorField('')
    }
  }

  const validateLoginForm = () => {
    if (!emailEntr.trim()) {
      return {
        field: 'email',
        message: t('Введите email.', 'Enter your email.'),
        ref: loginEmailRef
      }
    }
    if (!EMAIL_PATTERN.test(emailEntr.trim())) {
      return {
        field: 'email',
        message: t(
          'Введите email в формате name@example.com.',
          'Enter an email in the format name@example.com.'
        ),
        ref: loginEmailRef
      }
    }
    if (!passwordEntr) {
      return {
        field: 'password',
        message: t('Введите пароль.', 'Enter your password.'),
        ref: loginPasswordRef
      }
    }
    return null
  }

  const validateRegistrationForm = () => {
    const normalizedName = name.trim()
    if (!normalizedName) {
      return {
        field: 'name',
        message: t('Введите имя.', 'Enter your name.'),
        ref: registerNameRef
      }
    }
    if (normalizedName.length > 20) {
      return {
        field: 'name',
        message: t(
          'Имя должно содержать не более 20 символов.',
          'The name must be no more than 20 characters long.'
        ),
        ref: registerNameRef
      }
    }
    if (!email.trim()) {
      return {
        field: 'email',
        message: t('Введите email.', 'Enter your email.'),
        ref: registerEmailRef
      }
    }
    if (!EMAIL_PATTERN.test(email.trim())) {
      return {
        field: 'email',
        message: t(
          'Введите email в формате name@example.com.',
          'Enter an email in the format name@example.com.'
        ),
        ref: registerEmailRef
      }
    }
    if (!password) {
      return {
        field: 'password',
        message: t('Придумайте пароль.', 'Create a password.'),
        ref: registerPasswordRef
      }
    }
    if (password.length < 8) {
      return {
        field: 'password',
        message: t(
          'Пароль должен содержать не менее 8 символов.',
          'The password must be at least 8 characters long.'
        ),
        ref: registerPasswordRef
      }
    }
    if (!privacyPolicyAccepted) {
      return {
        field: 'consent',
        message: t(
          'Отметьте согласие на обработку персональных данных.',
          'Tick the consent to personal data processing.'
        ),
        ref: privacyConsentRef
      }
    }
    if (!termsAccepted) {
      return {
        field: 'consent',
        message: t(
          'Примите пользовательское соглашение.',
          'Accept the user agreement.'
        ),
        ref: termsConsentRef
      }
    }
    return null
  }

  const handleRegister = async event => {
    event.preventDefault()
    if (isSubmitting) return

    setRegisterAttempted(true)
    const validationError = validateRegistrationForm()
    if (validationError) {
      setFormError(validationError.message)
      setRegisterErrorField(validationError.field)
      focusField(validationError.ref)
      return
    }

    const normalizedName = name.trim()
    const shareToken =
      readShareToken() || readUtmShareToken(window.location.search) || null
    setIsSubmitting(true)
    setFormError('')
    setRegisterErrorField('')
    try {
      const response = await fetch(`${API_URL}/users/registration`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          privacyPolicyAccepted,
          termsAccepted,
          marketingConsent,
          name: normalizedName,
          rememberMe,
          timezone: detectTimeZone(),
          ...(shareToken ? { shareToken } : {})
        }),
        credentials: 'include'
      })

      if (response.status === 409) {
        setFormError(
          t(
            'Не удалось создать аккаунт. Если этот email уже зарегистрирован, войдите в аккаунт или восстановите пароль.',
            'Could not create the account. If this email is already registered, log in or reset your password.'
          )
        )
        return
      }

      if (!response.ok) {
        throw new Error(
          await getResponseMessage(
            response,
            t('Не удалось зарегистрироваться.', 'Could not sign up.')
          )
        )
      }

      const payload = await response.json().catch(() => ({}))
      trackEvent('register', { method: 'password' })
      clearShareToken()

      const answersCarried = guestChatAnswers
      applyGuestLinkResult(payload)

      await waitAtMost(reattachPush(), PUSH_REATTACH_TIMEOUT_MS)
      setCarriedChatAnswers(answersCarried)
      if (selection.matchedGuide) navigate(destination, { replace: true })
      else setShowOnboarding(true)
    } catch (error) {
      console.error('Ошибка регистрации:', error)
      setFormError(
        error.message ||
          t(
            'Ошибка при регистрации. Попробуйте ещё раз.',
            'Sign-up failed. Please try again.'
          )
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleLogin = async event => {
    event.preventDefault()
    if (isSubmitting) return

    setLoginAttempted(true)
    const validationError = validateLoginForm()
    if (validationError) {
      setFormError(validationError.message)
      setLoginErrorField(validationError.field)
      focusField(validationError.ref)
      return
    }

    setIsSubmitting(true)
    setFormError('')
    setLoginErrorField('')
    try {
      const response = await fetch(`${API_URL}/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailEntr.trim(),
          password: passwordEntr,
          rememberMe
        }),
        credentials: 'include'
      })

      if (!response.ok) {
        throw new Error(
          await getResponseMessage(
            response,
            t('Неверный email или пароль.', 'Incorrect email or password.')
          )
        )
      }

      const payload = await response.json().catch(() => ({}))
      applyGuestLinkResult(payload)
      await waitAtMost(reattachPush(), PUSH_REATTACH_TIMEOUT_MS)
      navigate(destination, { replace: true })
    } catch (error) {
      console.error('Ошибка входа:', error)
      setFormError(
        error.message ||
          t(
            'Ошибка при входе. Попробуйте ещё раз.',
            'Login failed. Please try again.'
          )
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handlePasskeyLogin = async () => {
    if (isPasskeyLoginLoading) return

    setIsPasskeyLoginLoading(true)
    setFormError('')
    try {
      const payload = await loginWithPasskey(emailEntr.trim(), rememberMe)
      applyGuestLinkResult(payload)
      await waitAtMost(reattachPush(), PUSH_REATTACH_TIMEOUT_MS)
      navigate(destination, { replace: true })
    } catch (error) {
      console.error('Ошибка входа по ключу доступа:', error)
      setFormError(
        t(
          `Не удалось войти с ключом доступа: ${
            error.message || 'попробуйте ещё раз.'
          }`,
          `Could not log in with the passkey: ${
            error.message || 'please try again.'
          }`
        )
      )
    } finally {
      setIsPasskeyLoginLoading(false)
    }
  }

  const getPasswordStrength = value => {
    if (!value) return -1

    let score = 0
    if (value.length >= 8) score += 1
    if (/\p{L}/u.test(value) && /\d/.test(value)) score += 1
    if (/[^\p{L}\d]/u.test(value)) score += 1
    if (value.length >= 12) score += 1

    return Math.max(0, Math.min(3, score - 1))
  }

  const strengthLevels = [
    { label: t('Очень слабый', 'Very weak'), color: '#8B3A3A' },
    { label: t('Слабый', 'Weak'), color: '#B5714B' },
    { label: t('Средний', 'Medium'), color: '#C9A227' },
    { label: t('Надёжный', 'Strong'), color: '#5A6E60' }
  ]
  const passwordStrength = getPasswordStrength(password)
  const currentLevel =
    passwordStrength >= 0 ? strengthLevels[passwordStrength] : null

  const handleSwitch = () => {
    setIsLogin(value => !value)
    setFormError('')
    setLoginErrorField('')
    setRegisterErrorField('')
    setLoginAttempted(false)
    setRegisterAttempted(false)
  }

  return (
    <main
      className={`blocksOfToService ${
        isLogin ? 'authModeLogin' : 'authModeRegistration'
      }`}
    >
      <header className='authBrand'>
        <Link
          to='/'
          className='authBrandLink'
          aria-label={t('Лейка — на главную страницу', 'Watered — home page')}
        >
          <ThemedIcon src={LogoBox} alt='' />
          <span className='authBrandName'>{t('Лейка', 'Watered')}</span>
        </Link>
        <Link to='/' className='authHomeLink'>
          {t('На главную', 'Home')}
        </Link>
      </header>
      <section
        className='borderOther'
        aria-label={t('Вход и регистрация', 'Log in and sign up')}
      >
        <div className='borderInner'>
          <div className={`slider-panel ${isLogin ? 'right' : 'left'}`}>
            <ThemedIcon src={LogoBox} alt='' />
            <h1>
              {isLogin
                ? t('С возвращением', 'Welcome back')
                : t('Создать аккаунт', 'Create an account')}
            </h1>
            <p>
              {isLogin
                ? t(
                    'Войдите, чтобы продолжить уход за растениями',
                    'Log in to keep caring for your plants'
                  )
                : t(
                    'Начните ухаживать за растениями вместе с «Лейкой»',
                    'Start caring for your plants with Watered'
                  )}
            </p>
          </div>

          <div
            className='blocks-wrapper'
            ref={blocksWrapperRef}
            style={
              mobilePanelsHeight === null
                ? undefined
                : { height: `${mobilePanelsHeight}px` }
            }
          >
            <section
              className='blocksOfEntrance'
              aria-label={t('Вход в аккаунт', 'Log in to your account')}
              aria-hidden={!isLogin}
              inert={!isLogin}
              ref={loginPanelRef}
            >
              <form onSubmit={handleLogin} noValidate>
                <label className='emailEntrance' htmlFor='login-email'>
                  <span>Email</span>
                  <div className='inputShell'>
                    <img src={mail} alt='' />
                    <input
                      id='login-email'
                      type='email'
                      name='login-email'
                      placeholder='name@example.com'
                      autoComplete='username'
                      autoCapitalize='none'
                      spellCheck='false'
                      required
                      ref={loginEmailRef}
                      aria-invalid={
                        loginAttempted && loginErrorField === 'email'
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        loginAttempted && loginErrorField === 'email'
                          ? 'loginFormError'
                          : undefined
                      }
                      value={emailEntr}
                      onChange={event => {
                        setEmailEntr(event.target.value)
                        clearLoginFieldError('email')
                      }}
                    />
                  </div>
                </label>

                <div className='passwordEntrance'>
                  <label htmlFor='login-password'>{t('Пароль', 'Password')}</label>
                  <div className='inputShell'>
                    <img src={lock} alt='' />
                    <input
                      id='login-password'
                      type={showLoginPassword ? 'text' : 'password'}
                      name='login-password'
                      placeholder={t('Пароль', 'Password')}
                      autoComplete='current-password'
                      required
                      ref={loginPasswordRef}
                      aria-invalid={
                        loginAttempted && loginErrorField === 'password'
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        loginAttempted && loginErrorField === 'password'
                          ? 'loginFormError'
                          : undefined
                      }
                      value={passwordEntr}
                      onChange={event => {
                        setPasswordEntr(event.target.value)
                        clearLoginFieldError('password')
                      }}
                    />
                    <button
                      className='passwordVisibility'
                      type='button'
                      aria-controls='login-password'
                      aria-label={
                        showLoginPassword
                          ? t('Скрыть пароль', 'Hide password')
                          : t('Показать пароль', 'Show password')
                      }
                      aria-pressed={showLoginPassword}
                      onClick={() => setShowLoginPassword(value => !value)}
                    >
                      <img src={eye} alt='' />
                    </button>
                  </div>
                </div>
                <div className='loginOptions'>
                  <label className='rememberMeLabel'>
                    <input
                      type='checkbox'
                      className='rememberMeCheckbox'
                      checked={rememberMe}
                      onChange={event => setRememberMe(event.target.checked)}
                    />
                    <span>{t('Запомнить меня', 'Remember me')}</span>
                  </label>
                  <button
                    className='resetPassword'
                    type='button'
                    onClick={() => navigate('/reset-password')}
                  >
                    {t('Забыли пароль?', 'Forgot your password?')}
                  </button>
                </div>
                {formError && (
                  <p id='loginFormError' className='formError' role='alert'>
                    {formError}
                  </p>
                )}

                <button
                  className='buttonEntrance'
                  type='submit'
                  disabled={isSubmitting || isPasskeyLoginLoading}
                >
                  {isSubmitting
                    ? t('Выполняется вход...', 'Logging in...')
                    : t('Войти', 'Log in')}
                </button>

                <div className='orEntrance' aria-hidden='true'>
                  <span />
                  <p>{t('или', 'or')}</p>
                  <span />
                </div>

                <button
                  type='button'
                  disabled={isSubmitting || isPasskeyLoginLoading}
                  onClick={handlePasskeyLogin}
                  className='buttonPasskeyLogin'
                >
                  <img src={fingerprint} alt='' />
                  <span>
                    {isPasskeyLoginLoading
                      ? t('Подтвердите вход...', 'Confirm your login...')
                      : t('Войти с ключом доступа', 'Log in with a passkey')}
                  </span>
                </button>
              </form>

              <div className='formSwitch'>
                <span>{t('Нет аккаунта?', "Don't have an account?")}</span>
                <button
                  className='switch-btn'
                  type='button'
                  onClick={handleSwitch}
                >
                  {t('Создать аккаунт', 'Create an account')}
                </button>
              </div>
            </section>

            <section
              className='blocksRegistration'
              aria-label={t('Создание аккаунта', 'Creating an account')}
              aria-hidden={isLogin}
              inert={isLogin}
              ref={registrationPanelRef}
            >
              <form onSubmit={handleRegister} noValidate>
                <label className='goodOfRegistrationName' htmlFor='registration-name'>
                  <span>{t('Имя', 'Name')}</span>
                  <div className='inputShell'>
                    <img src={user} alt='' />
                    <input
                      id='registration-name'
                      type='text'
                      name='name'
                      placeholder={t('Как вас зовут', 'Your name')}
                      autoComplete='name'
                      maxLength={20}
                      required
                      ref={registerNameRef}
                      aria-invalid={
                        registerAttempted && registerErrorField === 'name'
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        registerAttempted && registerErrorField === 'name'
                          ? 'registrationFormError'
                          : undefined
                      }
                      value={name}
                      onChange={event => {
                        setName(event.target.value)
                        clearRegisterFieldError('name')
                      }}
                    />
                  </div>
                </label>

                <label className='goodOfRegistrationEmail' htmlFor='registration-email'>
                  <span>Email</span>
                  <div className='inputShell'>
                    <img src={mail} alt='' />
                    <input
                      id='registration-email'
                      type='email'
                      name='registration-email'
                      placeholder='name@example.com'
                      autoComplete='email'
                      autoCapitalize='none'
                      spellCheck='false'
                      required
                      ref={registerEmailRef}
                      aria-invalid={
                        registerAttempted && registerErrorField === 'email'
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        registerAttempted && registerErrorField === 'email'
                          ? 'registrationFormError'
                          : undefined
                      }
                      value={email}
                      onChange={event => {
                        setEmail(event.target.value)
                        clearRegisterFieldError('email')
                      }}
                    />
                  </div>
                </label>

                <div className='goodOfRegistrationPassword'>
                  <label htmlFor='registration-password'>{t('Пароль', 'Password')}</label>
                  <div className='inputShell'>
                    <img src={lock} alt='' />
                    <input
                      id='registration-password'
                      type={showRegistrationPassword ? 'text' : 'password'}
                      name='registration-password'
                      placeholder={t('Не менее 8 символов', 'At least 8 characters')}
                      autoComplete='new-password'
                      minLength={8}
                      required
                      ref={registerPasswordRef}
                      aria-invalid={
                        registerAttempted && registerErrorField === 'password'
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        registerAttempted && registerErrorField === 'password'
                          ? 'registrationFormError'
                          : undefined
                      }
                      value={password}
                      onChange={event => {
                        setPassword(event.target.value)
                        clearRegisterFieldError('password')
                      }}
                    />
                    <button
                      className='passwordVisibility'
                      type='button'
                      aria-controls='registration-password'
                      aria-label={
                        showRegistrationPassword
                          ? t('Скрыть пароль', 'Hide password')
                          : t('Показать пароль', 'Show password')
                      }
                      aria-pressed={showRegistrationPassword}
                      onClick={() =>
                        setShowRegistrationPassword(value => !value)
                      }
                    >
                      <img src={eye} alt='' />
                    </button>
                  </div>
                </div>

                <div
                  className='passwordStrengthContainer'
                  style={
                    currentLevel
                      ? { '--strength-color': currentLevel.color }
                      : undefined
                  }
                >
                  <div
                    className='passwordStrength'
                    role='meter'
                    aria-label={t('Надёжность пароля', 'Password strength')}
                    aria-valuemin={0}
                    aria-valuemax={3}
                    aria-valuenow={Math.max(0, passwordStrength)}
                    aria-valuetext={
                      currentLevel?.label || t('Не указана', 'Not specified')
                    }
                  >
                    {strengthLevels.map((level, index) => (
                      <span
                        key={level.label}
                        className={index <= passwordStrength ? 'filled' : ''}
                      />
                    ))}
                  </div>
                  <div className='passwordStrengthText' aria-live='polite'>
                    <span className='strength-label'>
                      {currentLevel
                        ? currentLevel.label
                        : t('Надёжность пароля', 'Password strength')}
                    </span>
                    <span className='strength-hint'>
                      {t(
                        '8+ символов, буквы и цифры',
                        '8+ characters, letters and numbers'
                      )}
                    </span>
                  </div>
                </div>
                <div className='godOFcosentOption'>
                  <label className='consentOption'>
                    <input
                      type='checkbox'
                      checked={privacyPolicyAccepted}
                      ref={privacyConsentRef}
                      aria-required='true'
                      aria-invalid={
                        registerAttempted && !privacyPolicyAccepted
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        registerAttempted && !privacyPolicyAccepted
                          ? 'registrationFormError'
                          : undefined
                      }
                      onChange={event => {
                        setPrivacyPolicyAccepted(event.target.checked)
                        clearRegisterFieldError('consent')
                      }}
                    />
                    <span>
                      {t(
                        'Даю отдельное согласие на обработку',
                        'I give separate consent to the processing of'
                      )}{' '}
                      <a
                        href={LEGAL_DOCS.consent[getUiLang()]}
                        target='_blank'
                        rel='noreferrer'
                      >
                        {t('персональных данных', 'personal data')}
                      </a>
                    </span>
                  </label>
                  <label className='consentOption'>
                    <input
                      type='checkbox'
                      checked={termsAccepted}
                      ref={termsConsentRef}
                      aria-required='true'
                      aria-invalid={
                        registerAttempted && !termsAccepted
                          ? 'true'
                          : undefined
                      }
                      aria-describedby={
                        registerAttempted && !termsAccepted
                          ? 'registrationFormError'
                          : undefined
                      }
                      onChange={event => {
                        setTermsAccepted(event.target.checked)
                        clearRegisterFieldError('consent')
                      }}
                    />
                    <span>
                      {t('Принимаю', 'I accept the')}{' '}
                      <a href={LEGAL_DOCS.terms[getUiLang()]} target='_blank' rel='noreferrer'>
                        {t('пользовательское соглашение', 'user agreement')}
                      </a>
                    </span>
                  </label>
                  <p className='consentPolicyNotice'>
                    {t(
                      'До регистрации ознакомьтесь с',
                      'Before signing up, please read the'
                    )}{' '}
                    <a
                      href={LEGAL_DOCS.privacy[getUiLang()]}
                      target='_blank'
                      rel='noreferrer'
                    >
                      {t(
                        'Политикой обработки персональных данных',
                        'Personal Data Processing Policy'
                      )}
                    </a>
                    .
                  </p>
                  <div className='marketingConsent'>
                    <div className='marketingConsentHead'>
                      <img src={sparkles} alt='' />
                      <div>
                        <strong>
                          {t(
                            'Итоги недели и советы по уходу',
                            'Weekly summary and care tips'
                          )}
                        </strong>
                        <p className='marketingConsentBenefit'>
                          {t(
                            'Раз в неделю пришлём, что полито и что пропущено, и один совет по вашим растениям. Без спама — отписка в один клик.',
                            'Once a week, we will send you what was watered and what was missed, plus one tip for your plants. No spam — unsubscribe in one click.'
                          )}
                        </p>
                      </div>
                    </div>
                    <label className='consentOption marketingConsentOption'>
                      <input
                        type='checkbox'
                        checked={marketingConsent}
                        onChange={event =>
                          setMarketingConsent(event.target.checked)
                        }
                      />
                      <span>
                        {t(
                          'Да, присылайте итоги недели и советы',
                          'Yes, send me the weekly summary and tips'
                        )}
                      </span>
                    </label>
                    <p className='consentPolicyNotice'>
                      {t(
                        'Необязательно: зарегистрироваться можно и без этого согласия. Отписаться можно в любом письме — подробнее в',
                        'Optional: you can sign up without this consent. You can unsubscribe from any email — see the'
                      )}{' '}
                      <a
                        href={LEGAL_DOCS.privacy[getUiLang()]}
                        target='_blank'
                        rel='noreferrer'
                      >
                        {t('Политике', 'Policy')}
                      </a>
                      .
                    </p>
                  </div>
                </div>
                {formError && (
                  <p id='registrationFormError' className='formError' role='alert'>
                    {formError}
                  </p>
                )}

                <button
                  className='buttonRegistration'
                  type='submit'
                  disabled={isSubmitting || isPasskeyLoginLoading}
                >
                  {isSubmitting
                    ? t('Создаём аккаунт...', 'Creating your account...')
                    : t('Зарегистрироваться', 'Sign up')}
                </button>
              </form>

              {guestChatAnswers > 0 && (
                <div className='registrationCarryNotice'>
                  <img src={sparkles} alt='' />
                  <div>
                    <strong>
                      {t(
                        'Ваши вопросы и диагноз сохранятся',
                        'Your questions and diagnosis will be saved'
                      )}
                    </strong>
                    <p>
                      {t(
                        `${formatAnswersCount(guestChatAnswers)} из гостевого чата остаются на этом устройстве. После входа перенесём их в аккаунт, если сервер подтвердит перенос.`,
                        `${formatAnswersCount(guestChatAnswers)} from the guest chat will stay on this device. After you log in, we will move them to your account if the server confirms the transfer.`
                      )}
                    </p>
                  </div>
                </div>
              )}

              <div className='securityTransfer'>
                <img src={shieldcheck} alt='' />
                <span>
                  {t(
                    'Данные передаются по защищённому каналу',
                    'Your data is sent over a secure channel'
                  )}
                </span>
              </div>

              <div className='formSwitch'>
                <span>{t('Уже есть аккаунт?', 'Already have an account?')}</span>
                <button
                  className='switch-btn'
                  type='button'
                  onClick={handleSwitch}
                >
                  {t('Войти', 'Log in')}
                </button>
              </div>
            </section>
          </div>
        </div>
      </section>
      {showOnboarding && (
        <RegistrationOnboarding
          carriedChatAnswers={carriedChatAnswers}
          guestChatLinked={guestChatLinked === true}
          wantedPlantsCount={wantedPlantsCount}
          onFinish={finishOnboarding}
        />
      )}
    </main>
  )
}

export default Registration
