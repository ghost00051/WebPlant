
import articlesEn1 from './en/articles-en-1.json' with { type: 'json' }
import articlesEn2 from './en/articles-en-2.json' with { type: 'json' }

export const ARTICLES_EN = [...articlesEn1, ...articlesEn2]

export function getEnArticleBySlug(slug) {
  return ARTICLES_EN.find(article => article.slug === slug) ?? null
}

export const EN_ARTICLE_META = Object.fromEntries(
  ARTICLES_EN.map(article => [
    article.slug,
    { title: article.metaTitle, description: article.metaDescription }
  ])
)

export const EN_ARTICLE_NAV = ARTICLES_EN.map(article => ({
  slug: article.slug,
  title: article.title,
  description: article.description
}))

