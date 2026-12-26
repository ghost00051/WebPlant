import { useCallback, useEffect, useState } from 'react'
import {
  buildShareUrl,
  copyToClipboard,
  createGardenShare,
  fetchShareStatus,
  gardenShareTitle,
  revokeGardenShare,
  shareGardenLink
} from '../../utils/gardenShare.js'
import { trackEvent } from '../../utils/productEvents.js'
import './gardenShare.css'
import { t } from '../../i18n/ui.js'

function shareIntro () {
  return t(
    'Создайте публичную ссылку на сад: друзья увидят список растений и частоту ' +
      'полива, но не смогут ничего изменить. А здесь будет видно, сколько человек ' +
      'открыли ссылку и сколько пришли по ней в «Лейку».',
    'Create a public link to your garden: friends will see the list of plants and ' +
      'watering frequency but will not be able to change anything. Here you will ' +
      'also see how many people opened the link and how many joined Watered through it.'
  )
}

function sharedGardenUrl (share) {
  if (!share) return ''
  try {
    return buildShareUrl(share.token, window.location.origin) || ''
  } catch {
    return buildShareUrl(share.token) || ''
  }
}

function describeShareResult (result) {
  if (result === 'shared') {
    return { message: t('Ссылка отправлена', 'Link sent'), channel: 'web_share' }
  }
  if (result === 'copied') {
    return { message: t('Ссылка скопирована', 'Link copied'), channel: 'clipboard' }
  }
  return null
}

