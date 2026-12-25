
export const EN_HOME_PATH = '/en'
export const EN_PLANTS_PATH = '/en/plants'
export const EN_CARE_PATH = '/en/care'

export function enPlantPath(slug) {
    return `${EN_PLANTS_PATH}/${slug}`
}

export function enArticlePath(slug) {
    return `${EN_CARE_PATH}/${slug}`
}

export const EN_PLANTS = [
    { slug: 'monstera', name: 'Monstera', intervalLabel: 'every 7–10 days' },
    { slug: 'ficus-benjamina', name: 'Ficus benjamina', intervalLabel: 'every 5–7 days' },
    { slug: 'sansevieria', name: 'Snake plant', intervalLabel: 'every 2–3 weeks' },
    { slug: 'spathiphyllum', name: 'Peace lily', intervalLabel: 'every 4–7 days' },
    { slug: 'zamioculcas', name: 'ZZ plant', intervalLabel: 'every 2–3 weeks' },
    { slug: 'chlorophytum', name: 'Spider plant', intervalLabel: 'every 3–7 days' },
    { slug: 'dracaena', name: 'Dracaena', intervalLabel: 'every 7–10 days' },
    { slug: 'begonia', name: 'Begonia', intervalLabel: 'every 3–5 days' },
    { slug: 'kalanchoe', name: 'Kalanchoe', intervalLabel: 'every 7–14 days' },
    {
        slug: 'orchid-phalaenopsis',
        name: 'Moth orchid',
        intervalLabel: 'every 5–7 days (by soaking)'
    }
]

export const EN_ARTICLES = [
    { slug: 'kak-ponyat-pora-polivat', title: "How to tell when it's time to water" },
    { slug: 'poliv-zimoy-i-letom', title: 'Watering in winter and summer' },
    { slug: 'pochemu-zhelteyut-listya', title: 'Why are leaves turning yellow' },
    { slug: 'kak-chasto-polivat', title: 'How often to water houseplants' },
    {
        slug: 'poliv-v-otpuske',
        title: "Plants without water while you're away: 5 ways"
    },
    { slug: 'peresadka-posle-pokupki', title: 'Repotting a plant after you buy it' },
    { slug: 'vlazhnost-vozduha', title: 'Air humidity for houseplants' },
    {
        slug: 'osveshchenie-dlya-rasteniy',
        title: 'Light for houseplants: how much do they need?'
    },
    { slug: 'letniy-uhod', title: 'Summer care for houseplants' },
    { slug: 'vesennyaya-obrabotka', title: 'Spring care for houseplants: where to start' },
    { slug: 'kak-vesti-dnevnik-uhoda', title: 'Keeping a plant care journal' },
    { slug: 'kak-chasto-polivat-hlorofitum', title: 'How often to water spider plant' },
    { slug: 'poliv-draceny-zimoy', title: 'Watering dracaena in winter' }
]

export const GUIDE_PLANTS = EN_PLANTS.slice(0, 5)
export const GUIDE_ARTICLES = EN_ARTICLES.slice(0, 3)

export const EN_FEATURES = [
    {
        number: '01',
        title: 'A schedule for every plant',
        description:
            'Set a watering interval and a time that suits you. All your schedules will be in one place.'
    },
    {
        number: '02',
        title: 'Calendar and reminders',
        description:
            'See what needs watering today and in the days ahead, and mark each watering as done.'
    },
    {
        number: '03',
        title: 'AI care advice',
        description:
            'Ask care questions and get practical guidance tailored to your plants.'
    }
]

export const EN_FAQ = [
    {
        question: 'How do I remember to water my houseplants?',
        answer:
            'Add a plant, set a watering interval, and turn on notifications. The calendar will show which plants need care and when.'
    },
    {
        question: 'Can I keep a schedule for different plants?',
        answer:
            'Yes. Every plant can have its own watering frequency, time, and reminder days.'
    },
    {
        question: "How do I know when to water a plant I'm not familiar with?",
        answer:
            "Ask Watered's AI assistant: it will suggest a rough care schedule that you can adjust to the conditions in your home."
    }
]
