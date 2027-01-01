import { renderCovers } from './social-images.mjs'
import { socialImagePath } from '../src/utils/socialImage.js'
const covers = []
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const outArg = process.argv.find(arg => arg.startsWith('--out='))
const outputDirectory = resolve(root, outArg ? outArg.slice('--out='.length) : 'dist')
const siteUrl = 'https://checktheplants.ru'
const buildDate = new Date().toISOString().slice(0, 10)
const HOME_PATH = '/'
const singleMode = process.argv.includes('--single')

const PRIVATE_SKELETON_KIND = {
  home: 'list',
  'my-plants': 'list',
  notifications: 'list',
  login: 'form',
  register: 'form',
  'reset-password': 'form',
  'add-plant': 'form',
  'edit-profile': 'form',
  garden: 'list'
}

const privateRoutes = {
  login: {
    title: 'Вход — Лейка',
    description: 'Войдите в аккаунт «Лейки», чтобы открыть расписание полива и коллекцию растений.'
  },
  register: {
    title: 'Регистрация — Лейка',
    description: 'Создайте аккаунт «Лейки»: сохраните растения, настройте график полива и напоминания.'
  },
  home: {
    title: 'Мой сад — Лейка',
    description: 'Личный раздел «Лейки»: растения, расписание полива и календарь ухода.'
  },
  'add-plant': {
    title: 'Добавление растения — Лейка',
    description: 'Добавьте новое растение в коллекцию и настройте для него график полива.'
  },
  'edit-profile': {
    title: 'Настройки профиля — Лейка',
    description: 'Настройки аккаунта «Лейки»: профиль, напоминания и согласия.'
  },
  'my-plants': {
    title: 'Мои растения — Лейка',
    description: 'Список растений в вашей коллекции с расписанием полива и историей ухода.'
  },
  'reset-password': {
    title: 'Восстановление пароля — Лейка',
    description: 'Укажите email аккаунта и получите ссылку для создания нового пароля «Лейки».'
  },
  notifications: {
    title: 'Уведомления — Лейка',
    description: 'Центр уведомлений «Лейки»: напоминания о поливе, советы по уходу и системные сообщения.'
  },
  garden: {
    title: 'Сад в «Лейке» — коллекция растений',
    description: 'Публичная коллекция комнатных растений: какие растения растут в саду и как часто их поливают. Только просмотр.',
    ogImage: `${siteUrl}/og-garden.png`,
    ogImageAlt: 'Сад, которым поделились — коллекция растений в «Лейке»'
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function isoDateTime(date) {
  return date ? `${date}T00:00:00+03:00` : undefined
}

function replaceMeta(html, attribute, name, content) {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matcher = new RegExp(
    `<meta\\s+${attribute}="${escapedName}"\\s+content="[^"]*"\\s*\\/?>`,
    'i'
  )
  const tag = `<meta ${attribute}="${name}" content="${escapeHtml(content)}">`
  if (!matcher.test(html)) {
    return html.replace('</head>', `  ${tag}\n</head>`)
  }
  return html.replace(matcher, tag)
}

function replaceCanonical(html, url) {
  const tag = `<link rel="canonical" href="${escapeHtml(url)}">`
  const matcher = /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i
  if (!matcher.test(html)) return html.replace('</head>', `  ${tag}\n</head>`)
  return html.replace(matcher, tag)
}

function buildWebApplication(html) {
  const block = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/i.exec(html)
  if (!block) {
    throw new Error('В index.html не найден блок WebApplication JSON-LD')
  }
  return JSON.parse(block[1])
}

function setPageMetadata(html, { title, description, canonical, indexable, structuredData, keepTemplateStructuredData = false, ogImage, ogImageAlt, ogType = 'website', articlePublishedTime, articleModifiedTime, articleSection, omitCanonical = false, omitOgUrl = false, lang = 'ru', ogLocale, alternates = null }) {
  if (indexable) {
    const path = new URL(canonical).pathname
    const article = structuredData?.find(item => item['@type'] === 'Article')
    const heading = article?.headline || title.replace(/^(Лейка|Watered) — | — (Лейка|Watered)$/g, '')
    covers.push({ path, title: heading, lang })
    ogImage = siteUrl + socialImagePath(path)
    ogImageAlt = title
  }
  let page = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
  page = replaceMeta(page, 'name', 'description', description)
  page = replaceMeta(
    page,
    'name',
    'robots',
    indexable
      ? 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
      : 'noindex, follow'
  )
  page = replaceMeta(page, 'property', 'og:type', ogType)
  page = replaceMeta(page, 'property', 'og:title', title)
  page = replaceMeta(page, 'property', 'og:description', description)
  if (articlePublishedTime) {
    page = replaceMeta(page, 'property', 'article:published_time', articlePublishedTime)
  }
  if (articleModifiedTime) {
    page = replaceMeta(page, 'property', 'article:modified_time', articleModifiedTime)
  }
  if (articleSection) {
    page = replaceMeta(page, 'property', 'article:section', articleSection)
  }
  if (omitOgUrl) {
    page = page.replace(/\s*<meta\s+property="og:url"[^>]*>/i, '')
  } else {
    page = replaceMeta(page, 'property', 'og:url', canonical)
  }
  page = replaceMeta(page, 'name', 'twitter:title', title)
  page = replaceMeta(page, 'name', 'twitter:description', description)
  if (ogImage) {
    page = replaceMeta(page, 'property', 'og:image', ogImage)
    page = replaceMeta(page, 'property', 'og:image:secure_url', ogImage)
    page = replaceMeta(page, 'name', 'twitter:image', ogImage)
    if (ogImageAlt) {
      page = replaceMeta(page, 'property', 'og:image:alt', ogImageAlt)
      page = replaceMeta(page, 'name', 'twitter:image:alt', ogImageAlt)
    }
  }
  if (omitCanonical) {
    page = page.replace(/\s*<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, '')
  } else {
    page = replaceCanonical(page, canonical)
  }

  if (lang && lang !== 'ru') {
    page = page.replace(/<html\s+lang="[^"]*"/i, `<html lang="${escapeHtml(lang)}"`)
  }
  if (ogLocale) {
    page = replaceMeta(page, 'property', 'og:locale', ogLocale)
  }
  if (lang === 'en') {
    page = replaceMeta(page, 'property', 'og:site_name', 'Watered')
    page = replaceMeta(page, 'name', 'author', 'Ivan Nikitin')
    page = replaceMeta(page, 'name', 'apple-mobile-web-app-title', 'Watered')
    page = page.replace(
      '<link rel="manifest" href="/manifest.json">',
      '<link rel="manifest" href="/manifest-en.json">'
    )
    if (!ogImageAlt) {
      const enAlt = 'Watered — houseplant watering schedule and reminders'
      page = replaceMeta(page, 'property', 'og:image:alt', enAlt)
      page = replaceMeta(page, 'name', 'twitter:image:alt', enAlt)
    }
  }
  page = page.replace(/\s*<link\s+rel="alternate"\s+hreflang="[^"]*"[^>]*>/gi, '')
  if (Array.isArray(alternates) && alternates.length) {
    const alternateTags = alternates
      .map(alt => `<link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(alt.href)}">`)
      .join('\n  ')
    page = page.replace('</head>', `  ${alternateTags}\n</head>`)
  }

  const templateStructuredData = keepTemplateStructuredData ? buildWebApplication(html) : null
  page = page.replace(
    /\s*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/gi,
    ''
  )

  if (!indexable) return page

  const blocks = [
    ...(templateStructuredData ? [templateStructuredData] : []),
    ...(Array.isArray(structuredData) ? structuredData : structuredData ? [structuredData] : [])
  ]

  if (blocks.length) {
    const json = JSON.stringify(blocks, null, 2).replaceAll('<', '\\u003c')
    page = page.replace(
      '</head>',
      `  <script type="application/ld+json">\n${json}\n  </script>\n</head>`
    )
  }

  return page
}

function buildBreadcrumbs(items) {
  const trail = [{ label: 'Главная', path: HOME_PATH }, ...items]
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.label,
      item: `${siteUrl}${item.path}`
    }))
  }
}

