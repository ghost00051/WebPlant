import { socialImagePath } from '../../utils/socialImage.js'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { getArticleMeta, getPlantMeta } from '../../data/seoMeta.js'
import { CARE_PATH, PLANTS_PATH, SECTION_META } from '../../data/siteMap.js'
import { EN_PLANT_META } from '../../data/plantsEn.js'
import { EN_ARTICLE_META } from '../../data/careArticlesEn.js'
import { EN_HOME_META, EN_PLANTS_META, EN_CARE_META } from '../../data/enSite.js'
import { getAlternates, getLanguageForPath } from '../../data/seoAlternates.js'
import { getUiLang } from '../../i18n/ui.js'
import {
    INDEXABLE_ROBOTS,
    NOINDEX_ROBOTS,
    SITE_URL,
    normalizePath,
    upsertMeta,
} from '../../utils/seo.js'


const HOME_META = {
    title: SECTION_META.home.title,
    description: SECTION_META.home.description,
    indexable: true,
}

const PRIVATE_META = {
    '/login': {
        title: 'Вход — Лейка',
        description: 'Войдите в аккаунт «Лейки», чтобы открыть расписание полива и коллекцию растений.',
        indexable: false,
    },
    '/register': {
        title: 'Регистрация — Лейка',
        description: 'Создайте аккаунт «Лейки»: сохраните растения, настройте график полива и напоминания.',
        indexable: false,
    },
    '/home': {
        title: 'Мой сад — Лейка',
        description: 'Личный раздел «Лейки»: растения, расписание полива и календарь ухода.',
        indexable: false,
    },
    '/add-plant': {
        title: 'Добавление растения — Лейка',
        description: 'Добавьте новое растение в коллекцию и настройте для него график полива.',
        indexable: false,
    },
    '/edit-profile': {
        title: 'Настройки профиля — Лейка',
        description: 'Настройки аккаунта «Лейки»: профиль, напоминания и согласия.',
        indexable: false,
    },
    '/my-plants': {
        title: 'Мои растения — Лейка',
        description: 'Список растений в вашей коллекции с расписанием полива и историей ухода.',
        indexable: false,
    },
    '/reset-password': {
        title: 'Восстановление пароля — Лейка',
        description: 'Укажите email аккаунта и получите ссылку для создания нового пароля «Лейки».',
        indexable: false,
    },
    '/notifications': {
        title: 'Уведомления — Лейка',
        description: 'Центр уведомлений «Лейки»: напоминания о поливе, советы по уходу и системные сообщения.',
        indexable: false,
    },
}

const PRIVATE_META_EN = {
    '/login': {
        title: 'Log in — Watered',
        description: 'Log in to Watered to see your watering schedule and plant collection.',
        indexable: false,
    },
    '/register': {
        title: 'Sign up — Watered',
        description: 'Create a Watered account: save your plants and set up watering reminders.',
        indexable: false,
    },
    '/home': {
        title: 'My garden — Watered',
        description: 'Your Watered space: plants, watering schedule and care calendar.',
        indexable: false,
    },
    '/add-plant': {
        title: 'Add a plant — Watered',
        description: 'Add a new plant to your collection and set up a watering schedule.',
        indexable: false,
    },
    '/edit-profile': {
        title: 'Profile settings — Watered',
        description: 'Watered account settings: profile, reminders and consents.',
        indexable: false,
    },
    '/my-plants': {
        title: 'My plants — Watered',
        description: 'Your plant collection with watering schedule and care history.',
        indexable: false,
    },
    '/reset-password': {
        title: 'Reset password — Watered',
        description: 'Enter your account email to get a link for a new Watered password.',
        indexable: false,
    },
    '/notifications': {
        title: 'Notifications — Watered',
        description: 'Watered notification center: watering reminders, care tips and system messages.',
        indexable: false,
    },
}

const EN_GARDEN_META = {
    title: 'Shared garden — Watered',
    description:
        'A public plant collection: which plants grow in the garden and how often they are watered. View only.',
    indexable: false,
}

const UNKNOWN_META = {
    title: 'Страница не найдена — Лейка',
    description:
        'Такой страницы нет. Вернитесь на главную «Лейки» — календарь полива и уход за комнатными растениями.',
    indexable: false,
}

const EN_UNKNOWN_META = {
    title: 'Page not found — Watered',
    description:
        'This page does not exist. Browse English houseplant guides: Monstera and Dracaena watering and care.',
    indexable: false,
}

const EN_HOME_INDEX_META = {
    title: EN_HOME_META.title,
    description: EN_HOME_META.description,
    indexable: true,
}

const EN_PLANTS_INDEX_META = {
    title: EN_PLANTS_META.title,
    description: EN_PLANTS_META.description,
    indexable: true,
}

const EN_CARE_INDEX_META = {
    title: EN_CARE_META.title,
    description: EN_CARE_META.description,
    indexable: true,
}

const GARDEN_PATH_PATTERN = /^\/garden\/[A-Za-z0-9_-]{16,64}$/