function GardenShareCard () {
  const [share, setShare] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmRevoke, setConfirmRevoke] = useState(false)
  const [reloadId, setReloadId] = useState(0)

  useEffect(() => {
    let active = true

    fetchShareStatus()
      .then(nextShare => {
        if (active) setShare(nextShare)
      })
      .catch(() => {
        if (active) {
          setLoadError(
            t('Не удалось проверить ссылку. Обновите страницу или попробуйте позже.', 'Could not check the link. Refresh the page or try again later.')
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [reloadId])

  const handleReload = useCallback(() => {
    setLoadError('')
    setLoading(true)
    setReloadId(value => value + 1)
  }, [])

  const handleCreate = useCallback(async () => {
    if (busy) return

    setBusy('create')
    setError('')
    setMessage('')

    try {
      const nextShare = await createGardenShare()
      setShare(nextShare)

      const url = sharedGardenUrl(nextShare)
      const result = await shareGardenLink({
        url,
        title: gardenShareTitle(),
        text: t('Моя коллекция растений в «Лейке»', 'My plant collection in Watered')
      })
      const described = describeShareResult(result)

      if (described) {
        setMessage(described.message)
        trackEvent('share_clicked', { channel: described.channel })
      } else {
        setMessage(t('Ссылка готова — скопируйте её и отправьте друзьям', 'The link is ready — copy it and send it to your friends'))
      }
    } catch (createError) {
      setError(
        createError?.message ||
          t('Не удалось создать ссылку на сад. Попробуйте ещё раз.', 'Could not create the garden link. Try again.')
      )
    } finally {
      setBusy('')
    }
  }, [busy])

  const handleShareLink = useCallback(async () => {
    if (!share || busy) return

    setBusy('share')
    setError('')
    setMessage('')

    const result = await shareGardenLink({
      url: sharedGardenUrl(share),
      title: gardenShareTitle(),
      text: t('Моя коллекция растений в «Лейке»', 'My plant collection in Watered')
    })
    const described = describeShareResult(result)

    if (described) {
      setMessage(described.message)
      trackEvent('share_clicked', { channel: described.channel })
    }

    setBusy('')
  }, [busy, share])

  const handleCopy = useCallback(async () => {
    if (!share || busy) return

    setBusy('copy')
    setError('')
    setMessage('')

    const copied = await copyToClipboard(sharedGardenUrl(share))
    if (copied) {
      setMessage(t('Ссылка скопирована', 'Link copied'))
      trackEvent('share_clicked', { channel: 'clipboard' })
    } else {
      setError(t('Не удалось скопировать ссылку. Выделите её и скопируйте вручную.', 'Could not copy the link. Select it and copy it manually.'))
    }

    setBusy('')
  }, [busy, share])

  const handleRevoke = useCallback(async () => {
    if (busy) return

    setBusy('revoke')
    setError('')
    setMessage('')

    try {
      await revokeGardenShare()
      setShare(null)
      setConfirmRevoke(false)
      setMessage(t('Ссылка отозвана — по ней больше нельзя открыть сад', 'The link has been revoked — it can no longer open the garden'))
    } catch (revokeError) {
      setError(
        revokeError?.message ||
          t('Не удалось отозвать ссылку. Попробуйте ещё раз.', 'Could not revoke the link. Try again.')
      )
    } finally {
      setBusy('')
    }
  }, [busy])

  const link = sharedGardenUrl(share)

  return (
    <section className='accountData gardenShareCard' aria-labelledby='gardenShareTitle'>
      <h2 id='gardenShareTitle'>{t('Поделиться садом', 'Share your garden')}</h2>

      {loading
        ? (
          <p className='accountDataText' role='status'>
            {t('Проверяем ссылку…', 'Checking the link…')}
          </p>
          )
        : loadError
          ? (
            <>
              <p className='accountDataError' role='alert'>
                {loadError}
              </p>
              <div className='accountDataActions'>
                <button
                  type='button'
                  className='accountDataExport'
                  onClick={handleReload}
                >
                  {t('Проверить снова', 'Check again')}
                </button>
              </div>
            </>
            )
          : share
            ? (
              <>
                <p className='accountDataText'>
                  {t('Ссылка активна. Каждый, у кого она есть, может посмотреть растения и частоту полива — без права что-то изменить.', 'The link is active. Anyone who has it can view the plants and watering frequency — without permission to change anything.')}
                </p>
                <dl className='gardenShareStatsGrid'>
                  <div className='gardenShareStat'>
                    <dt>{t('Просмотры', 'Views')}</dt>
                    <dd>{share.viewCount}</dd>
                  </div>
                  <div className='gardenShareStat'>
                    <dt>{t('Пришли по ссылке', 'Joined via link')}</dt>
                    <dd>{share.signupCount}</dd>
                  </div>
                </dl>
                <div className='gardenShareLinkRow'>
                  <input
                    className='gardenShareLinkInput'
                    type='text'
                    readOnly
                    value={link}
                    aria-label={t('Публичная ссылка на сад', 'Public link to the garden')}
                    onFocus={event => event.target.select()}
                  />
                  <button
                    type='button'
                    className='accountDataExport'
                    onClick={handleCopy}
                    disabled={Boolean(busy)}
                  >
                    {busy === 'copy' ? t('Копируем…', 'Copying…') : t('Скопировать', 'Copy')}
                  </button>
                </div>
                <div className='accountDataActions' aria-busy={Boolean(busy)}>
                  <button
                    type='button'
                    className='accountDataExport'
                    onClick={handleShareLink}
                    disabled={Boolean(busy)}
                  >
                    {busy === 'share' ? t('Готовим ссылку…', 'Preparing link…') : t('Поделиться ссылкой', 'Share link')}
                  </button>
                  <button
                    type='button'
                    className='accountDataDelete'
                    onClick={() => setConfirmRevoke(true)}
                    disabled={Boolean(busy) || confirmRevoke}
                  >
                    {t('Отозвать ссылку', 'Revoke link')}
                  </button>
                </div>

                {confirmRevoke && (
                  <div
                    className='gardenShareConfirm'
                    role='group'
                    aria-labelledby='gardenShareConfirmText'
                  >
                    <p id='gardenShareConfirmText'>
                      {t('Отозвать ссылку? Открытые по ней страницы перестанут работать, новую ссылку можно создать в любой момент.', 'Revoke the link? Pages opened through it will stop working; you can create a new link at any time.')}
                    </p>
                    <div className='accountDataActions'>
                      <button
                        type='button'
                        className='accountDataDelete'
                        onClick={handleRevoke}
                        disabled={busy === 'revoke'}
                      >
                        {busy === 'revoke' ? t('Отзываем…', 'Revoking…') : t('Да, отозвать', 'Yes, revoke')}
                      </button>
                      <button
                        type='button'
                        className='accountDataExport'
                        onClick={() => setConfirmRevoke(false)}
                        disabled={busy === 'revoke'}
                      >
                        {t('Отмена', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </>
              )
            : (
              <>
                <p className='accountDataText'>{shareIntro()}</p>
                <div className='accountDataActions'>
                  <button
                    type='button'
                    className='accountDataExport'
                    onClick={handleCreate}
                    disabled={Boolean(busy)}
                  >
                    {busy === 'create' ? t('Создаём ссылку…', 'Creating link…') : t('Создать ссылку', 'Create link')}
                  </button>
                </div>
              </>
              )}

      {message && (
        <p className='accountDataStatus' role='status'>
          {message}
        </p>
      )}
      {error && (
        <p className='accountDataError' role='alert'>
          {error}
        </p>
      )}
    </section>
  )
}

export default GardenShareCard
