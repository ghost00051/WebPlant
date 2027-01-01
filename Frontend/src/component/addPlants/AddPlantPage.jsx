import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import AddPlants from './addPlants.jsx'
import MultiAddPlants from './MultiAddPlants.jsx'
import BackBtn from '../../assets/BackBtn.svg'
import plus from '../../assets/plus.svg'
import ThemedIcon from '../ThemedIcon/ThemedIcon'
import { API_URL } from '../../utils/api.js'
import { readWantedPlants } from '../../utils/gardenHandoff.js'
import { t } from '../../i18n/ui.js'
import './AddPlantPage.css'
import './adaptiv.css'
import './dark-theme.css'


function AddPlantPage() {
    const navigate = useNavigate()
    const [searchParams] = useSearchParams()
    const [isAuthorized, setIsAuthorized] = useState(false)
    const [hasAuthError, setHasAuthError] = useState(false)
    const [wantedPlants, setWantedPlants] = useState(() => readWantedPlants())
    const [isMultiAddOpen, setIsMultiAddOpen] = useState(
        () =>
            searchParams.get('multi') === '1' ||
            (searchParams.get('handoff') === '1' && wantedPlants.length > 0)
    )

    const openMultiAdd = () => {
        setWantedPlants(readWantedPlants())
        setIsMultiAddOpen(true)
    }

    const closeMultiAdd = () => {
        setIsMultiAddOpen(false)
        setWantedPlants(readWantedPlants())
    }

    useEffect(() => {
        let isMounted = true

        fetch(`${API_URL}/users/me`, { credentials: 'include' })
            .then(response => {
                if (!isMounted) return
                if (response.status === 401 || response.status === 404) {
                    navigate('/login', { replace: true })
                    return
                }
                if (!response.ok) {
                    throw new Error(t(
                        `Ошибка проверки авторизации: HTTP ${response.status}`,
                        `Authorization check failed: HTTP ${response.status}`
                    ))
                }
                if (isMounted) setIsAuthorized(true)
            })
            .catch(error => {
                console.error('Ошибка проверки авторизации страницы добавления растения:', error)
                if (isMounted) setHasAuthError(true)
            })

        return () => { isMounted = false }
    }, [navigate])

    if (hasAuthError) {
        return (
            <main className='addPlantPage'>
                <p className='addPlantPageStatus' role='alert'>
                    {t('Не удалось проверить вход. Обновите страницу и попробуйте ещё раз.', 'Could not verify sign-in. Refresh the page and try again.')}
                </p>
            </main>
        )
    }

    if (!isAuthorized) {
        return (
            <main className='addPlantPage'>
                <p className='addPlantPageStatus' role='status'>
                    {t('Проверка входа...', 'Checking sign-in...')}
                </p>
            </main>
        )
    }

    return (
        <main className='addPlantPage'>
            <header className='addPlantPageHeader'>
                <div className='addPlantPageHeaderTop'>
                    <button
                        type='button'
                        onClick={() => navigate('/home')}
                        aria-label={t('Вернуться на главную', 'Back to home')}
                    >
                        <ThemedIcon src={BackBtn} alt='' />
                    </button>
                    <h1 className='addPlantPageTitle'>{t('Добавить растение', 'Add a plant')}</h1>
                </div>
                <button
                    type='button'
                    className='addPlantPageMultiButton'
                    onClick={openMultiAdd}
                >
                    <img src={plus} alt='' aria-hidden='true' />
                    <span>{t('Добавить сразу несколько', 'Add several at once')}</span>
                </button>
            </header>
            {wantedPlants.length > 0 && (
                <p className='addPlantPageHandoffNote' role='status'>
                    {t('Из общего сада подготовлено:', 'Prepared from the shared garden:')}{' '}
                    {wantedPlants.map(plant => plant.name).join(', ')}.{' '}
                    {t('Отметим их в мультивыборе — останется подтвердить.', 'We will pre-select them in multi-add — you just confirm.')}
                </p>
            )}
            <AddPlants key={searchParams.toString()} />
            <MultiAddPlants
                open={isMultiAddOpen}
                onClose={closeMultiAdd}
                wantedPlants={wantedPlants}
            />
        </main>
    )
}

export default AddPlantPage
