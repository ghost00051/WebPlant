import LogoMark from '../../../assets/LogoMark.svg'
import {
    DEMO_GARDEN_BASE_STREAK,
    DEMO_GARDEN_NEXT_PLANT,
    DEMO_GARDEN_PLANTS,
    countDemoWatered,
    getLastWateredPlant,
    pluralizeDays
} from './enDemoGardenData.js'

const WEEK_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI']
const TODAY_INDEX = 2

function EnDemoGarden({ wateredIds, onWater, onReset }) {
    const dueLeft = DEMO_GARDEN_PLANTS.filter(
        plant => plant.dueToday && !wateredIds?.[plant.id]
    ).length
    const wateredCount = countDemoWatered(wateredIds)
    const lastWatered = getLastWateredPlant(wateredIds)
    const streak = DEMO_GARDEN_BASE_STREAK + wateredCount

    let recap
    if (wateredCount === 0) {
        recap = 'Tap “Water” — Watered will recalculate the day and add it to your streak.'
    } else if (dueLeft > 0) {
        recap = `${lastWatered?.name ?? 'Plant'} watered. Streak: ${streak} ${pluralizeDays(streak)}. Still to water today: ${dueLeft}.`
    } else {
        recap = `All plants are watered — nothing left to water today. Streak: ${streak} ${pluralizeDays(streak)}. Next up: ${DEMO_GARDEN_NEXT_PLANT}, tomorrow.`
    }

    return (
        <div
            className='landingPreview landingPreviewInteractive'
            role='group'
            aria-label='Watered interactive demo garden'
        >
            <div className='landingPreviewHeader'>
                <span className='landingPreviewLogo'>
                    <img src={LogoMark} alt='' />
                </span>
                <div>
                    <span className='landingPreviewGreeting'>
                        Your garden at your fingertips
                    </span>
                    <strong>Demo garden: today&apos;s plan</strong>
                </div>
                <span
                    className='landingPreviewCount'
                    role='status'
                    aria-label={
                        dueLeft > 0
                            ? `To water today: ${dueLeft}`
                            : 'All plants are watered'
                    }
                >
                    {dueLeft > 0 ? dueLeft : '✓'}
                </span>
            </div>

            <div className='landingDemoCalendar' aria-hidden='true'>
                {WEEK_DAYS.map((day, index) => (
                    <span
                        key={day}
                        className={index === TODAY_INDEX ? 'isToday' : ''}
                    >
                        {day}
                    </span>
                ))}
            </div>
            <p className='landingDemoTodayLabel'>
                <span className='landingDemoDot' aria-hidden='true' />
                Today · {dueLeft > 0 ? `to water: ${dueLeft}` : 'nothing to water'}
            </p>

            <ul className='landingDemoPlants'>
                {DEMO_GARDEN_PLANTS.map(plant => {
                    const watered = Boolean(wateredIds?.[plant.id])
                    return (
                        <li className='landingDemoPlant' key={plant.id}>
                            <span
                                className={`landingPlantGlyph${
                                    plant.light ? ' landingPlantGlyphLight' : ''
                                }`}
                                aria-hidden='true'
                            >
                                {plant.glyph}
                            </span>
                            <span className='landingDemoPlantText'>
                                <strong>{plant.name}</strong>
                                <small>
                                    {watered ? 'Watered today ✓' : plant.note}
                                </small>
                            </span>
                            {plant.dueToday && !watered && (
                                <button
                                    type='button'
                                    className='landingDemoWater'
                                    onClick={() => onWater(plant.id)}
                                >
                                    Water
                                </button>
                            )}
                            {watered && (
                                <span
                                    className='landingPlantCheck'
                                    aria-hidden='true'
                                >
                                    ✓
                                </span>
                            )}
                        </li>
                    )
                })}
            </ul>

            <p className='landingDemoRecap' role='status' aria-live='polite'>
                {recap}
            </p>

            {dueLeft === 0 && wateredCount > 0 && (
                <button
                    type='button'
                    className='landingDemoReset'
                    onClick={onReset}
                >
                    Play again
                </button>
            )}

            <div className='landingPreviewTip'>
                <span aria-hidden='true'>✦</span>
                This is a demo: the real Watered calendar keeps track of your plants
                and reminds you when it&apos;s time to water.
            </div>
        </div>
    )
}

export default EnDemoGarden
