import { Link, useLocation } from 'react-router-dom'
import { getAlternateForPath, getLanguageForPath } from '../../data/seoAlternates.js'
import { setStoredLang } from '../../utils/languagePreference.js'
import './LanguageSwitcher.css'

function LanguageSwitcher({ className = '' }) {
    const { pathname } = useLocation()
    const lang = getLanguageForPath(pathname)
    const ruPath = getAlternateForPath(pathname, 'ru')
    const enPath = getAlternateForPath(pathname, 'en')
    if (!ruPath || !enPath) return null

    return (
        <span className={`langSwitch ${className}`.trim()} role='group' aria-label='Язык сайта / Site language'>
            <Link
                to={ruPath}
                hrefLang='ru'
                lang='ru'
                className={lang === 'ru' ? 'langSwitchItem isActive' : 'langSwitchItem'}
                aria-current={lang === 'ru' ? 'true' : undefined}
                onClick={() => setStoredLang('ru')}
            >
                RU
            </Link>
            <span className='langSwitchDivider' aria-hidden='true'>/</span>
            <Link
                to={enPath}
                hrefLang='en'
                lang='en'
                className={lang === 'en' ? 'langSwitchItem isActive' : 'langSwitchItem'}
                aria-current={lang === 'en' ? 'true' : undefined}
                onClick={() => setStoredLang('en')}
            >
                EN
            </Link>
        </span>
    )
}

export default LanguageSwitcher
