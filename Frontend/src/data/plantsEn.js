import newGuides from './plants-new-en.json' with { type: 'json' }

import plantsEn1 from './en/plants-en-1.json' with { type: 'json' }
import plantsEn2 from './en/plants-en-2.json' with { type: 'json' }
import { EN_PLANTS_META } from './enSite.js'

export const EN_PLANTS_PATH = '/en/plants'
export const EN_PLANTS_UPDATED = EN_PLANTS_META.updated
export const EN_SECTION_META = EN_PLANTS_META

export const PLANTS_EN = [...plantsEn1, ...plantsEn2, ...newGuides]

export function getEnPlantBySlug(slug) {
  return PLANTS_EN.find(plant => plant.slug === slug) ?? null
}

export function enPlantPath(slug) {
  return `${EN_PLANTS_PATH}/${slug}`
}

export const EN_PLANT_META = Object.fromEntries(
  PLANTS_EN.map(plant => [
    plant.slug,
    { title: plant.metaTitle, description: plant.metaDescription }
  ])
)

export const EN_PLANT_NAV = PLANTS_EN.map(plant => ({
  slug: plant.slug,
  name: plant.name,
  latin: plant.latin,
  intervalLabel: plant.intervalLabel,
  light: plant.light
}))

