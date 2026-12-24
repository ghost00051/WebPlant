import test from 'node:test'
import assert from 'node:assert/strict'
import {
    findAlternatePair,
    getAlternates,
    getAlternateForPath,
    getCounterpartPath,
    getLanguageForPath,
    isEnglishPath
} from './seoAlternates.js'

test('seoAlternates: пары RU↔EN покрывают главную, хабы, все растения и статьи', () => {
    assert.ok(findAlternatePair('/'), 'главная должна иметь пару')
    assert.equal(getAlternateForPath('/', 'en'), '/en')
    assert.equal(getAlternateForPath('/en', 'ru'), '/')
    assert.equal(getAlternateForPath('/plants', 'en'), '/en/plants')
    assert.equal(getAlternateForPath('/en/plants', 'ru'), '/plants')
    assert.equal(getAlternateForPath('/care', 'en'), '/en/care')
    assert.equal(getAlternateForPath('/plants/monstera', 'en'), '/en/plants/monstera')
    assert.equal(getAlternateForPath('/en/plants/monstera', 'ru'), '/plants/monstera')
    assert.equal(getAlternateForPath('/care/kak-chasto-polivat', 'en'), '/en/care/kak-chasto-polivat')
    assert.equal(getAlternateForPath('/en/care/kak-chasto-polivat', 'ru'), '/care/kak-chasto-polivat')
    assert.equal(getAlternateForPath('/login', 'en'), null)
    assert.equal(getAlternateForPath('/register', 'en'), null)
    assert.equal(getAlternateForPath('/some-unknown', 'en'), null)
})

test('seoAlternates: hreflang отдаёт ru/en/x-default и ведёт x-default на русскую', () => {
    const alts = getAlternates('/plants/dracaena')
    assert.deepEqual(alts.map(a => a.hreflang), ['ru', 'en', 'x-default'])
    assert.equal(alts[0].href, 'https://checktheplants.ru/plants/dracaena')
    assert.equal(alts[1].href, 'https://checktheplants.ru/en/plants/dracaena')
    assert.equal(alts[2].href, 'https://checktheplants.ru/plants/dracaena')
    const home = getAlternates('/en')
    assert.equal(home[0].href, 'https://checktheplants.ru/')
    assert.equal(home[1].href, 'https://checktheplants.ru/en')
    assert.equal(home[2].href, 'https://checktheplants.ru/')
    assert.deepEqual(getAlternates('/login'), [])
})

test('seoAlternates: определение языка и путь-двойник', () => {
    assert.equal(isEnglishPath('/en'), true)
    assert.equal(isEnglishPath('/en/plants/monstera'), true)
    assert.equal(isEnglishPath('/plants/monstera'), false)
    assert.equal(getLanguageForPath('/en/care'), 'en')
    assert.equal(getLanguageForPath('/care'), 'ru')
    assert.equal(getCounterpartPath('/plants/monstera'), '/en/plants/monstera')
    assert.equal(getCounterpartPath('/en/care/kak-chasto-polivat'), '/care/kak-chasto-polivat')
    assert.equal(getCounterpartPath('/en'), '/')
    assert.equal(getCounterpartPath('/'), '/en')
    assert.equal(getCounterpartPath('/login'), null)
})
