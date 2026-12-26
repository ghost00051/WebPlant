import GuideTools from './GuideTools.jsx'
import { trackEvent } from '../../utils/productEvents.js'
import { Link } from 'react-router-dom'
import EnPlantsLayout from './EnPlantsLayout.jsx'
import ContentTable from '../ContentPage/ContentTable.jsx'
import EnPlantFollowCta from './EnPlantFollowCta.jsx'
import { getEnPlantBySlug, enPlantPath } from '../../data/plantsEn.js'
import {
    getRelatedPlantsEn,
    getPlantArticlesEn,
    enArticlePath
} from '../../data/siteMap.js'

function PlantFieldSection({ id, title, value }) {
    if (!value) return null
    const paragraphs = Array.isArray(value) ? value : [value]
    return (
        <section className='contentSection' aria-labelledby={id}>
            <h2 id={id}>{title}</h2>
            {paragraphs.filter(Boolean).map(paragraph => (
                <p key={paragraph.slice(0, 40)}>{paragraph}</p>
            ))}
        </section>
    )
}

function EnPlantPage({ slug }) {
    const plant = getEnPlantBySlug(slug)

    if (!plant) {
        return (
            <EnPlantsLayout active='plants'>
                <nav className='contentBreadcrumbs' aria-label='Breadcrumbs'>
                    <ol>
                        <li><Link to='/en'>Home</Link></li>
                        <li><Link to='/en/plants'>Plant guides</Link></li>
                    </ol>
                </nav>
                <div className='contentHero'>
                    <h1>Page not found</h1>
                    <p className='contentLead'>
                        This plant guide does not exist. Browse the English plant guides instead.
                    </p>
                </div>
                <p><Link to='/en/plants'>All plant guides</Link></p>
            </EnPlantsLayout>
        )
    }

    const relatedPlants = getRelatedPlantsEn(plant.slug, 3)
    const relatedArticles = getPlantArticlesEn(plant.slug, 3)
    const problems = Array.isArray(plant.problems) ? plant.problems : []
    const faq = Array.isArray(plant.faq)
        ? plant.faq.filter(item => item && item.question && item.answer)
        : []

    return (
        <EnPlantsLayout active='plants'>
            <nav className='contentBreadcrumbs' aria-label='Breadcrumbs'>
                <ol>
                    <li><Link to='/en'>Home</Link></li>
                    <li><Link to='/en/plants'>Plant guides</Link></li>
                    <li><span aria-current='page'>{plant.name}</span></li>
                </ol>
            </nav>

            <div className='contentHero'>
                <h1>{plant.h1 || `${plant.name}: watering and care`}</h1>
                <p className='contentLead'><i>{plant.latin}</i></p>
                {plant.intro && <p className='plantAnswer'>{plant.intro}</p>}
                {plant.image && (
                    <img
                        className='contentLead'
                        src={plant.image}
                        alt={plant.imageAlt || plant.name}
                        width={800}
                        height={600}
                        fetchPriority='high'
                        decoding='async'
                        style={{ maxWidth: '100%', height: 'auto', filter: 'none' }}
                    />
                )}
            </div>

            {plant.slug === 'dracaena' && (
                <section className='contentSection' aria-labelledby='dracaena-planting'>
                    <h2 id='dracaena-planting'>When to plant or repot dracaena</h2>
                    <p>
                        In spring, gently slide the root ball out of the pot. A few roots
                        at a drainage hole are normal. A dense ring of roots with little
                        soil visible means the plant needs more space.
                    </p>
                    <ol>
                        <li>Pick a pot with drainage holes, about 1 inch (2–3 cm) wider than the root ball.</li>
                        <li>Set the plant at its original depth. Fill the gaps around the roots with fresh, loose potting mix.</li>
                        <li>Water to settle the mix, let it drain and check the soil before the next watering.</li>
                    </ol>
                    <p>
                        <strong>Planting a cutting?</strong> Summer is a good time to root a stem cutting.
                        Keep it warm in bright, indirect light while roots develop.
                    </p>
                    <p>
                        <strong>Growing outdoors?</strong> A Madagascar dragon tree needs frost-free conditions.
                        In colder climates, take the pot outside for warm summer days and bring it indoors before nights turn cold.
                    </p>
                    <p>
                        <Link to='/en/care/peresadka-posle-pokupki'>Repotting a newly bought plant</Link>
                        {' · '}<a href='https://www.rhs.org.uk/plants/dracaena/how-to-grow-dracaena'>Royal Horticultural Society growing guide</a>
                    </p>
                </section>
            )}

            <section className='contentSection' aria-labelledby='plantFactsTitle'>
                <h2 id='plantFactsTitle'>{plant.slug === 'dracaena' ? 'How to care for dracaena indoors' : 'Quick facts'}</h2>
                <dl className='contentFacts'>
                    <div className='contentFact'>
                        <dt>Watering</dt>
                        <dd>{plant.intervalLabel}</dd>
                    </div>
                    <div className='contentFact'>
                        <dt>Light</dt>
                        <dd>{plant.light}</dd>
                    </div>
                    <div className='contentFact'>
                        <dt>Humidity</dt>
                        <dd>{plant.humidity}</dd>
                    </div>
                </dl>
            </section>

            <section className='contentSection' aria-labelledby='plantLightTitle'>
                <h2 id='plantLightTitle'>Light</h2>
                <p>{plant.lightDetail}</p>
            </section>

            <section className='contentSection' aria-labelledby='plantWaterTitle'>
                <h2 id='plantWaterTitle'>Watering</h2>
                <p>{plant.watering}</p>
                {plant.slug === 'dracaena' && (
                    <p><Link to='/en/care/poliv-draceny-zimoy'>Watering dracaena in winter</Link></p>
                )}
                {plant.slug === 'chlorophytum' && (
                    <p><Link to='/en/care/kak-chasto-polivat-hlorofitum'>Spider plant watering by season</Link></p>
                )}
                <GuideTools key={plant.slug} slug={plant.slug} english />
            </section>

            {plant.wateringTable && (
                <section className='contentSection' aria-labelledby='plantWaterTableTitle'>
                    <h2 id='plantWaterTableTitle'>
                        {plant.wateringTable.caption || 'Watering schedule by season'}
                    </h2>
                    <ContentTable table={plant.wateringTable} withCaption={false} />
                </section>
            )}

            <PlantFieldSection id='plantSoilTitle' title='Soil' value={plant.soil} />

            <PlantFieldSection id='plantSeasonalTitle' title='Seasonal care' value={plant.seasonal} />

            <EnPlantFollowCta plant={plant} />

            <PlantFieldSection id='plantPestsTitle' title='Pests and diseases' value={plant.pests} />

            {problems.length > 0 && (
                <section className='contentSection' aria-labelledby='plantProblemsTitle'>
                    <h2 id='plantProblemsTitle'>Common problems</h2>
                    {problems.map(problem => (
                        <div className='contentProblem' key={problem.title}>
                            <h3>{problem.title}</h3>
                            <dl>
                                <dt>Cause</dt>
                                <dd>{problem.reason}</dd>
                                <dt>What to do</dt>
                                <dd>{problem.action}</dd>
                            </dl>
                        </div>
                    ))}
                </section>
            )}

            <PlantFieldSection id='plantNoteTitle' title='Good to know' value={plant.note} />

            {faq.length > 0 && (
                <section className='contentSection' aria-labelledby='plantFaqTitle'>
                    <h2 id='plantFaqTitle'>Frequently asked questions</h2>
                    <ul className='contentFaq'>
                        {faq.map(item => (
                            <li key={item.question}>
                                <details>
                                    <summary>{item.question}</summary>
                                    <p>{item.answer}</p>
                                </details>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {relatedPlants.length > 0 && (
                <section className='contentSection' aria-labelledby='plantOthersTitle'>
                    <h2 id='plantOthersTitle'>Other plants</h2>
                    <ul className='contentCardGrid'>
                        {relatedPlants.map(item => (
                            <li className='contentCard' key={item.slug}>
                                <h3><Link to={enPlantPath(item.slug)}>{item.name}</Link></h3>
                                <p className='contentCardLatin'>{item.latin}</p>
                                <ul className='contentCardFacts'>
                                    <li><strong>Watering:</strong> {item.intervalLabel}</li>
                                    {item.light && <li><strong>Light:</strong> {item.light}</li>}
                                </ul>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {relatedArticles.length > 0 && (
                <section className='contentSection' aria-labelledby='plantArticlesTitle'>
                    <h2 id='plantArticlesTitle'>Related articles</h2>
                    <ul>
                        {relatedArticles.map(item => (
                            <li key={item.slug}>
                                <Link to={enArticlePath(item.slug)}>{item.title}</Link>
                                {item.description ? ` — ${item.description}` : ''}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <div className='contentCta'>
                <p>
                    Add {plant.name} to Watered: the app will suggest a watering schedule and
                    remind you about care.
                </p>
                <Link to={'/register?species=' + plant.slug}
                    onClick={() => trackEvent('plant_selected', { species: plant.slug, source: 'guide', lang: 'en' })}>Try Watered free</Link>
            </div>
        </EnPlantsLayout>
    )
}

export default EnPlantPage
