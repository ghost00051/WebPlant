import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ContentPage from '../ContentPage/ContentPage.jsx'
import NotFound from '../ContentPage/NotFound.jsx'
import {
  buildRegistrationPath,
  buildShareUrl,
  fetchPublicGarden,
  gardenShareTitle,
  isValidShareToken,
  rememberShareToken,
  shareGardenLink
} from '../../utils/gardenShare.js'
import {
  VIEWER_SESSION,
  fetchViewerSessionState,
  isViewerAuthenticated
} from '../../utils/gardenExtraApi.js'
import {
  buildGardenHandoffPath,
  normalizeWantedPlant,
  pickWantedPlants,
  rememberAddPlantDraft,
  rememberWantedPlants
} from '../../utils/gardenHandoff.js'
import { trackEvent } from '../../utils/productEvents.js'
import './sharedGarden.css'
import { t } from '../../i18n/ui.js'

function daysWord (count) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return 'день'
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'дня'
  return 'дней'
}

function wateringLabel (intervalDays) {
  const days = Number(intervalDays)
  if (!Number.isFinite(days) || days <= 0) return ''
  const rounded = Math.round(days)
  const russian = `раз в ${rounded} ${daysWord(rounded)}`
  const english = rounded === 1
    ? 'once a day'
    : `once every ${rounded} days`
  return t(russian, english)
}

function plantsWord (count) {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) return t('растение', 'plant')
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return t('растения', 'plants')
  return t('растений', 'plants')
}

