import { trackEvent, observeProductView } from '../../utils/productEvents.js'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import './PlantFollowCta.css'

const CARE_FREQUENCY_PATH = '/en/care/kak-chasto-polivat'

function EnPlantFollowCta({ plant }) {
    useEffect(() => observeProductView('guide_view', { species: plant.slug, lang: 'en' }), [plant.slug])
    const interval = plant.intervalLabel || 'on a schedule that suits it'

    return (
        <section className='plantFollow' aria-labelledby='plantFollowTitle'>
            <div className='plantFollowBody'>
                <h2 className='plantFollowTitle' id='plantFollowTitle'>Follow this plant</h2>
                <p className='plantFollowLead'>
                    Add {plant.name} to Watered: the app will suggest watering {interval}{' '}
                    and remind you when it is time to water. You can adjust the interval
                    to suit your conditions.
                </p>
                <ul className='plantFollowList'>
                    <li>Watering reminders at a time that works for you</li>
                    <li>Care history and notes for your plant</li>
                    <li>Seasonal adjustment: less often in winter, more often in summer</li>
                </ul>
            </div>
            <div className='plantFollowActions'>
                <Link className='plantFollowPrimary' to={'/register?species=' + plant.slug}
                    onClick={() => trackEvent('plant_selected', { species: plant.slug, source: 'guide', lang: 'en' })}>
                    Follow this plant
                </Link>
                <p className='plantFollowNote'>
                    The account is free: your plants, schedule and reminders are saved in your garden.
                </p>
                <Link className='plantFollowSecondary' to={CARE_FREQUENCY_PATH}>
                    Read up on how often to water
                </Link>
            </div>
        </section>
    )
}

export default EnPlantFollowCta
