import { Link } from 'react-router-dom'
import EnPlantsLayout from '../PlantsGuide/EnPlantsLayout.jsx'
import { ARTICLES_EN } from '../../data/careArticlesEn.js'
import { EN_CARE_START_LINKS, EN_CARE_INDEX_FAQ } from '../../data/enSite.js'
import { enArticlePath } from '../../data/siteMap.js'

function EnCareIndexPage() {
    return (
        <EnPlantsLayout active='care'>
            <nav className='contentBreadcrumbs' aria-label='Breadcrumbs'>
                <ol>
                    <li><Link to='/en'>Home</Link></li>
                    <li><span aria-current='page'>Care guides</span></li>
                </ol>
            </nav>

            <div className='contentHero'>
                <h1>Houseplant care guides</h1>
                <p className='contentLead'>
                    Practical guides: how to tell when it is time to water, why leaves turn
                    yellow, how to leave plants while you are on holiday, and what to do
                    about overwatering.
                </p>
            </div>

            <section className='contentSection' aria-labelledby='careStartTitle'>
                <h2 id='careStartTitle'>Start here</h2>
                <ul className='contentCardGrid'>
                    {EN_CARE_START_LINKS.map(item => (
                        <li className='contentCard' key={item.slug}>
                            <h3><Link to={enArticlePath(item.slug)}>{item.title}</Link></h3>
                            <p>{item.text}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section className='contentSection' aria-labelledby='careListTitle'>
                <h2 id='careListTitle'>All articles</h2>
                <ul className='contentCardGrid'>
                    {ARTICLES_EN.map(article => (
                        <li className='contentCard' key={article.slug}>
                            <h3><Link to={enArticlePath(article.slug)}>{article.title}</Link></h3>
                            <p>{article.description}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section className='contentSection' aria-labelledby='careFaqTitle'>
                <h2 id='careFaqTitle'>Frequently asked questions</h2>
                <ul className='contentFaq'>
                    {EN_CARE_INDEX_FAQ.map(item => (
                        <li key={item.question}>
                            <details>
                                <summary>{item.question}</summary>
                                <p>{item.answer}</p>
                            </details>
                        </li>
                    ))}
                </ul>
            </section>

            <div className='contentCta'>
                <p>
                    Watered will remind you when to water and keep a care history for every
                    plant — so nothing gets forgotten.
                </p>
                <Link to='/register'>Try Watered free</Link>
            </div>
        </EnPlantsLayout>
    )
}

export default EnCareIndexPage
