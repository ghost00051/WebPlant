import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import WateringCalculator from './WateringCalculator.jsx'
import EnWateringCalculator from './EnWateringCalculator.jsx'
import { observeProductView, trackEvent } from '../../utils/productEvents.js'

export default function ArticleActions({ slug, english = false }) {
    const [opened, setOpened] = useState(false)
    const Calculator = english ? EnWateringCalculator : WateringCalculator
    const species = {
        'kak-chasto-polivat-hlorofitum': 'chlorophytum',
        'poliv-draceny-zimoy': 'dracaena'
    }[slug]
    useEffect(() => observeProductView('guide_view', { lang: english ? 'en' : 'ru' }), [slug, english])
    const journal = slug === 'kak-vesti-dnevnik-uhoda'
    const label = english ? 'Calculate a watering schedule' : 'Рассчитать график полива'
    const start = journal
        ? (english ? 'Start a care journal' : 'Завести дневник ухода')
        : (english ? 'Add a plant for free' : 'Добавить растение бесплатно')
    return (
        <div className='articleActions'>
            {slug === 'kak-chasto-polivat' ? (
                <a href='#watering-calculator'>{label}</a>
            ) : (
                <details onToggle={event => {
                    if (event.currentTarget.open) setOpened(true)
                }}>
                    <summary>{label}</summary>
                    {opened && <Calculator initialSlug={species} />}
                </details>
            )}
            <Link to={species ? '/register?species=' + species : '/register'}
                onClick={() => {
                    if (species) trackEvent('plant_selected', { species, source: 'article', lang: english ? 'en' : 'ru' })
                }}>{start}</Link>
        </div>
    )
}
