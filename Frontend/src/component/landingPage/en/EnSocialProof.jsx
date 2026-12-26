import { EN_ARTICLES, EN_PLANTS } from './enLandingData.js'

const CARE_TYPES_COUNT = 7

const FACTS = [
    {
        value: String(EN_PLANTS.length),
        unit: 'plants',
        title: 'in the care guide',
        text: 'Watering frequency, light requirements and typical problems — all open, no sign-up required.'
    },
    {
        value: String(EN_ARTICLES.length),
        unit: 'articles',
        title: 'on caring for houseplants',
        text: 'We cover overwatering, yellowing leaves, winter watering and other common questions.'
    },
    {
        value: String(CARE_TYPES_COUNT),
        unit: 'care types',
        title: 'in one schedule',
        text: 'Watering, feeding, misting, inspecting, and three more actions — each one marked with a single tap.'
    },
    {
        value: '3',
        unit: 'channels',
        title: 'for reminders',
        text: 'Browser push, Telegram and MAX: the reminder arrives wherever suits you best.'
    }
]

function EnSocialProof() {
    return (
        <section className='landingFacts' aria-labelledby='enLandingFactsTitle'>
            <div className='landingFactsHeading'>
                <p className='landingEyebrow'>Facts, not promises</p>
                <h2 id='enLandingFactsTitle'>What already works in Watered</h2>
                <p className='landingFactsLead'>
                    We do not publish reviews we cannot verify. Instead, here is what
                    is already in the app: some sections are open without an account,
                    and the rest you can try after you sign up.
                </p>
            </div>
            <ul className='landingFactsGrid'>
                {FACTS.map(fact => (
                    <li className='landingFactCard' key={fact.title}>
                        <p className='landingFactValue'>
                            <strong>{fact.value}</strong> {fact.unit}
                        </p>
                        <h3>{fact.title}</h3>
                        <p className='landingFactText'>{fact.text}</p>
                    </li>
                ))}
            </ul>
            <p className='landingFactsNote'>
                The numbers come straight from the app: you can open the plant guide
                and the care articles right now, and try the schedule, reminders and
                assistant in the demo on this page.
            </p>
        </section>
    )
}

export default EnSocialProof
