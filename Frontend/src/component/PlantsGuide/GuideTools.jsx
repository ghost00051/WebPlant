import { useState } from 'react'
import { trackEvent } from '../../utils/productEvents.js'
import WateringCalculator from '../CareGuide/WateringCalculator.jsx'
import EnWateringCalculator from '../CareGuide/EnWateringCalculator.jsx'

export default function GuideTools({ slug, english = false }) {
    const [status, setStatus] = useState('')
    const Calculator = english ? EnWateringCalculator : WateringCalculator
    async function share() {
        const url = new URL(window.location.pathname, window.location.origin)
        url.search = new URLSearchParams({
            utm_source: 'plant_guide', utm_medium: 'referral', utm_campaign: slug
        })
        try {
            if (navigator.share) {
                await navigator.share({ title: document.title, url: url.href })
            } else {
                await navigator.clipboard.writeText(url.href)
                setStatus(english ? 'Link copied' : 'Ссылка скопирована')
            }
            trackEvent('share_clicked', { scope: 'guide', species: slug })
        } catch (error) {
            if (error.name !== 'AbortError') setStatus(url.href)
        }
    }

    return (
        <div className='guideTools'>
            <details>
                <summary>{english ? 'Calculate watering schedule' : 'Рассчитать график полива'}</summary>
                <Calculator key={slug} initialSlug={slug} />
            </details>
            <button type='button' onClick={share}>{english ? 'Share this guide' : 'Поделиться памяткой'}</button>
            <span role='status'>{status}</span>
        </div>
    )
}
