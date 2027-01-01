import {
  DELIVERY_MODE_DIGEST,
  DELIVERY_MODE_PER_PLANT,
  localOnlyNotice
} from '../../utils/notificationsExtraApi.js'
import { t } from '../../i18n/ui.js'

function NotificationSettingsBar({
  deliveryMode,
  onDeliveryModeChange,
  quietSummary,
  channelsSummary,
  saving,
  localOnly = false,
  status,
  onOpenChannels,
  onOpenQuiet
}) {
  const digestMode = deliveryMode === DELIVERY_MODE_DIGEST
  const perPlantMode = deliveryMode === DELIVERY_MODE_PER_PLANT

  return (
    <section className='notificationsSettings' aria-label={t('Настройки уведомлений', 'Notification settings')}>
      <div className='notificationsSettingsRow'>
        <div
          className={`notificationsMode${localOnly ? ' is-local-only' : ''}`}
          role='group'
          aria-label={t('Режим уведомлений', 'Notification mode')}
          aria-describedby={localOnly ? 'notificationsLocalOnlyNote' : undefined}
        >
          <button
            type='button'
            className={`notificationsModeButton${digestMode ? ' is-active' : ''}`}
            aria-pressed={digestMode}
            onClick={() => onDeliveryModeChange(DELIVERY_MODE_DIGEST)}
            disabled={Boolean(saving)}
          >
            {t('Сводка', 'Digest')}
          </button>
          <button
            type='button'
            className={`notificationsModeButton${perPlantMode ? ' is-active' : ''}`}
            aria-pressed={perPlantMode}
            onClick={() => onDeliveryModeChange(DELIVERY_MODE_PER_PLANT)}
            disabled={Boolean(saving)}
          >
            {t('По растениям', 'Per plant')}
          </button>
          {localOnly && (
            <span className='notificationsSettingsBadge'>{t('не применено', 'not applied')}</span>
          )}
        </div>

        <div className='notificationsSettingsButtons'>
          <button
            type='button'
            className='notificationsSettingsButton'
            onClick={onOpenChannels}
          >
            {t('Каналы', 'Channels')}
            {channelsSummary && (
              <span className='notificationsSettingsBadge'>{channelsSummary}</span>
            )}
          </button>
          <button
            type='button'
            className='notificationsSettingsButton'
            onClick={onOpenQuiet}
          >
            {t('Тихие часы', 'Quiet hours')}
            {quietSummary && (
              <span className='notificationsSettingsBadge'>{quietSummary}</span>
            )}
          </button>
        </div>
      </div>

      <p className='notificationsSettingsHint'>
        {digestMode
          ? t('Одна сводка в день вместо сообщений по каждому растению.', 'One digest a day instead of a message for each plant.')
          : t('Отдельное напоминание по каждому растению — как раньше.', 'A separate reminder for each plant — as before.')}
      </p>

      {localOnly && (
        <p
          id='notificationsLocalOnlyNote'
          className='notificationsSettingsStatus notificationsSettingsStatus--warning'
          role='status'
        >
          {localOnlyNotice()}
        </p>
      )}

      {status?.text && (
        <p
          className={`notificationsSettingsStatus notificationsSettingsStatus--${status.tone || 'info'}`}
          role={status.tone === 'error' ? 'alert' : 'status'}
        >
          {status.text}
        </p>
      )}
    </section>
  )
}

export default NotificationSettingsBar
