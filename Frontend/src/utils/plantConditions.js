import { PLANTS } from '../data/plants.js'
import { PLANTS_EN } from '../data/plantsEn.js'
import { getUiLang, t } from '../i18n/ui.js'
import { normalizeSpecies, speciesKey } from './popularSpecies.js'

export const LIGHT_OPTIONS = Object.freeze([
    {
        id: 'sun',
        get label() { return t('Солнце', 'Sun') },
        get hint() { return t('Прямые лучи большую часть дня', 'Direct rays for most of the day') }
    },
    {
        id: 'partial',
        get label() { return t('Полутень', 'Partial shade') },
        get hint() { return t('Рассеянный свет или солнце утром', 'Indirect light or morning sun') }
    },
    {
        id: 'shade',
        get label() { return t('Тень', 'Shade') },
        get hint() { return t('Света мало, окно в глубине комнаты', 'Little light, a window deep in the room') }
    }
])

export const LIGHT_IDS = Object.freeze(LIGHT_OPTIONS.map(option => option.id))

const ROOM_SUGGESTION_PAIRS = Object.freeze([
    ['Гостиная', 'Living room'],
    ['Спальня', 'Bedroom'],
    ['Кухня', 'Kitchen'],
    ['Кабинет', 'Study'],
    ['Ванная', 'Bathroom'],
    ['Балкон', 'Balcony'],
    ['Коридор', 'Hallway']
])

const ROOM_LABEL_EN = new Map(ROOM_SUGGESTION_PAIRS.map(([ru, en]) => [ru, en]))

const roomSuggestions = []
ROOM_SUGGESTION_PAIRS.forEach(([ru, en], index) => {
    Object.defineProperty(roomSuggestions, index, {
        enumerable: true,
        get() { return t(ru, en) }
    })
})
export const ROOM_SUGGESTIONS = Object.freeze(roomSuggestions)

const MAX_ROOM_LENGTH = 255
const MIN_INTERVAL_DAYS = 1
const MAX_INTERVAL_DAYS = 365
const DEFAULT_INTERVAL_DAYS = 7
const DASH_PATTERN = /[\u2010-\u2015\u2212]|[-–—]/

export function normalizeRoom(value) {
    if (typeof value !== 'string') return ''
    return value.trim().slice(0, MAX_ROOM_LENGTH)
}

export function normalizeLight(value) {
    if (typeof value !== 'string') return ''
    const normalized = value.trim().toLowerCase()
    const aliases = {
        sun: 'sun',
        sunny: 'sun',
        солнце: 'sun',
        'прямое солнце': 'sun',
        partial: 'partial',
        partial_shade: 'partial',
        полутень: 'partial',
        shade: 'shade',
        shadow: 'shade',
        тень: 'shade'
    }
    return aliases[normalized] ?? ''
}

export function lightLabel(value) {
    const id = normalizeLight(value)
    return LIGHT_OPTIONS.find(option => option.id === id)?.label ?? ''
}

export function lightHint(value) {
    const id = normalizeLight(value)
    return LIGHT_OPTIONS.find(option => option.id === id)?.hint ?? ''
}

export function lightFromPlant(plant) {
    if (!plant || typeof plant !== 'object') return ''
    return normalizeLight(plant.light) || normalizeLight(plant.metadata?.care_hints?.light)
}

export function roomFromPlant(plant) {
    if (!plant || typeof plant !== 'object') return ''
    const value = plant.location ?? plant.room ?? ''
    return normalizeRoom(value)
}

function roomDisplayLabel(value) {
    const room = normalizeRoom(value)
    if (!room) return ''
    if (getUiLang() === 'en') return ROOM_LABEL_EN.get(room) ?? room
    return room
}

export function conditionsSummary(room, light) {
    const roomLabel = roomDisplayLabel(room)
    const lightName = lightLabel(light)
    if (roomLabel && lightName) return `${roomLabel} · ${String(lightName).toLowerCase()}`
    return roomLabel || (lightName ? String(lightName).toLowerCase() : '')
}