function buildFaqPage(faq) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer
      }
    }))
  }
}

function buildSitemap(entries) {
  const urls = entries.map(entry => [
    '  <url>',
    `    <loc>${siteUrl}${entry.path}</loc>`,
    `    <lastmod>${entry.lastmod}</lastmod>`,
    `    <changefreq>${entry.changefreq}</changefreq>`,
    `    <priority>${entry.priority}</priority>`,
    '  </url>'
  ].join('\n'))

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    ''
  ].join('\n')
}

const SKELETON_CARD = [
  '<div class="ctpSkeletonCard">',
  '<span class="ctpSkeletonAvatar"></span>',
  '<div class="ctpSkeletonStack">',
  '<span class="ctpSkeletonLine ctpSkeletonLine--w70"></span>',
  '<span class="ctpSkeletonLine ctpSkeletonLine--w45"></span>',
  '</div>',
  '</div>'
].join('')

function buildPrivateSkeleton(kind, route) {
  const attr = `data-skeleton-route="${escapeHtml(route)}"`

  if (kind === 'form') {
    return [
      `<div class="ctpSkeleton" ${attr} aria-hidden="true">`,
      '<main class="ctpSkeletonAuth">',
      '<div class="ctpSkeletonAuthCard">',
      '<span class="ctpSkeletonLogo"></span>',
      '<span class="ctpSkeletonTitle ctpSkeletonTitle--center"></span>',
      '<p class="ctpSkeletonCaption">Загружаем раздел…</p>',
      '<span class="ctpSkeletonField"></span>',
      '<span class="ctpSkeletonField"></span>',
      '<span class="ctpSkeletonButton"></span>',
      '<span class="ctpSkeletonLine ctpSkeletonLine--w60"></span>',
      '</div>',
      '</main>',
      '</div>'
    ].join('')
  }

  return [
    `<div class="ctpSkeleton" ${attr} aria-hidden="true">`,
    '<header class="ctpSkeletonHeader">',
    '<span class="ctpSkeletonBrand">',
    '<span class="ctpSkeletonDot"></span>',
    '<span class="ctpSkeletonLine ctpSkeletonLine--brand"></span>',
    '</span>',
    '<span class="ctpSkeletonPills">',
    '<span class="ctpSkeletonPill"></span>',
    '<span class="ctpSkeletonPill"></span>',
    '</span>',
    '</header>',
    '<main class="ctpSkeletonBody">',
    '<span class="ctpSkeletonTitle"></span>',
    '<p class="ctpSkeletonCaption">Загружаем раздел…</p>',
    `<div class="ctpSkeletonGrid">${SKELETON_CARD.repeat(3)}</div>`,
    '</main>',
    '</div>'
  ].join('')
}

function minifyInlineCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};])\s*/g, '$1')
    .replace(/;\}/g, '}')
    .trim()
}

function deferPrivatePageStyles(page) {
  return page.replace(/<link rel="stylesheet"[^>]*>/g, tag => {
    if (/\bmedia=/.test(tag)) return tag
    return tag.replace(/>$/, ' media="print" onload="this.media=\'all\'">')
  })
}

const vite = await createServer({
  configFile: resolve(root, 'vite.config.js'),
  root,
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const [
    { AppContent },
    { MemoryRouter },
    siteMapModule,
    { PLANTS },
    { ARTICLES },
    seoMetaModule,
    plantsEnModule,
    careArticlesEnModule,
    enSiteModule,
    seoAlternatesModule,
  ] = await Promise.all([
    vite.ssrLoadModule('/src/App.jsx'),
    import('react-router-dom'),
    vite.ssrLoadModule('/src/data/siteMap.js'),
    vite.ssrLoadModule('/src/data/plants.js'),
    vite.ssrLoadModule('/src/data/careArticles.js'),
    vite.ssrLoadModule('/src/data/seoMeta.js'),
    vite.ssrLoadModule('/src/data/plantsEn.js'),
    vite.ssrLoadModule('/src/data/careArticlesEn.js'),
    vite.ssrLoadModule('/src/data/enSite.js'),
    vite.ssrLoadModule('/src/data/seoAlternates.js'),
  ])

  const {
    HOME_PATH,
    PLANTS_PATH,
    CARE_PATH,
    EN_HOME_PATH,
    EN_PLANTS_PATH,
    EN_CARE_PATH,
    plantPath,
    articlePath,
    enPlantPath,
    enArticlePath,
    SECTION_META,
  } = siteMapModule
  const { getPlantMeta, getArticleMeta } = seoMetaModule
  const { PLANTS_EN, EN_PLANT_META } = plantsEnModule
  const { ARTICLES_EN, EN_ARTICLE_META } = careArticlesEnModule
  const { EN_HOME_META, EN_PLANTS_META, EN_CARE_META, EN_HOME_FAQ, EN_CARE_INDEX_FAQ } =
    enSiteModule
  const { getAlternates } = seoAlternatesModule

  const template = await readFile(resolve(outputDirectory, 'index.html'), 'utf8')
  const skeletonCss = await readFile(
    resolve(root, 'src/styles/private-skeleton.css'),
    'utf8'
  )

  function renderPage(path) {
    const markup = renderToString(
      createElement(
        MemoryRouter,
        { initialEntries: [path] },
        createElement(AppContent)
      )
    )
    return template.replace(
      '<div id="root"></div>',
      `<div id="root" data-prerendered="true">${markup}</div>`
    )
  }

  const sitemapEntries = []

  function latestContentDate(items) {
    const dates = items
      .map(item => (item && typeof item.updated === 'string' ? item.updated : null))
      .filter(Boolean)
      .sort()
    return dates.length ? dates[dates.length - 1] : buildDate
  }

  {
    const page = setPageMetadata(renderPage(HOME_PATH), {
      title: SECTION_META.home.title,
      description: SECTION_META.home.description,
      canonical: `${siteUrl}/`,
      indexable: true,
      alternates: getAlternates(HOME_PATH),
      keepTemplateStructuredData: true,
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Лейка',
          alternateName: 'WebPlant',
          url: `${siteUrl}/`,
          inLanguage: 'ru',
          description: SECTION_META.home.description,
          publisher: {
            '@type': 'Organization',
            name: 'Лейка',
            url: `${siteUrl}/`,
            logo: {
              '@type': 'ImageObject',
              url: `${siteUrl}/icons/icon-512.png`,
              width: 512,
              height: 512
            }
          }
        },
        buildFaqPage([
          {
            question: 'Как не забывать поливать комнатные растения?',
            answer:
              'Добавьте растение, задайте интервал полива и включите уведомления. Календарь покажет, за какими растениями пора ухаживать.'
          },
          {
            question: 'Можно ли вести расписание для разных растений?',
            answer:
              'Да. Для каждого растения можно задать собственную частоту полива, время и дни напоминаний.'
          },
          {
            question: 'Как понять, когда поливать незнакомое растение?',
            answer:
              'Спросите ИИ-помощника «Лейки»: он подскажет ориентировочный график ухода, который можно настроить под условия дома.'
          }
        ])
      ]
    })
    await writeFile(resolve(outputDirectory, 'index.html'), page)
    sitemapEntries.push({
      path: '/',
      lastmod: SECTION_META.home.updated || buildDate,
      changefreq: 'weekly',
      priority: '1.0'
    })
  }

  {
    const page = setPageMetadata(renderPage(PLANTS_PATH), {
      title: SECTION_META.plants.title,
      description: SECTION_META.plants.description,
      canonical: `${siteUrl}${PLANTS_PATH}`,
      indexable: true,
      alternates: getAlternates(PLANTS_PATH),
      structuredData: [
        buildBreadcrumbs([{ label: 'Справочник растений', path: PLANTS_PATH }]),
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Комнатные растения',
          itemListElement: PLANTS.map((plant, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: plant.name,
            url: `${siteUrl}${plantPath(plant.slug)}`
          }))
        }
      ]
    })
    await writeFile(resolve(outputDirectory, 'plants.html'), page)
    sitemapEntries.push({
      path: PLANTS_PATH,
      lastmod: latestContentDate(PLANTS),
      changefreq: 'monthly',
      priority: '0.9'
    })
  }

  for (const plant of PLANTS) {
    const path = plantPath(plant.slug)
    const meta = getPlantMeta(plant.slug)
    if (!meta) {
      throw new Error(
        `Нет метаданных для растения «${plant.slug}». Запустите: node scripts/generate-seo-meta.mjs`
      )
    }
    const structuredData = [
      buildBreadcrumbs([
        { label: 'Справочник растений', path: PLANTS_PATH },
        { label: plant.name, path }
      ]),
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: plant.h1 || plant.name + ': полив и уход',
        description: meta.description,
        inLanguage: 'ru',
        datePublished: plant.published || plant.updated || buildDate,
        dateModified: plant.updated || buildDate,
        articleSection: 'Справочник растений',
        image: [
          siteUrl + socialImagePath(path),
          ...(plant.image ? [`${siteUrl}${plant.image}`] : [])
        ],
        mainEntityOfPage: `${siteUrl}${path}`,
        author: {
          '@type': 'Person',
          name: 'Никитин Иван Сергеевич'
        },
        publisher: {
          '@type': 'Organization',
          name: 'Лейка',
          url: `${siteUrl}/`
        }
      }
    ]

    if (plant.faq?.length) {
      structuredData.push(buildFaqPage(plant.faq))
    }

    const page = setPageMetadata(
      renderPage(path),
      {
        title: meta.title,
        description: meta.description,
        canonical: `${siteUrl}${path}`,
        indexable: true,
        alternates: getAlternates(path),
        ogType: 'article',
        articlePublishedTime: isoDateTime(plant.published || plant.updated || buildDate),
        articleModifiedTime: isoDateTime(plant.updated || buildDate),
        articleSection: 'Справочник растений',
        structuredData
      }
    )
    await writeFile(resolve(outputDirectory, `plants-${plant.slug}.html`), page)
    sitemapEntries.push({
      path,
      lastmod: plant.updated || buildDate,
      changefreq: 'monthly',
      priority: '0.8'
    })
  }

  {
    const page = setPageMetadata(renderPage(CARE_PATH), {
      title: SECTION_META.care.title,
      description: SECTION_META.care.description,
      canonical: `${siteUrl}${CARE_PATH}`,
      indexable: true,
      alternates: getAlternates(CARE_PATH),
      structuredData: [
        buildBreadcrumbs([{ label: 'Уход', path: CARE_PATH }]),
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Статьи об уходе за комнатными растениями',
          itemListElement: ARTICLES.map((article, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: article.title,
            url: `${siteUrl}${articlePath(article.slug)}`
          }))
        },
        buildFaqPage(siteMapModule.CARE_INDEX_FAQ)
      ]
    })
    await writeFile(resolve(outputDirectory, 'care.html'), page)
    sitemapEntries.push({
      path: CARE_PATH,
      lastmod: latestContentDate(ARTICLES),
      changefreq: 'weekly',
      priority: '0.9'
    })
  }

  for (const article of ARTICLES) {
    const path = articlePath(article.slug)
    const lastmod = article.updated || buildDate
    const structuredData = [
      buildBreadcrumbs([
        { label: 'Уход', path: CARE_PATH },
        { label: article.title, path }
      ]),
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: article.title,
        description: article.description,
        inLanguage: 'ru',
        datePublished: lastmod,
        dateModified: lastmod,
        image: [siteUrl + socialImagePath(path)],
        mainEntityOfPage: `${siteUrl}${path}`,
        author: {
          '@type': 'Person',
          name: 'Никитин Иван Сергеевич'
        },
        publisher: {
          '@type': 'Organization',
          name: 'Лейка',
          url: `${siteUrl}/`
        }
      }
    ]

    if (article.faq?.length) {
      structuredData.push(buildFaqPage(article.faq))
    }

    const meta = getArticleMeta(article.slug)
    if (!meta) {
      throw new Error(
        `Нет метаданных для статьи «${article.slug}». Запустите: node scripts/generate-seo-meta.mjs`
      )
    }

    const page = setPageMetadata(
      renderPage(path),
      {
        title: meta.title,
        description: meta.description,
        canonical: `${siteUrl}${path}`,
        indexable: true,
        alternates: getAlternates(path),
        ogType: 'article',
        articlePublishedTime: isoDateTime(lastmod),
        articleModifiedTime: isoDateTime(lastmod),
        articleSection: 'Уход',
        structuredData
      }
    )
    await writeFile(resolve(outputDirectory, `care-${article.slug}.html`), page)
    sitemapEntries.push({ path, lastmod, changefreq: 'monthly', priority: '0.7' })
  }

  {
    const page = setPageMetadata(renderPage(EN_HOME_PATH), {
      title: EN_HOME_META.title,
      description: EN_HOME_META.description,
      canonical: `${siteUrl}${EN_HOME_PATH}`,
      indexable: true,
      lang: 'en',
      ogLocale: 'en_US',
      alternates: getAlternates(EN_HOME_PATH),
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Watered',
          alternateName: 'Лейка',
          url: `${siteUrl}${EN_HOME_PATH}`,
          description:
            'A free app for planning houseplant watering, keeping a plant collection and getting care reminders.',
          applicationCategory: 'LifestyleApplication',
          operatingSystem: 'Web',
          inLanguage: 'en',
          isAccessibleForFree: true,
          featureList: [
            'Watering schedule for every plant',
            'Care calendar and reminders',
            'Plant collection with photos',
            'Web push reminders',
            'AI care advice'
          ],
          screenshot: `${siteUrl}/og-image.png`,
          creator: { '@type': 'Person', name: 'Ivan Nikitin' },
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock'
          }
        },
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Watered',
          alternateName: 'Лейка',
          url: `${siteUrl}${EN_HOME_PATH}`,
          inLanguage: 'en',
          description: EN_HOME_META.description,
          publisher: {
            '@type': 'Organization',
            name: 'Watered',
            url: `${siteUrl}/`,
            logo: {
              '@type': 'ImageObject',
              url: `${siteUrl}/icons/icon-512.png`,
              width: 512,
              height: 512
            }
          }
        },
        buildFaqPage(EN_HOME_FAQ)
      ]
    })
    await writeFile(resolve(outputDirectory, 'en.html'), page)
    sitemapEntries.push({
      path: EN_HOME_PATH,
      lastmod: EN_HOME_META.updated || buildDate,
      changefreq: 'weekly',
      priority: '0.9'
    })
  }

  {
    const page = setPageMetadata(renderPage(EN_PLANTS_PATH), {
      title: EN_PLANTS_META.title,
      description: EN_PLANTS_META.description,
      canonical: `${siteUrl}${EN_PLANTS_PATH}`,
      indexable: true,
      lang: 'en',
      ogLocale: 'en_US',
      alternates: getAlternates(EN_PLANTS_PATH),
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}${EN_HOME_PATH}` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Plant guides',
              item: `${siteUrl}${EN_PLANTS_PATH}`
            }
          ]
        },
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Houseplant watering guides',
          itemListElement: PLANTS_EN.map((plant, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: `${plant.name}: watering and care`,
            url: `${siteUrl}${enPlantPath(plant.slug)}`
          }))
        }
      ]
    })
    await writeFile(resolve(outputDirectory, 'en-plants.html'), page)
    sitemapEntries.push({
      path: EN_PLANTS_PATH,
      lastmod: EN_PLANTS_META.updated || buildDate,
      changefreq: 'monthly',
      priority: '0.9'
    })
  }

  for (const plant of PLANTS_EN) {
    const path = enPlantPath(plant.slug)
    const meta = EN_PLANT_META[plant.slug]
    if (!meta) throw new Error(`Нет EN-метаданных для растения «${plant.slug}»`)
    const headline = plant.h1 || `${plant.name}: watering and care`
    const structuredData = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}${EN_HOME_PATH}` },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Plant guides',
            item: `${siteUrl}${EN_PLANTS_PATH}`
          },
          { '@type': 'ListItem', position: 3, name: plant.name, item: `${siteUrl}${path}` }
        ]
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline,
        description: meta.description,
        inLanguage: 'en',
        datePublished: plant.published || plant.updated,
        dateModified: plant.updated,
        articleSection: 'Plant guides',
        image: [
          siteUrl + socialImagePath(path),
          ...(plant.image ? [`${siteUrl}${plant.image}`] : [])
        ],
        mainEntityOfPage: `${siteUrl}${path}`,
        author: { '@type': 'Person', name: 'Ivan Nikitin' },
        publisher: { '@type': 'Organization', name: 'Watered', url: `${siteUrl}/` }
      }
    ]
    if (plant.faq?.length) structuredData.push(buildFaqPage(plant.faq))

    const page = setPageMetadata(renderPage(path), {
      title: meta.title,
      description: meta.description,
      canonical: `${siteUrl}${path}`,
      indexable: true,
      lang: 'en',
      ogLocale: 'en_US',
      alternates: getAlternates(path),
      ogType: 'article',
      articlePublishedTime: isoDateTime(plant.published || plant.updated),
      articleModifiedTime: isoDateTime(plant.updated),
      articleSection: 'Plant guides',
      structuredData
    })
    await writeFile(resolve(outputDirectory, `en-plants-${plant.slug}.html`), page)
    sitemapEntries.push({ path, lastmod: plant.updated, changefreq: 'monthly', priority: '0.8' })
  }

  {
    const page = setPageMetadata(renderPage(EN_CARE_PATH), {
      title: EN_CARE_META.title,
      description: EN_CARE_META.description,
      canonical: `${siteUrl}${EN_CARE_PATH}`,
      indexable: true,
      lang: 'en',
      ogLocale: 'en_US',
      alternates: getAlternates(EN_CARE_PATH),
      structuredData: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}${EN_HOME_PATH}` },
            {
              '@type': 'ListItem',
              position: 2,
              name: 'Care guides',
              item: `${siteUrl}${EN_CARE_PATH}`
            }
          ]
        },
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Houseplant care guides',
          itemListElement: ARTICLES_EN.map((article, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: article.title,
            url: `${siteUrl}${enArticlePath(article.slug)}`
          }))
        },
        buildFaqPage(EN_CARE_INDEX_FAQ)
      ]
    })
    await writeFile(resolve(outputDirectory, 'en-care.html'), page)
    sitemapEntries.push({
      path: EN_CARE_PATH,
      lastmod: latestContentDate(ARTICLES_EN) || buildDate,
      changefreq: 'weekly',
      priority: '0.9'
    })
  }

  for (const article of ARTICLES_EN) {
    const path = enArticlePath(article.slug)
    const lastmod = article.updated || buildDate
    const meta = EN_ARTICLE_META[article.slug]
    if (!meta) throw new Error(`Нет EN-метаданных для статьи «${article.slug}»`)
    const structuredData = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}${EN_HOME_PATH}` },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Care guides',
            item: `${siteUrl}${EN_CARE_PATH}`
          },
          { '@type': 'ListItem', position: 3, name: article.title, item: `${siteUrl}${path}` }
        ]
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: article.title,
        description: article.description,
        inLanguage: 'en',
        datePublished: lastmod,
        dateModified: lastmod,
        image: [siteUrl + socialImagePath(path)],
        mainEntityOfPage: `${siteUrl}${path}`,
        author: { '@type': 'Person', name: 'Ivan Nikitin' },
        publisher: { '@type': 'Organization', name: 'Watered', url: `${siteUrl}/` }
      }
    ]
    if (article.faq?.length) structuredData.push(buildFaqPage(article.faq))

    const page = setPageMetadata(renderPage(path), {
      title: meta.title,
      description: meta.description,
      canonical: `${siteUrl}${path}`,
      indexable: true,
      lang: 'en',
      ogLocale: 'en_US',
      alternates: getAlternates(path),
      ogType: 'article',
      articlePublishedTime: isoDateTime(lastmod),
      articleModifiedTime: isoDateTime(lastmod),
      articleSection: 'Care guides',
      structuredData
    })
    await writeFile(resolve(outputDirectory, `en-care-${article.slug}.html`), page)
    sitemapEntries.push({ path, lastmod, changefreq: 'monthly', priority: '0.7' })
  }

  for (const [route, meta] of Object.entries(privateRoutes)) {
    const skeleton = buildPrivateSkeleton(
      PRIVATE_SKELETON_KIND[route] || 'list',
      route
    )
    const inlineSkeletonCss = minifyInlineCss(skeletonCss)
    const pageWithSkeleton = template
      .replace(
        '</head>',
        `  <style id="app-private-skeleton">${inlineSkeletonCss}</style>\n</head>`
      )
      .replace(
        '<div id="root"></div>',
        `<div id="root" data-skeleton="true">${skeleton}</div>`
      )
    const page = deferPrivatePageStyles(
      setPageMetadata(pageWithSkeleton, {
        title: meta.title,
        description: meta.description,
        canonical: `${siteUrl}/${route}`,
        indexable: false,
        omitCanonical: route === 'garden',
        omitOgUrl: route === 'garden',
        ogImage: meta.ogImage,
        ogImageAlt: meta.ogImageAlt
      })
    )
    await writeFile(resolve(outputDirectory, `${route}.html`), page)
  }

  await writeFile(
    resolve(outputDirectory, 'sitemap.xml'),
    buildSitemap(sitemapEntries),
    'utf8'
  )

  await renderCovers(outputDirectory, covers)
  await copyFile(resolve(root, 'htaccess'), resolve(outputDirectory, '.htaccess'))

  console.log(
    `✓ Пререндер готов: главная, ${sitemapEntries.length - 1} публичных страниц, ` +
    `${Object.keys(privateRoutes).length} закрытых разделов, sitemap на ${sitemapEntries.length} URL`
  )
} finally {
  await vite.close()
}
