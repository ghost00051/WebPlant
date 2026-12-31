import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import './profile.css'
import Pencil from '../../assets/pencil.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import {
  isPasskeySupported,
  listPasskeys,
  registerPasskey
} from '../../utils/passkey.js'
import {
  getActivePushSubscription,
  isIOS,
  isPushSupported,
  isStandalone,
  requestPermission,
  setPushDisabledOnThisDevice,
  subscribeToPush,
  syncPushSubscription,
  unsubscribeFromPush
} from '../../utils/pushNotifications.js'
import { TAB_ELEMENT_ID, TAB_PANEL_ID } from '../tools/tabs.js'
import { API_URL, getCareStreak } from '../../utils/api.js'
import { openCookieConsentSettings } from '../../utils/cookieConsentSettings.js'
import { fetchWithTimeout } from '../../utils/fetchWithTimeout.js'
import { FEEDBACK_EMAIL, getFeedbackMailto } from '../../utils/feedback.js'
import { useTheme } from '../../context/useTheme.js'
import GardenShareCard from '../gardenShare/GardenShareCard.jsx'
import RuStoreBadge from '../RuStoreBadge/RuStoreBadge.jsx'
import MessengerBots from '../messengerBots/MessengerBots.jsx'
import { clearOfflineApiCache } from '../../utils/offlineQueue.js'
import {
  achievementsSummaryText,
  buildProfileAchievements
} from '../../utils/profileAchievements.js'
import { streakCountLabel } from '../../utils/careStreak.js'
import CalendarIcon from '../../assets/CalendarIcon.svg'
import dropletIcon from '../../assets/droplet.svg'
import leafIcon from '../../assets/leaf.svg'
import './dark-theme.css'
import { getUiLang, t } from '../../i18n/ui.js'

const ACHIEVEMENT_ICONS = {
  calendar: CalendarIcon,
  plants: leafIcon,
  waterings: dropletIcon
}

const AdminPushPanel = lazy(() => import('../adminPush/AdminPushPanel.jsx'))
const AdminMailPanel = lazy(() => import('../adminMail/AdminMailPanel.jsx'))

