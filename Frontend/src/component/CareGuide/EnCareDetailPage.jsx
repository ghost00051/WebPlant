import ArticleActions from './ArticleActions.jsx'
import { Link } from 'react-router-dom'
import EnPlantsLayout from '../PlantsGuide/EnPlantsLayout.jsx'
import ContentTable from '../ContentPage/ContentTable.jsx'
import EnWateringCalculator from './EnWateringCalculator.jsx'
import EnPhotoDiagnosisCta from './EnPhotoDiagnosisCta.jsx'
import { getEnArticleBySlug } from '../../data/careArticlesEn.js'
import { getEnPlantBySlug, enPlantPath } from '../../data/plantsEn.js'
import {
    enArticlePath,
    getRelatedArticlesEn,
    getArticlePlantsEn
} from '../../data/siteMap.js'

const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
]

const CALCULATOR_SLUG = 'kak-chasto-polivat'
const PHOTO_DIAGNOSIS_SLUG = 'pochemu-zhelteyut-listya'

function formatUpdated(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '')
    if (!match) return null
    const month = MONTHS[Number(match[2]) - 1]
    if (!month) return null
    return `${month} ${Number(match[3])}, ${match[1]}`
}

function EnCareDetailPage({ slug }) {
    const article = getEnArticleBySlug(slug)

    if (!article) {
        return (
            <EnPlantsLayout active='care'>
                <nav className='contentBreadcrumbs' aria-label='Breadcrumbs'>
                    <ol>
                        <li><Link to='/en'>Home</Link></li>
                        <li><Link to='/en/care'>Care guides</Link></li>
                    </ol>
                </nav>
                <div className='contentHero'>
                    <h1>Page not found</h1>
                    <p className='contentLead'>
                        This article does not exist. Browse the English care guides instead.
                    </p>
                </div>
                <p><Link to='/en/care'>All care guides</Link></p>
            </EnPlantsLayout>
        )
    }

    const updated = formatUpdated(article.updated)
    const related = getRelatedArticlesEn(article.slug, 3)
    const relatedPlants = getArticlePlantsEn(article.slug, 3)
    const linkedPlants = Array.isArray(article.plantLinks)
        ? article.plantLinks.map(getEnPlantBySlug).filter(Boolean)
        : []
    const sections = Array.isArray(article.sections) ? article.sections : []
    const faq = Array.isArray(article.faq)
        ? article.faq.filter(item => item && item.question && item.answer)
        : []

    return (
        <EnPlantsLayout active='care'>
            <nav className='contentBreadcrumbs' aria-label='Breadcrumbs'>
                <ol>
                    <li><Link to='/en'>Home</Link></li>
                    <li><Link to='/en/care'>Care guides</Link></li>
                    <li><span aria-current='page'>{article.title}</span></li>
                </ol>
            </nav>

            <div className='contentHero'>
                <h1>{article.title}</h1>
                <p className='contentUpdated'>
                    By Ivan Nikitin{updated ? ` · Updated ${updated}` : ''}
                </p>
                <p className='contentLead'>{article.intro}</p>
            </div>

            <ArticleActions key={slug} slug={slug} english />

            {sections.map(section => (
                <section className='contentSection' key={section.heading}>
                    <h2>{section.heading}</h2>
                    {section.paragraphs?.map(paragraph => (
                        <p key={paragraph.slice(0, 40)}>{paragraph}</p>
                    ))}
                    {section.list && (
                        <ul>
                            {section.list.map(item => <li key={item.slice(0, 40)}>{item}</li>)}
                        </ul>
                    )}
                    {section.table && <ContentTable table={section.table} />}
                </section>
            ))}

            {article.slug === CALCULATOR_SLUG && <EnWateringCalculator />}

            {article.slug === PHOTO_DIAGNOSIS_SLUG && <EnPhotoDiagnosisCta />}

            {faq.length > 0 && (
                <section className='contentSection' aria-labelledby='articleFaqTitle'>
                    <h2 id='articleFaqTitle'>Frequently asked questions</h2>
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

            {linkedPlants.length > 0 && (
                <section className='contentSection' aria-labelledby='articleLinkedPlantsTitle'>
                    <h2 id='articleLinkedPlantsTitle'>Watering for specific plants</h2>
                    <ul className='contentLinkList'>
                        {linkedPlants.map(item => (
                            <li key={item.slug}>
                                <Link to={enPlantPath(item.slug)}>
                                    {item.name}: watering {item.intervalLabel}
                                </Link>
                                {item.light ? ` — ${item.light.toLowerCase()}` : ''}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {relatedPlants.length > 0 && (
                <section className='contentSection' aria-labelledby='articlePlantsTitle'>
                    <h2 id='articlePlantsTitle'>Plants from this article</h2>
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

            {related.length > 0 && (
                <section className='contentSection' aria-labelledby='articleRelatedTitle'>
                    <h2 id='articleRelatedTitle'>Read next</h2>
                    <ul className='contentCardGrid'>
                        {related.map(item => (
                            <li className='contentCard' key={item.slug}>
                                <h3><Link to={enArticlePath(item.slug)}>{item.title}</Link></h3>
                                <p>{item.description}</p>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <div className='contentCta'>
                <p>
                    Watered builds a watering schedule for every plant and reminds you
                    about care.
                </p>
                <Link to='/register'>Try Watered free</Link>
            </div>
        </EnPlantsLayout>
    )
}

export default EnCareDetailPage
