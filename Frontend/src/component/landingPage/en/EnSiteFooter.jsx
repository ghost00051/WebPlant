import { Link } from 'react-router-dom'
import { FEEDBACK_EMAIL } from '../../../utils/feedback.js'
import {
    EN_ARTICLES,
    EN_CARE_PATH,
    EN_HOME_PATH,
    EN_PLANTS,
    EN_PLANTS_PATH,
    enArticlePath,
    enPlantPath
} from './enLandingData.js'
import '../../SiteFooter/SiteFooter.css'
import RuStoreBadge from '../../RuStoreBadge/RuStoreBadge.jsx'

const FOOTER_ARTICLES_MAIN = EN_ARTICLES.slice(0, 6)
const FOOTER_ARTICLES_MORE = EN_ARTICLES.slice(6)
const FEEDBACK_MAILTO = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(
    'Watered: bug or suggestion'
)}`

function EnSiteFooter() {
    return (
        <footer className='siteFooter'>
            <nav className='siteFooterColumns' aria-label='Site map'>
                <div className='siteFooterColumn'>
                    <p className='siteFooterTitle'>Plants</p>
                    <ul>
                        {EN_PLANTS.map(plant => (
                            <li key={plant.slug}>
                                <Link to={enPlantPath(plant.slug)}>{plant.name}</Link>
                            </li>
                        ))}
                        <li>
                            <Link to={EN_PLANTS_PATH}>All plants</Link>
                        </li>
                    </ul>
                </div>
                <div className='siteFooterColumn'>
                    <p className='siteFooterTitle'>Watering &amp; care</p>
                    <ul>
                        {FOOTER_ARTICLES_MAIN.map(article => (
                            <li key={article.slug}>
                                <Link to={enArticlePath(article.slug)}>
                                    {article.title}
                                </Link>
                            </li>
                        ))}
                        <li>
                            <Link to={EN_CARE_PATH}>All articles</Link>
                        </li>
                    </ul>
                </div>
                <div className='siteFooterColumn'>
                    <p className='siteFooterTitle'>More care</p>
                    <ul>
                        {FOOTER_ARTICLES_MORE.map(article => (
                            <li key={article.slug}>
                                <Link to={enArticlePath(article.slug)}>
                                    {article.title}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className='siteFooterColumn'>
                    <p className='siteFooterTitle'>App</p>
                    <ul>
                        <li>
                            <Link to={EN_HOME_PATH}>About Watered</Link>
                        </li>
                        <li>
                            <Link to='/register'>Create an account</Link>
                        </li>
                        <li>
                            <Link to='/login'>Log in</Link>
                        </li>
                    </ul>
                    <RuStoreBadge lang='en' />
                </div>
            </nav>
            <div className='siteFooterBottom'>
                <span>
                    Watered · Plant care without the fuss
                    <small>Site creator — Ivan Sergeevich Nikitin</small>
                    <small>The Watered app is currently available in Russian.</small>
                </span>
                <p className='siteFooterFeedback'>
                    Found a bug or have an idea? Email{' '}
                    <a href={FEEDBACK_MAILTO}>{FEEDBACK_EMAIL}</a> — Ivan, developer.
                </p>
            </div>
        </footer>
    )
}

export default EnSiteFooter