function SharedGardenContent ({ token }) {
  const navigate = useNavigate()
  const [requestId, setRequestId] = useState(0)
  const [state, setState] = useState(() => (
    isValidShareToken(token)
      ? { status: 'loading', garden: null }
      : { status: 'notfound', garden: null }
  ))
  const [viewerSession, setViewerSession] = useState(VIEWER_SESSION.unknown)
  const [shareStatus, setShareStatus] = useState('')
  const [shareBusy, setShareBusy] = useState(false)

  useEffect(() => {
    if (!isValidShareToken(token)) return undefined

    rememberShareToken(token)

    const controller = new AbortController()
    let active = true

    fetchPublicGarden(token, { signal: controller.signal })
      .then(garden => {
        if (!active) return
        setState(garden
          ? { status: 'ready', garden }
          : { status: 'notfound', garden: null })
      })
      .catch(error => {
        if (!active || error?.name === 'AbortError') return
        setState({ status: 'error', garden: null })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [token, requestId])

  useEffect(() => {
    let active = true

    fetchViewerSessionState()
      .then(session => {
        if (active) setViewerSession(session)
      })
      .catch(() => {
        if (active) setViewerSession(VIEWER_SESSION.unknown)
      })

    return () => {
      active = false
    }
  }, [])

  const handleRetry = useCallback(() => {
    setState({ status: 'loading', garden: null })
    setRequestId(value => value + 1)
  }, [])

  const handleShare = useCallback(async () => {
    if (!state.garden || shareBusy) return

    setShareBusy(true)
    setShareStatus('')

    const url = buildShareUrl(state.garden.token, window.location.origin)
    const result = await shareGardenLink({
      url,
      title: gardenShareTitle(),
      text: t(`Сад «${state.garden.ownerName}» в «Лейке»`, `Garden "${state.garden.ownerName}" in Watered`)
    })

    if (result === 'shared') {
      setShareStatus(t('Ссылка отправлена', 'Link sent'))
      trackEvent('share_clicked', { channel: 'web_share' })
    } else if (result === 'copied') {
      setShareStatus(t('Ссылка скопирована — можно отправлять', 'Link copied — ready to send'))
      trackEvent('share_clicked', { channel: 'clipboard' })
    }

    setShareBusy(false)
  }, [shareBusy, state.garden])

  const handleWantedPlant = useCallback(plant => {
    if (!state.garden) return

    const wantedPlant = normalizeWantedPlant(plant)
    if (!wantedPlant) return

    rememberWantedPlants([wantedPlant])
    rememberAddPlantDraft(wantedPlant)

    if (isViewerAuthenticated(viewerSession)) {
      navigate('/add-plant?handoff=1')
      return
    }

    navigate(buildGardenHandoffPath(
      buildRegistrationPath(state.garden.token),
      [wantedPlant]
    ))
  }, [navigate, state.garden, viewerSession])

  const handleCreateGarden = useCallback(() => {
    if (state.status !== 'ready' || !state.garden) return

    const wantedPlants = pickWantedPlants(state.garden.plants)
    rememberWantedPlants(wantedPlants)
    if (wantedPlants.length) rememberAddPlantDraft(wantedPlants[0])

    if (isViewerAuthenticated(viewerSession)) {
      navigate(wantedPlants.length ? '/add-plant?handoff=1' : '/home')
      return
    }

    navigate(buildGardenHandoffPath(
      buildRegistrationPath(state.garden.token),
      wantedPlants
    ))
  }, [navigate, state, viewerSession])

  if (state.status === 'loading') {
    return (
      <ContentPage>
        <div className='contentHero'>
          <h1>{t('Сад в «Лейке»', 'Garden in Watered')}</h1>
        </div>
        <p className='sharedGardenStatus' role='status'>
          {t('Загружаем сад…', 'Loading garden…')}
        </p>
      </ContentPage>
    )
  }

  if (state.status === 'notfound') {
    return (
      <ContentPage>
        <NotFound
          backPath='/'
          backLabel={t('На главную', 'Home')}
          message={t('Такой публичной ссылки нет: возможно, владелец её отозвал или в адресе ошибка.', 'This public link does not exist: the owner may have revoked it, or there is a mistake in the address.')}
        />
      </ContentPage>
    )
  }

  if (state.status === 'error') {
    return (
      <ContentPage>
        <div className='contentHero'>
          <h1>{t('Сад в «Лейке»', 'Garden in Watered')}</h1>
          <p className='contentLead'>
            {t('Не удалось открыть сад. Проверьте соединение с интернетом и попробуйте ещё раз.', 'Could not open the garden. Check your internet connection and try again.')}
          </p>
        </div>
        <div className='contentCta'>
          <p>{t('Ссылка осталась прежней — просто повторите попытку.', 'The link is still the same — just try again.')}</p>
          <button
            type='button'
            className='sharedGardenButton'
            onClick={handleRetry}
          >
            {t('Обновить', 'Refresh')}
          </button>
        </div>
      </ContentPage>
    )
  }

  const garden = state.garden
  const ownerName = garden.ownerName || t('Садовник', 'Gardener')
  const plantCount = Number.isFinite(garden.plantCount)
    ? garden.plantCount
    : garden.plants.length
  const wantedPlants = pickWantedPlants(garden.plants)
  const registrationPath = buildGardenHandoffPath(
    buildRegistrationPath(garden.token),
    wantedPlants
  )
  const viewerAuthenticated = isViewerAuthenticated(viewerSession)

  return (
    <ContentPage>
      <div className='contentHero'>
        <h1>{t('Сад в «Лейке»', 'Garden in Watered')}</h1>
        <p className='contentLead'>
          {t(`Коллекция растений: ${ownerName}. ${plantCount} ${plantsWord(plantCount)} в календаре полива.`, `Plant collection: ${ownerName}. ${plantCount} ${plantsWord(plantCount)} in the watering calendar.`)}
        </p>
      </div>

      <section
        className='contentSection'
        aria-labelledby='sharedGardenPlantsTitle'
      >
        <h2 id='sharedGardenPlantsTitle'>{t('Растения', 'Plants')}</h2>

        {garden.plants.length === 0
          ? (
            <p className='sharedGardenEmpty'>
              {t('В этом саду пока нет растений. Загляните позже — коллекция пополняется.', 'There are no plants in this garden yet. Check back later — the collection is growing.')}
            </p>
            )
          : (
            <ul className='contentCardGrid'>
              {garden.plants.map(plant => {
                const watering = wateringLabel(plant.intervalDays)
                return (
                  <li className='contentCard' key={plant.id}>
                    <h3>{plant.name}</h3>
                    {plant.species && (
                      <p className='contentCardLatin'>{plant.species}</p>
                    )}
                    {watering && (
                      <ul className='contentCardFacts'>
                        <li>
                          <strong>{t('Полив:', 'Watering:')}</strong> {watering}
                        </li>
                      </ul>
                    )}
                    <button
                      type='button'
                      className='sharedGardenWantedButton'
                      onClick={() => handleWantedPlant(plant)}
                      aria-label={t(`Хочу такое же: ${plant.name}`, `I want one too: ${plant.name}`)}
                    >
                      {t('Хочу такое же', 'I want one too')}
                    </button>
                  </li>
                )
              })}
            </ul>
            )}
      </section>

      <p className='sharedGardenReadonly'>
        {t('Только просмотр — растения нельзя изменить.', 'View only — plants cannot be changed.')}
      </p>

      <div className='contentCta sharedGardenCta'>
        <p>
          {wantedPlants.length > 0
            ? t('Понравились растения? Перенесём до трёх из них в ваш сад — останется добавить название и интервал полива.', 'Like these plants? We will move up to three of them to your garden — you will just need to add a name and watering interval.')
            : t('Хотите такой же календарь полива? Добавьте свои растения в «Лейку» — приложение подскажет, когда пора поливать.', 'Want the same watering calendar? Add your plants to Watered — the app will tell you when it is time to water.')}
        </p>
        {wantedPlants.length > 0 && (
          <ul
            className='sharedGardenWantedList'
            aria-label={t('Растения, которые перенесём в ваш сад', 'Plants we will move to your garden')}
          >
            {wantedPlants.map(plant => (
              <li key={plant.name}>{plant.name}</li>
            ))}
          </ul>
        )}
        <div className='sharedGardenCtaActions'>
          <button
            type='button'
            className='sharedGardenButton sharedGardenButton--secondary'
            onClick={handleShare}
            disabled={shareBusy}
          >
            {shareBusy ? t('Готовим ссылку…', 'Preparing link…') : t('Поделиться этим садом', 'Share this garden')}
          </button>
          {viewerAuthenticated
            ? (
              <button
                type='button'
                className='sharedGardenButton'
                onClick={handleCreateGarden}
              >
                {wantedPlants.length > 0
                  ? t('Добавить эти растения к себе', 'Add these plants to my garden')
                  : t('Перейти в мой сад', 'Go to my garden')}
              </button>
              )
            : (
              <Link
                className='sharedGardenButton sharedGardenCtaPrimary'
                to={registrationPath}
                onClick={() => {
                  rememberWantedPlants(wantedPlants)
                  if (wantedPlants.length) rememberAddPlantDraft(wantedPlants[0])
                }}
              >
                {t('Создать свой сад', 'Create your own garden')}
              </Link>
              )}
        </div>
      </div>

      {shareStatus && (
        <p className='sharedGardenStatus' role='status'>
          {shareStatus}
        </p>
      )}
    </ContentPage>
  )
}

function SharedGardenPage () {
  const { token } = useParams()
  return <SharedGardenContent key={token} token={token} />
}

export default SharedGardenPage