export function buildConditionsMetadata(light, baseMetadata) {
    const base = baseMetadata && typeof baseMetadata === 'object' && !Array.isArray(baseMetadata)
        ? baseMetadata
        : {}
    const id = normalizeLight(light)
    if (!id) return base
    const careHints = base.care_hints && typeof base.care_hints === 'object' && !Array.isArray(base.care_hints)
        ? base.care_hints
        : {}
    return { ...base, care_hints: { ...careHints, light: id } }
}

export function clampIntervalDays(value) {
    const days = Math.round(Number(value))
    if (!Number.isFinite(days)) return DEFAULT_INTERVAL_DAYS
    return Math.min(MAX_INTERVAL_DAYS, Math.max(MIN_INTERVAL_DAYS, days))
}

export function parseGuideInterval(value) {
    if (typeof value === 'number') {
        return { min: clampIntervalDays(value), max: clampIntervalDays(value) }
    }
    if (typeof value !== 'string') return null
    const numbers = value
        .split(DASH_PATTERN)
        .flatMap(part => part.split(/\s+/))
        .map(part => Number(part.replace(',', '.')))
        .filter(number => Number.isFinite(number) && number > 0)
        .map(clampIntervalDays)
    if (!numbers.length) return null
    return { min: Math.min(...numbers), max: Math.max(...numbers) }
}

export function guideIntervalDays(plant) {
    const bounds = parseGuideInterval(plant?.intervalDays ?? plant?.interval_days)
    if (!bounds) return DEFAULT_INTERVAL_DAYS
    return bounds.max
}

function guideSpecies(plant) {
    return normalizeSpecies(plant?.latin) || normalizeSpecies(plant?.name)
}

const PLANTS_EN_BY_SLUG = new Map(PLANTS_EN.map(plant => [plant.slug, plant]))

function guideEntries() {
    const list = Array.isArray(PLANTS) ? PLANTS : []
    return list
        .filter(plant => plant && typeof plant.slug === 'string')
        .map(plant => {
            const en = PLANTS_EN_BY_SLUG.get(plant.slug) ?? null
            return {
                slug: plant.slug,
                name: normalizeSpecies(plant.name),
                latin: normalizeSpecies(plant.latin),
                species: guideSpecies(plant),
                intervalDays: guideIntervalDays(plant),
                intervalLabel: typeof plant.intervalLabel === 'string' ? plant.intervalLabel : '',
                lightLabel: typeof plant.light === 'string' ? plant.light : '',
                enName: normalizeSpecies(en?.name),
                enLatin: normalizeSpecies(en?.latin),
                enSpecies: normalizeSpecies(en?.latin) || normalizeSpecies(en?.name),
                enIntervalLabel: typeof en?.intervalLabel === 'string' ? en.intervalLabel : '',
                enLightLabel: typeof en?.light === 'string' ? en.light : ''
            }
        })
}

function localizeGuideEntry(entry) {
    if (getUiLang() !== 'en') {
        return {
            slug: entry.slug,
            name: entry.name,
            latin: entry.latin,
            species: entry.species,
            intervalDays: entry.intervalDays,
            intervalLabel: entry.intervalLabel,
            lightLabel: entry.lightLabel
        }
    }
    return {
        slug: entry.slug,
        name: entry.enName || entry.name,
        latin: entry.enLatin || entry.latin,
        species: entry.enSpecies || entry.species,
        intervalDays: entry.intervalDays,
        intervalLabel: entry.enIntervalLabel || entry.intervalLabel,
        lightLabel: entry.enLightLabel || entry.lightLabel
    }
}

export function guidePlants(limit) {
    const mapped = guideEntries().map(localizeGuideEntry)
    if (!Number.isInteger(limit) || limit <= 0) return mapped
    return mapped.slice(0, limit)
}

export function guidePlantBySlug(slug) {
    if (typeof slug !== 'string' || !slug.trim()) return null
    return guidePlants().find(plant => plant.slug === slug) ?? null
}

