import { Link } from 'react-router-dom'
import EnPlantsLayout from './EnPlantsLayout.jsx'
import { PLANTS_EN, enPlantPath } from '../../data/plantsEn.js'

function EnPlantsIndexPage() {
    return (
        <EnPlantsLayout active='plants'>
            <nav className='contentBreadcrumbs' aria-label='Breadcrumbs'>
                <ol>
                    <li><Link to='/en'>Home</Link></li>
                    <li><span aria-current='page'>Plant guides</span></li>
                </ol>
            </nav>

            <div className='contentHero'>
                <h1>Houseplant watering guide: 10 plants and care tips</h1>
                <p className='contentLead'>
                    How often to water popular houseplants, what light and humidity they need,
                    and what yellow leaves, brown tips or dropping leaves are telling you.
                    Practical guides from Watered.
                </p>
            </div>

            <section className='contentSection' aria-labelledby='enPlantsListTitle'>
                <h2 id='enPlantsListTitle'>Plants in the guide</h2>
                <ul className='contentCardGrid'>
                    {PLANTS_EN.map(plant => (
                        <li className='contentCard' key={plant.slug}>
                            <h3><Link to={enPlantPath(plant.slug)}>{plant.name}: watering and care</Link></h3>
                            <p className='contentCardLatin'>{plant.latin}</p>
                            <ul className='contentCardFacts'>
                                <li><strong>Watering:</strong> {plant.intervalLabel}</li>
                                <li><strong>Light:</strong> {plant.light}</li>
                            </ul>
                        </li>
                    ))}
                </ul>
            </section>

            <section className='contentSection' aria-labelledby='enPlantsHowTitle'>
                <h2 id='enPlantsHowTitle'>How to use this guide</h2>
                <p>
                    Start with the approximate watering interval, then adjust it to your conditions:
                    in bright light and warmth the soil dries faster, in shade and in a large pot —
                    slower. Before every watering, check whether the top layer of soil has dried out.
                </p>
                <p>
                    The Watered app keeps a separate interval and reminder time for each plant,
                    lets you mark waterings as done and shows the schedule in a calendar.
                    For step-by-step advice see the <Link to='/en/care'>care guides</Link>.
                </p>
            </section>

            <div className='contentCta'>
                <p>
                    Create a card for each of your plants: Watered will remind you when to water
                    and keep a history of care.
                </p>
                <Link to='/register'>Try Watered free</Link>
            </div>
        </EnPlantsLayout>
    )
}

export default EnPlantsIndexPage
