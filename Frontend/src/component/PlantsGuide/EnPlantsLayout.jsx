import { Link } from 'react-router-dom'
import {
    EN_PLANTS_PATH,
    EN_CARE_PATH,
    enPlantPath,
    enArticlePath
} from '../../data/siteMap.js'
import { PLANTS_EN } from '../../data/plantsEn.js'
import { EN_ARTICLE_NAV } from '../../data/careArticlesEn.js'
import { FEEDBACK_EMAIL, getFeedbackMailto } from '../../utils/feedback.js'
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher.jsx'
import RuStoreBadge from '../RuStoreBadge/RuStoreBadge.jsx'
import '../ContentPage/ContentPage.css'
import './enPlants.css'

function EnPlantsLayout({ children, active = '' }) {
    return (
        <div className='contentPage enPage' lang='en'>
            <header className='enHeader'>
                <Link to='/en' className='enBrand'>
                    Watered <span>houseplant care</span>
                </Link>
                <nav className='enNav' aria-label='Site sections'>
                    <Link to='/en' className={active === 'home' ? 'isActive' : undefined}>Home</Link>
                    <Link to={EN_PLANTS_PATH} className={active === 'plants' ? 'isActive' : undefined}>Plant guides</Link>
                    <Link to={EN_CARE_PATH} className={active === 'care' ? 'isActive' : undefined}>Care guides</Link>
                </nav>
                <div className='enHeaderActions'>
                    <LanguageSwitcher />
                    <Link className='enLogin' to='/login'>Log in</Link>
                </div>
            </header>
            <main className='contentPageMain'>{children}</main>
            <footer className='enFooter'>
                <nav className='enFooterColumns' aria-label='Site map'>
                    <div className='enFooterColumn'>
                        <p className='enFooterTitle'>Plant guides</p>
                        <ul>
                            {PLANTS_EN.map(plant => (
                                <li key={plant.slug}>
                                    <Link to={enPlantPath(plant.slug)}>{plant.name}</Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className='enFooterColumn'>
                        <p className='enFooterTitle'>Care guides</p>
                        <ul>
                            {EN_ARTICLE_NAV.slice(0, 7).map(article => (
                                <li key={article.slug}>
                                    <Link to={enArticlePath(article.slug)}>{article.title}</Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className='enFooterColumn'>
                        <p className='enFooterTitle'>More care guides</p>
                        <ul>
                            {EN_ARTICLE_NAV.slice(7).map(article => (
                                <li key={article.slug}>
                                    <Link to={enArticlePath(article.slug)}>{article.title}</Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className='enFooterColumn'>
                        <p className='enFooterTitle'>App</p>
                        <ul>
                            <li><Link to='/en'>About Watered</Link></li>
                            <li><Link to='/register'>Create an account</Link></li>
                            <li><Link to='/login'>Log in</Link></li>
                        </ul>
                        <RuStoreBadge lang='en' />
                    </div>
                </nav>
                <div className='enFooterBottom'>
                    <span>
                        Watered · Houseplant care without the fuss
                        <small>Site author — Ivan Nikitin</small>
                    </span>
                    <p>
                        Found a bug or have an idea? Write to{' '}
                        <a href={getFeedbackMailto()}>{FEEDBACK_EMAIL}</a> — Ivan, the developer.
                    </p>
                </div>
            </footer>
        </div>
    )
}

export default EnPlantsLayout
