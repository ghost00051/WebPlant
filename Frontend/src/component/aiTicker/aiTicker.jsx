import { t } from '../../i18n/ui.js'
import './aiTicker.css'
import './dark-theme.css'

function getDefaultMessages() {
    return [
        t('ИИ может работать со сбоями — проверяйте важные советы', 'AI can make mistakes — double-check important advice'),
        t('Рекомендации помощника носят справочный характер', 'Assistant recommendations are for reference only')
    ]
}

function AiTicker({ messages }) {
    const items = messages?.length ? messages : getDefaultMessages()

    return (
        <div className='aiTicker' role='status' aria-live='polite'>
            <div className='aiTickerViewport'>
                <div className='aiTickerTrack'>
                    {[0, 1].map(groupIndex => (
                        <div
                            className='aiTickerGroup'
                            key={groupIndex}
                            aria-hidden={groupIndex === 1 ? 'true' : undefined}
                        >
                            {items.map((message, index) => (
                                <span className='aiTickerItem' key={`${groupIndex}-${index}`}>
                                    <span className='aiTickerIcon' aria-hidden='true'>
                                        ⚠
                                    </span>
                                    {message}
                                </span>
                            ))}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

export default AiTicker
