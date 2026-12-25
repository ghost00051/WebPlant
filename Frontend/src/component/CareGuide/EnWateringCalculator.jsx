import { useState } from 'react'
import { Link } from 'react-router-dom'
import './WateringCalculator.css'

const EN_PLANTS = [
    { slug: 'monstera', name: 'Monstera', intervalDays: '7–10', intervalLabel: 'every 7–10 days' },
    { slug: 'ficus-benjamina', name: 'Ficus benjamina', intervalDays: '5–7', intervalLabel: 'every 5–7 days' },
    { slug: 'sansevieria', name: 'Snake plant', intervalDays: '14–21', intervalLabel: 'every 2–3 weeks' },
    { slug: 'spathiphyllum', name: 'Peace lily', intervalDays: '4–7', intervalLabel: 'every 4–7 days' },
    { slug: 'zamioculcas', name: 'ZZ plant', intervalDays: '14–21', intervalLabel: 'every 2–3 weeks' },
    { slug: 'chlorophytum', name: 'Spider plant', intervalDays: '3–7', intervalLabel: 'every 3–7 days' },
    { slug: 'dracaena', name: 'Dracaena', intervalDays: '7–10', intervalLabel: 'every 7–10 days' },
    { slug: 'begonia', name: 'Begonia', intervalDays: '3–5', intervalLabel: 'every 3–5 days' },
    { slug: 'kalanchoe', name: 'Kalanchoe', intervalDays: '7–14', intervalLabel: 'every 7–14 days' },
    {
        slug: 'orchid-phalaenopsis',
        name: 'Moth orchid',
        intervalDays: '5–7',
        intervalLabel: 'every 5–7 days (by soaking)'
    }
]

const SEASONS = [
    { value: 'summer', label: 'Summer, hot', factor: 1 },
    { value: 'shoulder', label: 'Spring or fall', factor: 1.15 },
    { value: 'winter', label: 'Winter, radiators are on', factor: 1.35 }
]

const LIGHTS = [
    { value: 'bright', label: 'Bright indirect light', factor: 0.9 },
    { value: 'partial', label: 'Partial shade', factor: 1 },
    { value: 'shade', label: 'Shade, far from a window', factor: 1.2 }
]

const POTS = [
    { value: 'small', label: 'Small, up to 12 cm', factor: 0.9 },
    { value: 'medium', label: 'Medium, 13–18 cm', factor: 1 },
    { value: 'large', label: 'Large, over 18 cm', factor: 1.2 }
]

const AIR = [
    { value: 'dry', label: 'Dry: radiators, air conditioning', factor: 0.85 },
    { value: 'normal', label: 'Normal humidity', factor: 1 },
    { value: 'humid', label: 'Humid: humidifier, lots of plants', factor: 1.1 }
]

const MIN_INTERVAL_DAYS = 2
const MAX_INTERVAL_DAYS = 45

function parseInterval(plant) {
    const match = /(\d+)\s*[–-]\s*(\d+)/.exec(plant.intervalDays ?? '')
    if (!match) return { min: 7, max: 10 }
    const min = Number(match[1])
    const max = Number(match[2])
    return min <= max ? { min, max } : { min: max, max: min }
}

function factorOf(options, value) {
    return options.find(option => option.value === value)?.factor ?? 1
}

function clampDays(value) {
    return Math.min(MAX_INTERVAL_DAYS, Math.max(MIN_INTERVAL_DAYS, Math.round(value)))
}

function dayWord(count) {
    return Math.abs(Number(count)) === 1 ? 'day' : 'days'
}

function intervalDaysText(minDays, maxDays) {
    if (minDays === maxDays) return `${minDays} ${dayWord(minDays)}`
    return `${minDays}–${maxDays} ${dayWord(maxDays)}`
}

function EnWateringCalculator() {
    const [speciesSlug, setSpeciesSlug] = useState(EN_PLANTS[0].slug)
    const [season, setSeason] = useState('shoulder')
    const [light, setLight] = useState('bright')
    const [pot, setPot] = useState('medium')
    const [air, setAir] = useState('normal')

    const plant = EN_PLANTS.find(item => item.slug === speciesSlug) ?? EN_PLANTS[0]
    const base = parseInterval(plant)
    const factor = factorOf(SEASONS, season) * factorOf(LIGHTS, light) *
        factorOf(POTS, pot) * factorOf(AIR, air)

    const minDays = clampDays(base.min * factor)
    const maxDays = clampDays(Math.max(minDays, base.max * factor))
    const intervalText = intervalDaysText(minDays, maxDays)

    return (
        <section className='wateringCalculator' aria-labelledby='wateringCalculatorTitle'>
            <div className='wateringCalculatorIntro'>
                <h2 id='wateringCalculatorTitle'>Watering calculator: when to water</h2>
                <p>
                    Pick a plant and your indoor conditions — the calculator adjusts the base
                    interval for the season, light, pot size and how dry the air is.
                    This is only a guide: check the soil 3–4 cm below the surface before
                    you water.
                </p>
            </div>
            <form className='wateringCalculatorForm' onSubmit={event => event.preventDefault()}>
                <label className='wateringCalculatorField'>
                    <span>Plant</span>
                    <select value={speciesSlug} onChange={event => setSpeciesSlug(event.target.value)}>
                        {EN_PLANTS.map(item => (
                            <option key={item.slug} value={item.slug}>{item.name}</option>
                        ))}
                    </select>
                </label>
                <label className='wateringCalculatorField'>
                    <span>Season</span>
                    <select value={season} onChange={event => setSeason(event.target.value)}>
                        {SEASONS.map(item => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                    </select>
                </label>
                <label className='wateringCalculatorField'>
                    <span>Light</span>
                    <select value={light} onChange={event => setLight(event.target.value)}>
                        {LIGHTS.map(item => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                    </select>
                </label>
                <label className='wateringCalculatorField'>
                    <span>Pot</span>
                    <select value={pot} onChange={event => setPot(event.target.value)}>
                        {POTS.map(item => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                    </select>
                </label>
                <label className='wateringCalculatorField'>
                    <span>Air</span>
                    <select value={air} onChange={event => setAir(event.target.value)}>
                        {AIR.map(item => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                    </select>
                </label>
            </form>
            <div className='wateringCalculatorResult' aria-live='polite'>
                <p className='wateringCalculatorLabel'>Estimated interval</p>
                <p className='wateringCalculatorValue'>
                    {plant.name}: water about once every {intervalText}
                </p>
                <p className='wateringCalculatorHint'>
                    Base interval for this species: {plant.intervalLabel}. Your conditions
                    adjust it to ≈ {Math.round(factor * 100)}% of the base.
                </p>
                <p className='wateringCalculatorHint'>
                    If the soil 3–4 cm deep is still moist by the next watering, add a day.
                    If the soil is completely dry two days before the reminder, you can
                    shorten the interval.
                </p>
                <div className='wateringCalculatorActions'>
                    <Link className='wateringCalculatorPrimary' to='/register'>
                        Save the schedule in Watered
                    </Link>
                    <Link className='wateringCalculatorSecondary' to='/en/care/kak-ponyat-pora-polivat'>
                        How to tell when it is time to water
                    </Link>
                </div>
            </div>
        </section>
    )
}

export default EnWateringCalculator