function Profile () {
  const { theme, themeMode, setThemePreference } = useTheme()
  const [profile, setProfile] = useState(null)
  const [plant, setPlant] = useState()
  const [history, setHistory] = useState()
  const [completion, setCompletion] = useState(null)
  const [plantsLoadError, setPlantsLoadError] = useState('')
  const [historyLoadError, setHistoryLoadError] = useState('')
  const [completionLoadError, setCompletionLoadError] = useState('')
  const [careStreak, setCareStreak] = useState(null)
  const [passkeyCount, setPasskeyCount] = useState(null)
  const [passkeySupported, setPasskeySupported] = useState(false)
  const [isRegisteringPasskey, setIsRegisteringPasskey] = useState(false)
  const [passkeyMessage, setPasskeyMessage] = useState('')
  const [passkeyError, setPasskeyError] = useState('')
  const [pushEnabled, setPushEnabled] = useState(false)
  const [pushLoading, setPushLoading] = useState(true)
  const [pushChanging, setPushChanging] = useState(false)
  const [pushError, setPushError] = useState('')
  const [morningSummaryEnabled, setMorningSummaryEnabled] = useState(false)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [summaryChanging, setSummaryChanging] = useState(false)
  const [summaryError, setSummaryError] = useState('')
  const [careAdviceEnabled, setCareAdviceEnabled] = useState(true)
  const [careAdviceLoading, setCareAdviceLoading] = useState(true)
  const [careAdviceChanging, setCareAdviceChanging] = useState(false)
  const [careAdviceError, setCareAdviceError] = useState('')
  const [themeError, setThemeError] = useState('')
  const [themeChanging, setThemeChanging] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [exportBusy, setExportBusy] = useState(false)
  const [exportStatus, setExportStatus] = useState('')
  const [exportError, setExportError] = useState('')
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const deleteTriggerRef = useRef(null)
  const deleteDialogRef = useRef(null)
  const deleteInputRef = useRef(null)
  const navigate = useNavigate()

  const getProfile = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/users/me`, {
        method: 'GET',
        credentials: 'include'
      })
      if (response.ok) {
        const data = await response.json()
        setProfile(data)
      }
    } catch (error) {
      console.error('Ошибка получения профиля:', error)
    }
  }, [])

  const getAllPlant = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/plants/`, {
        method: 'GET',
        credentials: 'include'
      })
      if (!response.ok) {
        setPlantsLoadError(t('Не удалось загрузить растения.', 'Could not load plants.'))
        return
      }
      const data = await response.json()
      if (Array.isArray(data)) {
        setPlantsLoadError('')
        setPlant(data.length)
      } else {
        setPlantsLoadError(t('Сервер вернул некорректный список растений.', 'The server returned an invalid plant list.'))
      }
    } catch (error) {
      console.error('Ошибка получения расписания:', error)
      setPlantsLoadError(t('Не удалось загрузить растения.', 'Could not load plants.'))
    }
  }, [])

  const getPlantHistory = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/plants/history`, {
        method: 'GET',
        credentials: 'include'
      })
      if (!response.ok) {
        setHistoryLoadError(t('Не удалось загрузить историю поливов.', 'Could not load watering history.'))
        return
      }
      const data = await response.json()
      if (!Number.isInteger(data.total) || data.total < 0) {
        throw new Error(t('Сервер вернул некорректное количество поливов', 'The server returned an invalid watering count'))
      }
      setHistoryLoadError('')
      setHistory(data.total)
    } catch (error) {
      console.error('Ошибка получения истории:', error)
      setHistoryLoadError(t('Не удалось загрузить историю поливов.', 'Could not load watering history.'))
    }
  }, [])

  const getCompletion = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/plants/stats/completion`, {
        method: 'GET',
        credentials: 'include'
      })
      if (!res.ok) {
        setCompletionLoadError(t('Не удалось посчитать статистику поливов.', 'Could not calculate watering statistics.'))
        return
      }
      const data = await res.json()
      setCompletionLoadError('')
      setCompletion(data)
    } catch (e) {
      console.error('Ошибка completion:', e)
      setCompletionLoadError(t('Не удалось посчитать статистику поливов.', 'Could not calculate watering statistics.'))
    }
  }, [])

  const retryProfileStats = useCallback(() => {
    setPlantsLoadError('')
    setHistoryLoadError('')
    setCompletionLoadError('')
    void Promise.all([getAllPlant(), getPlantHistory(), getCompletion()])
  }, [getAllPlant, getPlantHistory, getCompletion])

  useEffect(() => {
    const loadProfileData = async () => {
      await Promise.all([
        getProfile(),
        getAllPlant(),
        getPlantHistory(),
        getCompletion()
      ])
    }

    loadProfileData()
  }, [getProfile, getAllPlant, getPlantHistory, getCompletion])

  useEffect(() => {
    let isMounted = true

    getCareStreak()
      .then(streak => {
        if (isMounted) setCareStreak(streak)
      })
      .catch(error => {
        console.warn('Не удалось загрузить серию ухода:', error)
      })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    listPasskeys()
      .then(registeredPasskeys => {
        if (isMounted) setPasskeyCount(registeredPasskeys.length)
      })
      .catch(error => {
        if (!isMounted) return
        console.error('Ошибка загрузки ключей доступа:', error)
        setPasskeyError(
          t('Не удалось загрузить ключи доступа. Обновите страницу и попробуйте ещё раз.', 'Could not load passkeys. Refresh the page and try again.')
        )
      })

    isPasskeySupported().then(supported => {
      if (isMounted) setPasskeySupported(supported)
    })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    fetch(`${API_URL}/users/me/notification-preferences`, {
      method: 'GET',
      credentials: 'include'
    })
      .then(async response => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }
        return response.json()
      })
      .then(preferences => {
        if (isMounted) {
          setMorningSummaryEnabled(preferences.morning_summary_enabled === true)
          setCareAdviceEnabled(preferences.care_advice_enabled !== false)
        }
      })
      .catch(error => {
        console.error('Ошибка загрузки настроек уведомлений:', error)
        if (isMounted) setSummaryError(t('Не удалось загрузить настройку сводки.', 'Could not load the summary setting.'))
      })
      .finally(() => {
        if (isMounted) {
          setSummaryLoading(false)
          setCareAdviceLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    let isMounted = true

    const loadPushState = async () => {
      if (!isPushSupported() || Notification.permission !== 'granted') {
        if (isMounted) setPushLoading(false)
        return
      }

      try {
        const subscription = await getActivePushSubscription()
        if (!isMounted) return

        if (!subscription) {
          setPushEnabled(false)
          return
        }

        setPushEnabled(true)


        await syncPushSubscription({
          onError: error => {
            if (isMounted) {
              setPushError(
                error?.message ||
                  t('Не удалось синхронизировать push-подписку с сервером. Включите уведомления ещё раз.', 'Could not sync the push subscription with the server. Turn notifications on again.')
              )
            }
          }
        })
      } catch (error) {
        console.error('Ошибка проверки push-подписки:', error)
        if (isMounted) {
          setPushError(
            t('Не удалось проверить push-подписку. Попробуйте включить её ещё раз.', 'Could not check the push subscription. Try turning it on again.')
          )
        }
      } finally {
        if (isMounted) setPushLoading(false)
      }
    }

    loadPushState()
    return () => {
      isMounted = false
    }
  }, [])

  const handlePushChange = async event => {
    const shouldEnable = event.target.checked
    if (pushChanging) return

    setPushChanging(true)
    setPushError('')
    try {
      if (shouldEnable) {
        if (!isPushSupported()) {
          throw new Error(t('Push-уведомления не поддерживаются этим браузером', 'Push notifications are not supported by this browser'))
        }
        if (isIOS() && !isStandalone()) {
          throw new Error(
            t('На iPhone или iPad сначала добавьте приложение на экран «Домой» и откройте его оттуда', 'On iPhone or iPad, first add the app to your Home Screen and open it from there')
          )
        }

        const granted = await requestPermission()
        if (!granted) {
          throw new Error(
            t('Разрешение на уведомления не получено. Разрешите уведомления в настройках браузера и попробуйте включить ещё раз.', 'Notification permission was not granted. Allow notifications in your browser settings and try turning them on again.')
          )
        }

        await subscribeToPush()
        setPushDisabledOnThisDevice(false)
        setPushEnabled(true)
        return
      }

      let unsubscribeError = null
      try {
        await unsubscribeFromPush()
      } catch (error) {
        unsubscribeError = error
      }



      setPushDisabledOnThisDevice(true)
      setPushEnabled(false)
      if (unsubscribeError) {
        setPushError(
          unsubscribeError.message ||
            t('Локально уведомления отключены, но не удалось сообщить серверу. Позже подписка будет удалена автоматически.', 'Notifications are off locally, but the server could not be notified. The subscription will be deleted automatically later.')
        )
      }
    } catch (error) {
      console.error('Ошибка изменения push-подписки:', error)
      setPushError(
        error.message || t('Не удалось изменить настройку push-уведомлений', 'Could not change the push notification setting')
      )
    } finally {
      setPushChanging(false)
    }
  }

  const handleMorningSummaryChange = async event => {
    const enabled = event.target.checked
    if (summaryChanging) return
    if (enabled && !pushEnabled) {
      setSummaryError(t('Сначала включите push-уведомления на этом устройстве.', 'First turn on push notifications on this device.'))
      return
    }

    setSummaryChanging(true)
    setSummaryError('')
    try {
      const response = await fetch(
        `${API_URL}/users/me/notification-preferences`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ morning_summary_enabled: enabled })
        }
      )
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.message || `HTTP ${response.status}`)
      }

      const preferences = await response.json()
      setMorningSummaryEnabled(preferences.morning_summary_enabled === true)
    } catch (error) {
      console.error('Ошибка изменения утренней сводки:', error)
      setSummaryError(error.message || t('Не удалось изменить настройку сводки.', 'Could not change the summary setting.'))
    } finally {
      setSummaryChanging(false)
    }
  }

  const handleCareAdviceChange = async event => {
    const enabled = event.target.checked
    if (careAdviceChanging) return

    setCareAdviceChanging(true)
    setCareAdviceError('')
    try {
      const response = await fetch(
        `${API_URL}/users/me/notification-preferences`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ care_advice_enabled: enabled })
        }
      )
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.message || `HTTP ${response.status}`)
      }

      const preferences = await response.json()
      setCareAdviceEnabled(preferences.care_advice_enabled !== false)
    } catch (error) {
      console.error('Ошибка изменения советов по уходу:', error)
      setCareAdviceError(error.message || t('Не удалось изменить настройку советов.', 'Could not change the care tips setting.'))
    } finally {
      setCareAdviceChanging(false)
    }
  }

  const handleThemeChange = async nextTheme => {
    if (themeChanging || themeMode === nextTheme) return
    setThemeChanging(true)
    setThemeError('')
    try {
      await setThemePreference(nextTheme)
    } catch (error) {
      setThemeError(error.message || t('Не удалось сохранить тему оформления.', 'Could not save the theme.'))
    } finally {
      setThemeChanging(false)
    }
  }

  const handleRegisterPasskey = async () => {
    if (isRegisteringPasskey) return

    setIsRegisteringPasskey(true)
    setPasskeyError('')
    setPasskeyMessage('')

    try {
      await registerPasskey(t('Ключ доступа', 'Passkey'))
      setPasskeyCount(count => (count ?? 0) + 1)
      setPasskeyMessage(
        t('Ключ доступа создан. Теперь с его помощью можно входить в аккаунт.', 'Passkey created. You can now use it to sign in to your account.')
      )
    } catch (error) {
      console.error('Ошибка создания ключа доступа:', error)
      setPasskeyError(
        error.message || t('Не удалось создать ключ доступа. Попробуйте ещё раз.', 'Could not create the passkey. Try again.')
      )
    } finally {
      setIsRegisteringPasskey(false)
    }
  }
  const exitOfProduct = async () => {
    setLogoutError('')

    await Promise.race([
      unsubscribeFromPush().catch(() => {}),
      new Promise(resolve => setTimeout(resolve, 3000))
    ]).catch(() => {})
    try {
      const response = await fetchWithTimeout(`${API_URL}/users/logout`, {
        method: 'POST',
        credentials: 'include'
      })
      if (!response.ok) {
        throw new Error(t(`Не удалось выйти из аккаунта: HTTP ${response.status}`, `Could not sign out: HTTP ${response.status}`))
      }
    } catch (error) {
      console.error('Ошибка выхода:', error)
      setLogoutError(
        error.message || t('Не удалось выйти из аккаунта. Попробуйте ещё раз.', 'Could not sign out. Try again.')
      )
      return
    }
    void clearOfflineApiCache()
    navigate('/login')
  }

  const exportData = async () => {
    if (exportBusy) return

    setExportBusy(true)
    setExportStatus('')
    setExportError('')
    try {
      const response = await fetchWithTimeout(`${API_URL}/users/me/export`, {
        method: 'GET',
        credentials: 'include'
      })
      if (response.status === 401) {
        navigate('/login', { replace: true })
        return
      }
      if (!response.ok) {
        if (response.status === 404 || response.status === 501) {
          throw new Error(
            t('Экспорт данных пока недоступен. Функция появится после обновления сервера.', 'Data export is not available yet. This feature will appear after the server is updated.')
          )
        }
        const data = await response.json().catch(() => ({}))
        throw new Error(
          data.message || t(`Не удалось подготовить экспорт: HTTP ${response.status}`, `Could not prepare the export: HTTP ${response.status}`)
        )
      }
      const data = await response.json().catch(() => null)
      if (!data || typeof data !== 'object') {
        throw new Error(t('Сервер вернул некорректные данные для экспорта.', 'The server returned invalid export data.'))
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json'
      })
      const blobUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = blobUrl
      link.download = `${t('leyka-data', 'watered-data')}-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)

      setExportStatus(t('Файл с вашими данными скачивается.', 'Your data file is downloading.'))
    } catch (error) {
      console.error('Ошибка экспорта данных:', error)
      setExportError(error.message || t('Не удалось экспортировать данные. Попробуйте ещё раз.', 'Could not export your data. Try again.'))
    } finally {
      setExportBusy(false)
    }
  }

  const openDeleteDialog = () => {
    if (deleteBusy) return
    setDeleteConfirmText('')
    setDeleteError('')
    setDeleteDialogOpen(true)
  }

  const closeDeleteDialog = () => {
    if (deleteBusy) return
    setDeleteDialogOpen(false)
    setDeleteError('')
    deleteTriggerRef.current?.focus?.()
  }

  const confirmDeleteAccount = async () => {
    if (deleteBusy) return
    if (deleteConfirmText.trim().toUpperCase() !== t('УДАЛИТЬ', 'DELETE')) {
      setDeleteError(t('Введите слово УДАЛИТЬ, чтобы подтвердить удаление.', 'Type DELETE to confirm account deletion.'))
      return
    }

    setDeleteBusy(true)
    setDeleteError('')
    try {
      const response = await fetchWithTimeout(`${API_URL}/users/me`, {
        method: 'DELETE',
        credentials: 'include'
      })
      if (!response.ok) {
        if (response.status === 404 || response.status === 501) {
          throw new Error(
            t('Удаление аккаунта пока недоступно. Функция появится после обновления сервера.', 'Account deletion is not available yet. This feature will appear after the server is updated.')
          )
        }
        const data = await response.json().catch(() => ({}))
        throw new Error(
          data.message || t(`Не удалось удалить аккаунт: HTTP ${response.status}`, `Could not delete the account: HTTP ${response.status}`)
        )
      }

      setDeleteDialogOpen(false)
      await fetchWithTimeout(`${API_URL}/users/logout`, {
        method: 'POST',
        credentials: 'include'
      }).catch(() => {})
      void clearOfflineApiCache()
      navigate('/', { replace: true })
    } catch (error) {
      console.error('Ошибка удаления аккаунта:', error)
      setDeleteError(error.message || t('Не удалось удалить аккаунт. Попробуйте ещё раз.', 'Could not delete the account. Try again.'))
    } finally {
      setDeleteBusy(false)
    }
  }

  useEffect(() => {
    if (!deleteDialogOpen) return undefined

    const dialog = deleteDialogRef.current
    const previouslyFocused = deleteTriggerRef.current
    const focusableSelector =
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

    const getFocusable = () =>
      Array.from(dialog?.querySelectorAll(focusableSelector) ?? [])
        .filter(element => element.offsetParent !== null)

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!deleteBusy) {
          setDeleteDialogOpen(false)
          setDeleteError('')
          deleteTriggerRef.current?.focus?.()
        }
        return
      }
      if (event.key !== 'Tab') return

      const items = getFocusable()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    const frame = window.requestAnimationFrame(() => deleteInputRef.current?.focus?.())

    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [deleteDialogOpen, deleteBusy])


  if (!profile) {
    return (
      <div
        className='profilePage'
        role='tabpanel'
        id={TAB_PANEL_ID('profile')}
        aria-labelledby={TAB_ELEMENT_ID('profile')}
      >
        <p>{t('Загрузка...', 'Loading...')}</p>
      </div>
    )
  }

  const displayName =
    profile.name?.trim() || profile.username || profile.email || '?'
  const isAdmin = profile.role === 'ADMIN'
  const achievementsReady = Number.isInteger(plant) && Number.isInteger(history)
  const achievements = buildProfileAchievements({
    createdAt: profile.createdAt ?? profile.created_at,
    plantCount: plant,
    wateringCount: history
  })
  const bestStreak = Number(careStreak?.best) > 0
    ? Math.floor(Number(careStreak.best))
    : null

  return (
    <div
      className='profilePage'
      role='tabpanel'
      id={TAB_PANEL_ID('profile')}
      aria-labelledby={TAB_ELEMENT_ID('profile')}
    >
      <div className='headerBlocskProfils'>
        <h1>{t('Личный кабинет', 'My account')}</h1>
      </div>
      <div className='blocksDescriptionProfile'>
        <div className='nameBlocksDescriptionProfile'>
          <div className='imgOfName'>
            <p>{displayName[0]?.toUpperCase() ?? '?'}</p>
          </div>
          <div className='descritpionOfProfile'>
            <p>{displayName}</p>
            <p>{profile.email}</p>
            {isAdmin && <p className='adminProfileBadge'>{t('Администратор', 'Administrator')}</p>}
          </div>
        </div>
        <Link to='/edit-profile' className='buttonOfEdProfile'>
          <ThemedIcon src={Pencil} alt='' />
          <p>{t('Редактировать профиль', 'Edit profile')}</p>
        </Link>
      </div>
      <section
        className='profileReminders'
        aria-labelledby='profileRemindersTitle'
      >
        <div className='profileSectionHeader'>
          <h2 id='profileRemindersTitle'>{t('Напоминания', 'Reminders')}</h2>
          <p className='profileSectionLead'>
            {t('Push в браузере или бот в Telegram / MAX — выберите канал, чтобы не пропустить полив. Подключение займёт меньше минуты.', 'Push in your browser or a bot in Telegram / MAX — choose a channel so you do not miss a watering. Setup takes less than a minute.')}
          </p>
        </div>
        <div
          className='settingsNotification'
          role='group'
          aria-label={t('Push и уведомления в приложении', 'Push and in-app notifications')}
        >
          <h3 className='headerOfsettingsNotification'>{t('Push в приложении', 'Push in the app')}</h3>
          <div className='pushSettings'>
            <div>
              <p>{t('Push-уведомления', 'Push notifications')}</p>
              <p role={pushError ? 'alert' : 'status'}>
                {pushLoading
                  ? t('Проверяем подписку...', 'Checking subscription...')
                  : pushError ||
                    (!isPushSupported()
                      ? t('Push-уведомления не поддерживаются этим браузером', 'Push notifications are not supported by this browser')
                      : Notification.permission === 'denied'
                      ? isIOS()
                        ? t('Уведомления отключены. Откройте «Настройки» → «Уведомления» → «Лейка», разрешите их и вернитесь в приложение.', 'Notifications are disabled. Open Settings → Notifications → Watered, allow them and return to the app.')
                        : t('Уведомления отключены. Нажмите на значок замка/«Настройки сайта» в адресной строке, разрешите уведомления и обновите страницу.', 'Notifications are disabled. Click the lock/site settings icon in the address bar, allow notifications and refresh the page.')
                      : isIOS() && !isStandalone()
                      ? t('На iPhone добавьте приложение на экран «Домой»', 'On iPhone, add the app to your Home Screen')
                      : t('Напомним, когда пора полить', 'We will remind you when it is time to water'))}
              </p>
            </div>
            <label className='appleSwitchSettings'>
              <input
                type='checkbox'
                checked={pushEnabled}
                disabled={pushLoading || pushChanging || !isPushSupported() || Notification.permission === 'denied'}
                onChange={handlePushChange}
                aria-label={t('Push-уведомления', 'Push notifications')}
                aria-busy={pushLoading || pushChanging}
              />
              <span className='sliderSettings'></span>
            </label>
          </div>
          <div className='pushSettings'>
            <div>
              <p>{t('Утренняя сводка', 'Morning summary')}</p>
              <p role={summaryError ? 'alert' : 'status'}>
                {summaryLoading
                  ? t('Проверяем настройку...', 'Checking setting...')
                  : summaryError ||
                    (morningSummaryEnabled && !pushEnabled
                      ? t('Включите push на этом устройстве для получения сводки', 'Turn on push on this device to receive the summary')
                      : morningSummaryEnabled
                      ? t('Каждый день в 9:00 по вашему часовому поясу: растения к поливу. Сводка — это режим «одна сводка на весь сад»; без неё приходят отдельные напоминания по растениям.', 'Every day at 9:00 in your time zone: plants to water. The summary is the "one summary for the whole garden" mode; without it you get separate reminders for each plant.')
                      : t('Сводка выключена: приходят отдельные напоминания по растениям (около 9:00, 14:00 и 19:00), ежедневная сводка не отправляется.', 'The summary is off: separate reminders for each plant arrive (around 9:00, 14:00 and 19:00), and no daily summary is sent.'))}
              </p>
            </div>
            <label className='appleSwitchSettings'>
              <input
                type='checkbox'
                checked={morningSummaryEnabled}
                disabled={
                  summaryLoading ||
                  summaryChanging ||
                  (!morningSummaryEnabled && !pushEnabled)
                }
                onChange={handleMorningSummaryChange}
                aria-label={t('Утренняя сводка', 'Morning summary')}
                aria-busy={summaryLoading || summaryChanging}
              />
              <span className='sliderSettings'></span>
            </label>
          </div>
          <div className='pushSettings'>
            <div>
              <p>{t('Советы по уходу', 'Care tips')}</p>
              <p role={careAdviceError ? 'alert' : 'status'}>
                {careAdviceLoading
                  ? t('Проверяем настройку...', 'Checking setting...')
                  : careAdviceError ||
                    (careAdviceEnabled
                      ? t('Когда пора подкормить, увлажнить или осмотреть растение — с учётом сезона и лимитов', 'When it is time to feed, moisten or inspect a plant — taking the season and limits into account')
                      : t('Советы по уходу отключены', 'Care tips are off'))}
              </p>
            </div>
            <label className='appleSwitchSettings'>
              <input
                type='checkbox'
                checked={careAdviceEnabled}
                disabled={careAdviceLoading || careAdviceChanging}
                onChange={handleCareAdviceChange}
                aria-label={t('Советы по уходу', 'Care tips')}
                aria-busy={careAdviceLoading || careAdviceChanging}
              />
              <span className='sliderSettings'></span>
            </label>
          </div>
        </div>
        <MessengerBots headingLevel='h3' />
      </section>
      <section
        className='profileAchievements'
        aria-labelledby='profileAchievementsTitle'
      >
        <div className='profileSectionHeader'>
          <h2 id='profileAchievementsTitle'>{t('Достижения', 'Achievements')}</h2>
          <p className='profileSectionLead'>
            {t('Коллекция маленьких побед: месяц с «Лейкой», растения и поливы.', 'A collection of small wins: a month with Watered, plants and waterings.')}
          </p>
        </div>
        {!achievementsReady
          ? (
            (plantsLoadError || historyLoadError)
              ? (
                <div className='profileAchievementsStatus' role='alert'>
                  <p>{plantsLoadError || historyLoadError}</p>
                  <button
                    type='button'
                    className='accountDataExport'
                    onClick={retryProfileStats}
                  >
                    {t('Повторить', 'Retry')}
                  </button>
                </div>
                )
              : (
                <p className='profileAchievementsStatus' role='status'>
                  {t('Считаем достижения…', 'Counting achievements…')}
                </p>
                )
            )
          : (
            <>
              <ul className='profileAchievementsList'>
                {achievements.map(achievement => (
                  <li
                    key={achievement.id}
                    className={`profileAchievement${achievement.unlocked ? ' is-unlocked' : ''}`}
                  >
                    <span className='profileAchievementIcon' aria-hidden='true'>
                      <ThemedIcon src={ACHIEVEMENT_ICONS[achievement.icon]} alt='' />
                    </span>
                    <div className='profileAchievementText'>
                      <p className='profileAchievementTitle'>{achievement.title}</p>
                      <p className='profileAchievementProgress'>
                        {achievement.progressText}
                      </p>
                      <span
                        className='profileAchievementBar'
                        role='progressbar'
                        aria-label={`${achievement.title}: ${achievement.progressText}`}
                        aria-valuemin={0}
                        aria-valuemax={achievement.target}
                        aria-valuenow={achievement.value}
                        aria-valuetext={achievement.progressText}
                      >
                        <span
                          className='profileAchievementBarFill'
                          style={{ width: `${achievement.progressPercent}%` }}
                        />
                      </span>
                    </div>
                    {achievement.unlocked && (
                      <span className='profileAchievementBadge'>{t('Получено', 'Earned')}</span>
                    )}
                  </li>
                ))}
              </ul>
              <p className='profileAchievementsSummary'>
                {achievementsSummaryText(achievements)}
              </p>
              {bestStreak !== null && (
                <p className='profileAchievementsStreak'>
                  {t(`Личный рекорд серии: ${streakCountLabel(bestStreak)}`, `Longest streak: ${streakCountLabel(bestStreak)}`)}
                </p>
              )}
            </>
            )}
      </section>
      <GardenShareCard />
      <section
        className='passkeySettings'
        aria-labelledby='passkeySettingsTitle'
      >
        <h2 id='passkeySettingsTitle'>{t('Вход с ключом доступа', 'Sign in with a passkey')}</h2>
        {passkeyError && (
          <p className='passkeyMessage passkeyError' role='alert'>
            {passkeyError}
          </p>
        )}
        {passkeyMessage && (
          <p className='passkeyMessage' role='status'>
            {passkeyMessage}
          </p>
        )}
        {passkeyCount === null ? (
          !passkeyError && (
            <p className='passkeyStatus'>
              {t('Проверяем сохранённые ключи доступа...', 'Checking saved passkeys...')}
            </p>
          )
        ) : passkeyCount > 0 ? (
          <p className='passkeyStatus'>
            {t('Ключ доступа уже добавлен. При следующем входе можно подтвердить личность Face ID, отпечатком пальца или способом, который предлагает устройство.', 'A passkey has already been added. Next time you sign in, you can verify your identity with Face ID, fingerprint or whatever method your device offers.')}
          </p>
        ) : !passkeySupported ? (
          <p className='passkeyStatus'>
            {t('Создание ключа доступа доступно на поддерживаемом устройстве и через защищённое HTTPS-соединение.', 'Creating a passkey is available on a supported device and over a secure HTTPS connection.')}
          </p>
        ) : (
          <>
            <p className='passkeyStatus'>
              {t('Ключ ещё не создан. Добавьте его на этом устройстве, чтобы использовать биометрию или другой доступный способ подтверждения при входе.', 'No passkey yet. Add one on this device to use biometrics or another available verification method when signing in.')}
            </p>
            <button
              type='button'
              className='passkeyCreateButton'
              disabled={isRegisteringPasskey}
              onClick={handleRegisterPasskey}
            >
              {isRegisteringPasskey
                ? t('Создание ключа...', 'Creating passkey...')
                : t('Создать ключ доступа', 'Create a passkey')}
            </button>
          </>
        )}
      </section>
      <div className='informationOfProfile'>
        <div className='plantQuantity'>
          <p>{plant}</p>
          <p>{t('Растений', 'Plants')}</p>
        </div>
        <div className='historyWaterPlant'>
          <p>{history}</p>
          <p>{t('Поливов в истории', 'Waterings in history')}</p>
        </div>
        <div className='interestPlant'>
          <p className='interestPlantValue'>
            {Number.isFinite(completion?.percent) ? `${completion.percent}%` : '—'}
          </p>
          <p>{t('Поливов вовремя', 'Waterings on time')}</p>
          {!Number.isFinite(completion?.percent) && (
            <p className='interestPlantHint'>
              {completionLoadError
                ? completionLoadError
                : completion
                  ? t('Появится после первого полива.', 'Appears after your first watering.')
                  : t('Считаем статистику…', 'Calculating statistics…')}
            </p>
          )}
          {completionLoadError && (
            <button
              type='button'
              className='accountDataExport'
              onClick={retryProfileStats}
            >
              {t('Повторить', 'Retry')}
            </button>
          )}
        </div>
      </div>
      <div className='gofOfHeaderOfAllPlants'>
        <p className='HeaderOfAllPlants'>{t('Мои растения', 'My plants')}</p>
        <Link to='/my-plants' className='buttonOfPlant'>
          {t('Все растения', 'All plants')}
          {Number.isInteger(plant) ? ` (${plant})` : ''}
        </Link>
      </div>
      {isAdmin && (
        <Suspense
          fallback={
            <p className='adminPushLoading' role='status'>
              {t('Загружаем панель администратора…', 'Loading the admin panel…')}
            </p>
          }
        >
          <AdminPushPanel />
          <AdminMailPanel />
        </Suspense>
      )}
      <div className='visualTheme'>
        <p>{t('Тема оформления', 'Appearance theme')}</p>
        {themeError && (
          <p className='themePreferenceError' role='alert'>
            {themeError}
          </p>
        )}
        <div className='selectThemeColor'>
          <button
            type='button'
            className={themeMode === 'light' ? 'is-active' : ''}
            aria-pressed={themeMode === 'light'}
            disabled={themeChanging}
            onClick={() => handleThemeChange('light')}
          >
            {t('Светлая', 'Light')}
          </button>
          <button
            type='button'
            className={themeMode === 'dark' ? 'is-active' : ''}
            aria-pressed={themeMode === 'dark'}
            disabled={themeChanging}
            onClick={() => handleThemeChange('dark')}
          >
            {t('Тёмная', 'Dark')}
          </button>
          <button
            type='button'
            className={themeMode === 'system' ? 'is-active' : ''}
            aria-pressed={themeMode === 'system'}
            disabled={themeChanging}
            onClick={() => handleThemeChange('system')}
          >
            {t('Системная', 'System')}
          </button>
        </div>
        <p className='themeModeDescription'>
          {themeMode === 'system'
            ? t(
                `Сейчас используется ${theme === 'dark' ? 'тёмная' : 'светлая'} тема устройства`,
                `Currently using the device's ${theme === 'dark' ? 'dark' : 'light'} theme`
              )
            : t(
                `Тема задана вручную: ${theme === 'dark' ? 'тёмная' : 'светлая'}`,
                `Theme set manually: ${theme === 'dark' ? 'dark' : 'light'}`
              )}
        </p>
      </div>
      <section className='accountData' aria-labelledby='cookieSettingsTitle'>
        <h2 id='cookieSettingsTitle'>{t('Cookie и аналитика', 'Cookies and analytics')}</h2>
        <p className='accountDataText'>
          {t('Обязательные файлы cookie нужны для работы приложения, аналитика включается только с вашего согласия. Здесь можно включить аналитику или отозвать согласие в любой момент — выбор применяется сразу.', 'Essential cookies are required for the app to work; analytics is enabled only with your consent. Here you can enable analytics or withdraw consent at any time — your choice applies immediately.')}
        </p>
        <div className='accountDataActions'>
          <button
            type='button'
            className='accountDataExport'
            aria-haspopup='dialog'
            onClick={openCookieConsentSettings}
          >
            {t('Настройки cookie', 'Cookie settings')}
          </button>
        </div>
      </section>
      <section className='accountData' aria-labelledby='accountDataTitle'>
        <h2 id='accountDataTitle'>{t('Данные и аккаунт', 'Data and account')}</h2>
        <p className='accountDataText'>
          {t('Скачайте копию своих данных в формате JSON или удалите аккаунт вместе со всеми растениями и историей полива.', 'Download a copy of your data in JSON format or delete your account along with all plants and watering history.')}
        </p>
        <div className='accountDataActions'>
          <button
            type='button'
            className='accountDataExport'
            onClick={exportData}
            disabled={exportBusy}
            aria-busy={exportBusy}
          >
            {exportBusy ? t('Готовим файл…', 'Preparing file…') : t('Экспорт данных', 'Export data')}
          </button>
          <button
            type='button'
            className='accountDataDelete'
            ref={deleteTriggerRef}
            onClick={openDeleteDialog}
            disabled={deleteBusy}
          >
            {t('Удалить аккаунт', 'Delete account')}
          </button>
        </div>
        {exportStatus && (
          <p className='accountDataStatus' role='status'>
            {exportStatus}
          </p>
        )}
        {exportError && (
          <p className='accountDataError' role='alert'>
            {exportError}
          </p>
        )}
      </section>
      <div className='exitButton'>
        {logoutError && (
          <p className='themePreferenceError' role='alert'>
            {logoutError}
          </p>
        )}
        <button onClick={() => exitOfProduct()}>{t('Выйти', 'Sign out')}</button>
      </div>
      {deleteDialogOpen && (
        <div
          className='accountDialogOverlay'
          onMouseDown={event => {
            if (event.target === event.currentTarget) closeDeleteDialog()
          }}
        >
          <section
            className='accountDialog'
            role='alertdialog'
            aria-modal='true'
            aria-labelledby='deleteAccountTitle'
            aria-describedby='deleteAccountDescription'
            ref={deleteDialogRef}
          >
            <h2 id='deleteAccountTitle'>{t('Удалить аккаунт безвозвратно?', 'Delete your account permanently?')}</h2>
            <p id='deleteAccountDescription'>
              {t('Будут удалены профиль, растения, история полива и настройки. Отменить это действие нельзя. Копию данных можно сохранить заранее кнопкой «Экспорт данных».', 'Your profile, plants, watering history and settings will be deleted. This action cannot be undone. You can save a copy of your data beforehand with the "Export data" button.')}
            </p>
            <label className='accountDialogLabel' htmlFor='deleteAccountConfirm'>
              {t('Введите слово УДАЛИТЬ, чтобы подтвердить', 'Type DELETE to confirm')}
            </label>
            <input
              id='deleteAccountConfirm'
              ref={deleteInputRef}
              className='accountDialogInput'
              type='text'
              autoComplete='off'
              spellCheck={false}
              value={deleteConfirmText}
              onChange={event => {
                setDeleteConfirmText(event.target.value)
                if (deleteError) setDeleteError('')
              }}
              aria-invalid={deleteError ? 'true' : undefined}
              aria-describedby={deleteError ? 'deleteAccountError' : undefined}
            />
            {deleteError && (
              <p className='accountDialogError' id='deleteAccountError' role='alert'>
                {deleteError}
              </p>
            )}
            <div className='accountDialogActions'>
              <button type='button' onClick={closeDeleteDialog} disabled={deleteBusy}>
                {t('Отмена', 'Cancel')}
              </button>
              <button
                type='button'
                className='accountDialogConfirm'
                onClick={confirmDeleteAccount}
                disabled={deleteBusy}
              >
                {deleteBusy ? t('Удаляем…', 'Deleting…') : t('Удалить аккаунт', 'Delete account')}
              </button>
            </div>
          </section>
        </div>
      )}
      <footer className='profileAppVersion'>
        <RuStoreBadge lang={getUiLang()} />
        <p>{t('Версия приложения', 'App version')} {import.meta.env.VITE_APP_VERSION}</p>
        <p className='profileFeedback'>
          {t('Нашли баг или хотите предложить что-то своё? Напишите на', 'Found a bug or have an idea? Write to')}{' '}
          <a href={getFeedbackMailto()}>{FEEDBACK_EMAIL}</a>
          <small>{t('С уважением, разработчик Иван', 'Best regards, developer Ivan')}</small>
        </p>
      </footer>
    </div>
  )
}

export default Profile
