import { useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import BackBtn from '../../assets/BackBtn.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import './editProfile.css'
import './dark-theme.css'
import { API_URL } from '../../utils/api.js'
import { t } from '../../i18n/ui.js'

function EditProfile() {
    const navigate = useNavigate()
    const [profile, setProfile] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(null)
    const [rendName, setRendName] = useState("")
    const [rendNamePtofile, setNamePtofile] = useState("")
    const [rendEmail, setRendEmail] = useState("")
    const [bio, setBio] = useState("")
    const [phone, setPhone] = useState("")
    const [submitting, setSubmitting] = useState(false)
    const [successMessage, setSuccessMessage] = useState('')
    const [errorField, setErrorField] = useState('')
    const emailInputRef = useRef(null)

    const parseJsonSafely = async (response) => {
        const text = await response.text()
        if (!text) return {}

        try {
            return JSON.parse(text)
        } catch (error) {
            console.error('Ошибка разбора JSON ответа:', error)
            return {}
        }
    }

    const normalizePhone = (value) => {
        const digits = value.replace(/\D/g, '')
        if (!digits) return ''

        let d = digits
        if (d.startsWith('8')) d = '7' + d.slice(1)
        if (!d.startsWith('7')) d = '7' + d
        d = d.slice(0, 11)

        return '+' + d
    }

    const focusEmailField = () => {
        window.setTimeout(() => {
            emailInputRef.current?.focus()
        }, 0)
    }

    const handleEditProfile = async (event) => {
        event.preventDefault()
        setError(null)
        setSuccessMessage('')
        setErrorField('')

        const email = rendEmail.trim().toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setError(t('Укажите корректный email', 'Enter a valid email'))
            setErrorField('email')
            focusEmailField()
            return
        }

        setSubmitting(true)

        try {
            const response = await fetch(
                `${API_URL}/users/me`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        name: rendName,
                        username: rendNamePtofile,
                        email,
                        bio,
                        phone: normalizePhone(phone)
                    })
                }
            )

            const responseData = await parseJsonSafely(response)

            if (response.ok) {
                setSuccessMessage(t('Профиль успешно сохранён', 'Profile saved successfully'))
                setTimeout(() => {
                    navigate('/home', {
                        replace: true,
                        state: { activeTab: 'profile' }
                    })
                }, 1200)
                return
            }

            console.error(responseData)
            setError(responseData?.message || t('Ошибка сохранения', 'Save error'))
        } catch (err) {
            console.error('Edit profile error:', err)
            setError(t('Ошибка при сохранении. Попробуйте ещё раз.', 'Error while saving. Please try again.'))
        } finally {
            setSubmitting(false)
        }
    }

    const formatPhone = (value) => {
        let digits = value.replace(/\D/g, '')
        if (digits.startsWith('8')) {
            digits = '7' + digits.slice(1)
        }

        if (digits && !digits.startsWith('7')) {
            digits = '7' + digits
        }

        digits = digits.slice(0, 11)

        if (!digits) return ''

        const d = digits.slice(1)
        let result = '+7'

        if (d.length > 0) result += ' (' + d.slice(0, 3)
        if (d.length >= 3) result += ') ' + d.slice(3, 6)
        if (d.length >= 6) result += ' - ' + d.slice(6, 8)
        if (d.length >= 8) result += ' - ' + d.slice(8, 10)

        return result
    }

    useEffect(() => {
        let isMounted = true

        const loadProfile = async () => {
            setLoading(true)
            setError(null)

            try {
                const response = await fetch(
                    `${API_URL}/users/me`,
                    { method: 'GET', credentials: 'include' }
                )
                if (!response.ok) throw new Error(`HTTP ${response.status}`)

                const data = await parseJsonSafely(response)
                if (!isMounted) return

                setProfile(data)
                setRendName(data.name ?? '')
                setNamePtofile(data.username ?? '')
                setRendEmail(data.email ?? '')
                setBio(data.bio ?? '')
                setPhone(data.phone ?? '')
            } catch (loadError) {
                console.error('Ошибка получения профиля:', loadError)
                if (isMounted) setError(t('Не удалось загрузить профиль', 'Could not load the profile'))
            } finally {
                if (isMounted) setLoading(false)
            }
        }

        loadProfile()

        return () => {
            isMounted = false
        }
    }, [])

    return (
        <main className='editProfilePage'>
            <div className='editProfileHeader'>
                <button
                    type='button'
                    className='editProfileBackBtn'
                    aria-label={t('Назад', 'Back')}
                    title={t('Назад', 'Back')}
                    onClick={() => navigate(-1)}
                >
                    <ThemedIcon src={BackBtn} alt='' />
                </button>
                <h1 className='editProfileTitle'>{t('Редактировать профиль', 'Edit profile')}</h1>
            </div>

            {loading && <p>{t('Загрузка...', 'Loading...')}</p>}
            {error && (
                <p id='editProfileError' className='editProfileError' role='alert'>
                    {error}
                </p>
            )}
            {successMessage && (
                <p className='editProfileSuccess' role='status' aria-live='polite'>
                    {successMessage}
                </p>
            )}

            {profile && (
                <div className='headerOfImgNames'>
                    <div className='imgOfName'>
                        <p>{profile.name?.[0] ?? '?'}</p>
                    </div>
                </div>
            )}
            <div>
                <form onSubmit={handleEditProfile} noValidate>
                    <div className='editProfile'>
                        <label>
                            <p>{t('Имя', 'Name')}</p>
                            <input
                                type="text"
                                value={rendName}
                                onChange={(e) => setRendName(e.target.value)}
                            />
                        </label>
                        <label>
                            <p>{t('Имя пользователя', 'Username')}</p>
                            <input
                                type="text"
                                value={rendNamePtofile}
                                onChange={(e) => setNamePtofile(e.target.value)}
                            />
                        </label>
                        <label>
                            <p>{t('О себе', 'About me')}</p>
                            <input
                                type="text"
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                            />
                        </label>
                        <label>
                            <p>Email</p>
                            <input
                                id='editProfileEmail'
                                ref={emailInputRef}
                                type="email"
                                value={rendEmail}
                                aria-invalid={
                                    errorField === 'email' ? 'true' : undefined
                                }
                                aria-describedby={
                                    errorField === 'email'
                                        ? 'editProfileError'
                                        : undefined
                                }
                                onChange={(e) => {
                                    setRendEmail(e.target.value)
                                    if (errorField === 'email') {
                                        setError(null)
                                        setErrorField('')
                                    }
                                }}
                            />
                        </label>
                        <label>
                            <p>{t('Телефон (необязательно)', 'Phone (optional)')}</p>
                            <input
                                type="tel"
                                value={phone}
                                onChange={(e) => setPhone(formatPhone(e.target.value))}
                                placeholder='+7 (___) ___ - __ -__'
                            />
                        </label>
                    </div>
                    <button className='saveOfEditProfile' disabled={submitting}>
                        {submitting ? t('Сохранение...', 'Saving...') : t('Сохранить', 'Save')}
                    </button>
                </form>
            </div>
        </main>
    )
}

export default EditProfile