const GARDEN_META = {
    title: 'Сад в «Лейке» — коллекция растений',
    description:
        'Публичная коллекция комнатных растений: какие растения растут в саду и как часто их поливают. Только просмотр.',
    indexable: false,
}

const PLANTS_INDEX_META = {
    title: SECTION_META.plants.title,
    description: SECTION_META.plants.description,
    indexable: true,
}

const CARE_INDEX_META = {
    title: SECTION_META.care.title,
    description: SECTION_META.care.description,
    indexable: true,
}

function resolveMeta(pathname, uiLang = 'ru') {
    const path = normalizePath(pathname)

    if (path === '/') return HOME_META
    if (PRIVATE_META[path]) {
        return uiLang === 'en' && PRIVATE_META_EN[path] ? PRIVATE_META_EN[path] : PRIVATE_META[path]
    }
    if (GARDEN_PATH_PATTERN.test(path)) {
        if (uiLang === 'en') return EN_GARDEN_META
        return GARDEN_META
    }
    if (path === PLANTS_PATH) return PLANTS_INDEX_META
    if (path === CARE_PATH) return CARE_INDEX_META

    const plantMatch = new RegExp(`^${PLANTS_PATH}/([^/]+)$`).exec(path)
    if (plantMatch) {
        const plant = getPlantMeta(plantMatch[1])
        if (plant) return { ...plant, indexable: true }
    }

    const articleMatch = new RegExp(`^${CARE_PATH}/([^/]+)$`).exec(path)
    if (articleMatch) {
        const article = getArticleMeta(articleMatch[1])
        if (article) return { ...article, indexable: true }
    }

    if (path === '/en') return EN_HOME_INDEX_META
    if (path === '/en/plants') return EN_PLANTS_INDEX_META
    if (path === '/en/care') return EN_CARE_INDEX_META

    const enPlantMatch = /^\/en\/plants\/([^/]+)$/.exec(path)
    if (enPlantMatch) {
        const plant = EN_PLANT_META[enPlantMatch[1]]
        if (plant) return { ...plant, indexable: true }
    }

    const enArticleMatch = /^\/en\/care\/([^/]+)$/.exec(path)
    if (enArticleMatch) {
        const article = EN_ARTICLE_META[enArticleMatch[1]]
        if (article) return { ...article, indexable: true }
    }

    if (path === '/en' || path.startsWith('/en/')) return EN_UNKNOWN_META

    return UNKNOWN_META
}

function SeoMetadata() {
    const { pathname } = useLocation()

    useEffect(() => {
        const meta = resolveMeta(pathname, getUiLang())
        const normalized = normalizePath(pathname)
        const canonicalUrl = new URL(
            normalized === '/' ? '/' : normalized,
            SITE_URL
        ).href

        document.title = meta.title

        const lang = getLanguageForPath(normalized) === 'en' || getAlternates(normalized).length
            ? getLanguageForPath(normalized)
            : getUiLang()
        document.documentElement.lang = lang
        upsertMeta('property', 'og:locale', lang === 'en' ? 'en_US' : 'ru_RU')

        document.head
            .querySelectorAll('link[rel="alternate"][hreflang]')
            .forEach(link => link.remove())
        for (const alternate of getAlternates(normalized)) {
            const link = document.createElement('link')
            link.rel = 'alternate'
            link.hreflang = alternate.hreflang
            link.href = alternate.href
            document.head.appendChild(link)
        }

        upsertMeta('name', 'description', meta.description)
        upsertMeta('name', 'robots', meta.indexable ? INDEXABLE_ROBOTS : NOINDEX_ROBOTS)
        upsertMeta('property', 'og:title', meta.title)
        upsertMeta('property', 'og:description', meta.description)
        upsertMeta('property', 'og:url', canonicalUrl)
        const imagePath = meta.indexable ? socialImagePath(normalized)
            : GARDEN_PATH_PATTERN.test(normalized) ? '/og-garden.png' : '/og-image.png'
        const image = new URL(imagePath, SITE_URL).href
        upsertMeta('property', 'og:image', image)
        upsertMeta('property', 'og:image:secure_url', image)
        upsertMeta('property', 'og:image:alt', meta.title)
        upsertMeta('property', 'og:site_name', lang === 'en' ? 'Watered' : 'Лейка')
        upsertMeta('property', 'og:type', /^\/(en\/)?(plants|care)\//.test(normalized) && meta.indexable ? 'article' : 'website')
        upsertMeta('name', 'twitter:image', image)
        upsertMeta('name', 'twitter:image:alt', meta.title)
        upsertMeta('name', 'twitter:title', meta.title)
        upsertMeta('name', 'twitter:description', meta.description)

        let canonical = document.head.querySelector('link[rel="canonical"]')
        if (!canonical) {
            canonical = document.createElement('link')
            canonical.rel = 'canonical'
            document.head.appendChild(canonical)
        }
        canonical.href = canonicalUrl
    }, [pathname])

    return null
}

export default SeoMetadata
