
export const DEMO_GARDEN_PLANTS = [
    {
        id: 'monstera',
        name: 'Monstera',
        glyph: '✳',
        note: 'Water today',
        dueToday: true
    },
    {
        id: 'ficus',
        name: 'Ficus benjamina',
        glyph: '❋',
        note: 'Water today',
        dueToday: true,
        light: true
    },
    {
        id: 'sansevieria',
        name: 'Snake plant',
        glyph: '⌁',
        note: 'Water in 2 days',
        dueToday: false
    }
]

export const DEMO_GARDEN_NEXT_PLANT = 'Ficus benjamina'
export const DEMO_GARDEN_BASE_STREAK = 2

export function countDemoDueToday(wateredIds) {
    return DEMO_GARDEN_PLANTS.filter(
        plant => plant.dueToday && !wateredIds?.[plant.id]
    ).length
}

export function countDemoWatered(wateredIds) {
    return DEMO_GARDEN_PLANTS.filter(plant => wateredIds?.[plant.id]).length
}

export function getLastWateredPlant(wateredIds) {
    const watered = Object.keys(wateredIds ?? {}).filter(id => wateredIds[id])
    const lastId = watered[watered.length - 1]
    return DEMO_GARDEN_PLANTS.find(plant => plant.id === lastId) ?? null
}

export function pluralizeDays(count) {
    const value = Math.abs(Number(count)) || 0
    return value === 1 ? 'day' : 'days'
}

export function pluralizePlants(count) {
    const value = Math.abs(Number(count)) || 0
    return value === 1 ? 'plant' : 'plants'
}