function readQueryValue(searchParams, key) {
    if (!searchParams || !key) return ''
    if (typeof searchParams.get === 'function') {
        const value = searchParams.get(key)
        return typeof value === 'string' ? value : ''
    }
    if (typeof searchParams === 'object' && typeof searchParams[key] === 'string') {
        return searchParams[key]
    }
    return ''
}

export function resolveAddPlantPrefill(searchParams) {
    const rawSpecies = readQueryValue(searchParams, 'species')
    const preset = guidePlantBySlug(rawSpecies)
    const rawName = normalizeSpecies(readQueryValue(searchParams, 'name'))
    const rawDays = Number(readQueryValue(searchParams, 'days') || readQueryValue(searchParams, 'interval'))
    const intervalDays = Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 365
        ? rawDays
        : (preset ? preset.intervalDays : null)

    return {
        slug: preset?.slug ?? '',
        matchedGuide: Boolean(preset),
        name: rawName || (preset ? preset.name : ''),
        species: preset ? preset.latin : normalizeSpecies(rawSpecies),
        intervalDays,
        room: normalizeRoom(readQueryValue(searchParams, 'room')),
        light: normalizeLight(readQueryValue(searchParams, 'light'))
    }
}

function normalizeMatchText(value) {
    return speciesKey(value)
        .replace(/[^a-zа-я0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function tokenStems(value) {
    return normalizeMatchText(value)
        .split(' ')
        .filter(token => token.length >= 4)
        .map(token => token.slice(0, Math.max(4, token.length - 2)))
}

const EN_GENERIC_WORDS = new Set(['plant', 'plants', 'flower', 'tree', 'green', 'indoor'])

function englishTokenStems(value) {
    return normalizeMatchText(value)
        .split(' ')
        .filter(token => token.length >= 4 && !EN_GENERIC_WORDS.has(token))
        .map(token => token.slice(0, Math.max(4, token.length - 2)))
}

export function matchGuidePlants(text, limit = 3) {
    const haystack = normalizeMatchText(text)
    if (!haystack) return []
    const max = Number.isInteger(limit) && limit > 0 ? limit : 3
    const matches = []
    const seen = new Set()
    const english = getUiLang() === 'en'

    for (const entry of guideEntries()) {
        const names = [entry.name]
        if (english && entry.enName && entry.enName !== entry.name) names.push(entry.enName)
        const nameKeys = names.map(normalizeMatchText).filter(Boolean)
        const latinKey = normalizeMatchText(entry.latin)
        const latinGenus = latinKey.split(' ')[0]
        const stemHit =
            tokenStems(entry.name).some(stem => haystack.includes(stem)) ||
            (english && entry.enName
                ? englishTokenStems(entry.enName).some(stem => haystack.includes(stem))
                : false)
        const hit =
            nameKeys.some(nameKey => haystack.includes(nameKey)) ||
            stemHit ||
            (latinKey && haystack.includes(latinKey)) ||
            (latinGenus.length > 3 && haystack.includes(latinGenus))
        if (!hit) continue
        const key = entry.slug
        if (seen.has(key)) continue
        seen.add(key)
        matches.push(localizeGuideEntry(entry))
        if (matches.length >= max) break
    }

    return matches
}

export function findGuidePlantBySpecies(species, plants) {
    const key = normalizeMatchText(species)
    if (!key) return null
    if (Array.isArray(plants) && plants.length) {
        return plants.find(plant =>
            normalizeMatchText(plant.latin) === key ||
            normalizeMatchText(plant.name) === key ||
            normalizeMatchText(plant.species) === key
        ) ?? null
    }
    const english = getUiLang() === 'en'
    const match = guideEntries().find(entry => {
        const keys = [
            normalizeMatchText(entry.latin),
            normalizeMatchText(entry.name),
            normalizeMatchText(entry.species)
        ]
        if (english) {
            keys.push(
                normalizeMatchText(entry.enName),
                normalizeMatchText(entry.enLatin),
                normalizeMatchText(entry.enSpecies)
            )
        }
        return keys.some(value => value && value === key)
    })
    return match ? localizeGuideEntry(match) : null
}
