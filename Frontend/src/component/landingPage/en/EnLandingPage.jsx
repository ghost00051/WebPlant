import EnWateringCalculator from '../../CareGuide/EnWateringCalculator.jsx'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import LogoMark from '../../../assets/LogoMark.svg'
import { observeProductView } from '../../../utils/productEvents.js'
import LanguageSwitcher from '../../LanguageSwitcher/LanguageSwitcher.jsx'
import {
    EN_CARE_PATH,
    EN_FEATURES,
    EN_FAQ,
    EN_HOME_PATH,
    EN_PLANTS_PATH,
    GUIDE_ARTICLES,
    GUIDE_PLANTS,
    enArticlePath,
    enPlantPath
} from './enLandingData.js'
import EnDemoGarden from './EnDemoGarden.jsx'
import { countDemoDueToday } from './enDemoGardenData.js'
import EnGuestChat from './EnGuestChat.jsx'
import EnReminderScenario from './EnReminderScenario.jsx'
import EnSiteFooter from './EnSiteFooter.jsx'
import EnSocialProof from './EnSocialProof.jsx'
import PwaInstallHint from '../../PwaInstallHint/PwaInstallHint.jsx'
import './enLanding.css'
import '../landingPage.css'
import '../landingDemoGarden.css'
import '../landingGuestChat.css'
import '../landingReminderScenario.css'
import '../landingSocialProof.css'
import '../dark-theme.css'

function EnLandingPage() {
    const [demoWateredIds, setDemoWateredIds] = useState({})
    const demoDueLeft = countDemoDueToday(demoWateredIds)

    useEffect(() => {
        return observeProductView('landing_view', { lang: 'en' })
    }, [])

    const waterDemoPlant = plantId => {
        setDemoWateredIds(current =>
            current[plantId] ? current : { ...current, [plantId]: true }
        )
    }

    const resetDemoGarden = () => {
        setDemoWateredIds({})
    }

    return (
        <div className='landingPage enLandingPage' lang='en'>
            <header className='landingHeader enLandingHeader'>
                <Link
                    className='landingBrand'
                    to={EN_HOME_PATH}
                    aria-label='Watered — home'
                >
                    <img src={LogoMark} alt='' />
                    <span>Watered</span>
                </Link>
                <nav className='landingHeaderNav' aria-label='Site sections'>
                    <Link to={EN_PLANTS_PATH}>Plant guides</Link>
                    <Link to={EN_CARE_PATH}>Care</Link>
                </nav>
                <div className='enLandingHeaderActions'>
                    <LanguageSwitcher />
                    <Link className='landingLoginLink' to='/login'>
                        Log in
                    </Link>
                </div>
            </header>

            <main>
                <section className='landingHero' aria-labelledby='enLandingTitle'>
                    <div className='landingHeroContent'>
                        <p className='landingEyebrow'>Calm care for your plants</p>
                        <h1 id='enLandingTitle'>
                            Houseplant watering —
                            <br />
                            no more forgotten days.
                        </h1>
                        <p className='landingSubtitle'>
                            A watering calendar and houseplant care in one app: a
                            schedule for every plant, reminders, and AI-powered tips.
                        </p>
                        <p className='landingIntro'>
                            Watered helps you keep track of your plant collection, plan
                            waterings, and see what is already done. Everything you
                            need is on one screen.
                        </p>
                        <div className='landingActions'>
                            <Link className='landingPrimaryAction' to='/register'>
                                Get started free
                            </Link>
                            <a className='landingSecondaryAction' href='#watering-calculator'>Calculate watering schedule</a>
                            <Link className='landingSecondaryAction' to='/login'>
                                I already have an account
                            </Link>
                        </div>
                        <p className='landingPrivacyNote'>
                            Create an account to save your plants and schedule.
                        </p>
                        <EnReminderScenario dueLeft={demoDueLeft} />
                    </div>
                    <EnDemoGarden
                        wateredIds={demoWateredIds}
                        onWater={waterDemoPlant}
                        onReset={resetDemoGarden}
                    />
                </section>

                <EnWateringCalculator />
                <PwaInstallHint />

                <EnGuestChat />

                <section
                    className='landingFeatures'
                    aria-labelledby='enLandingFeaturesTitle'
                >
                    <div className='landingSectionHeading'>
                        <p className='landingEyebrow'>Simple and practical</p>
                        <h2 id='enLandingFeaturesTitle'>
                            Your plant care, all in one rhythm
                        </h2>
                    </div>
                    <div className='landingFeatureGrid'>
                        {EN_FEATURES.map(feature => (
                            <article className='landingFeature' key={feature.number}>
                                <span>{feature.number}</span>
                                <h3>{feature.title}</h3>
                                <p>{feature.description}</p>
                            </article>
                        ))}
                    </div>
                </section>

                <section
                    className='landingGettingStarted'
                    aria-labelledby='enLandingStartTitle'
                >
                    <div>
                        <p className='landingEyebrow'>First steps</p>
                        <h2 id='enLandingStartTitle'>
                            Get started in a couple of minutes
                        </h2>
                    </div>
                    <ol>
                        <li>
                            <span>1</span>
                            <p>Create an account or log in.</p>
                        </li>
                        <li>
                            <span>2</span>
                            <p>Add a plant and set up its schedule.</p>
                        </li>
                        <li>
                            <span>3</span>
                            <p>Mark waterings as you go and follow your calendar.</p>
                        </li>
                    </ol>
                    <Link className='landingPrimaryAction' to='/register'>
                        Try Watered
                    </Link>
                </section>

                <EnSocialProof />

                <section className='landingGuide' aria-labelledby='enLandingGuideTitle'>
                    <div className='landingSectionHeading'>
                        <p className='landingEyebrow'>Free to read before you sign up</p>
                        <h2 id='enLandingGuideTitle'>The houseplant care guide</h2>
                        <p className='landingGuideLead'>
                            Watering frequency, light requirements and common problems —
                            all available without an account.
                        </p>
                    </div>
                    <div className='landingGuideColumns'>
                        <div>
                            <h3>Plants</h3>
                            <ul className='landingGuideList'>
                                {GUIDE_PLANTS.map(plant => (
                                    <li key={plant.slug}>
                                        <Link to={enPlantPath(plant.slug)}>
                                            {plant.name} — {plant.intervalLabel}
                                        </Link>
                                    </li>
                                ))}
                                <li>
                                    <Link to={EN_PLANTS_PATH}>
                                        All plants in the guide
                                    </Link>
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h3>Care articles</h3>
                            <ul className='landingGuideList'>
                                {GUIDE_ARTICLES.map(article => (
                                    <li key={article.slug}>
                                        <Link to={enArticlePath(article.slug)}>
                                            {article.title}
                                        </Link>
                                    </li>
                                ))}
                                <li>
                                    <Link to={EN_CARE_PATH}>All care articles</Link>
                                </li>
                            </ul>
                        </div>
                    </div>
                </section>

                <section className='landingFaq' aria-labelledby='enLandingFaqTitle'>
                    <p className='landingEyebrow'>Answers to your questions</p>
                    <h2 id='enLandingFaqTitle'>
                        Houseplant care without the hassle
                    </h2>
                    <div>
                        {EN_FAQ.map(item => (
                            <details key={item.question}>
                                <summary>{item.question}</summary>
                                <p>{item.answer}</p>
                            </details>
                        ))}
                    </div>
                </section>
            </main>

            <EnSiteFooter />
        </div>
    )
}

export default EnLandingPage
