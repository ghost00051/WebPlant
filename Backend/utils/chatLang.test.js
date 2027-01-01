import test from 'node:test'
import assert from 'node:assert/strict'

import { chatLangFromRequest, normalizeChatLang } from './chatLang.js'

test('normalizeChatLang: особый случай только en, всё остальное — ru', () => {
    assert.equal(normalizeChatLang('en'), 'en')
    assert.equal(normalizeChatLang('EN'), 'en')
    assert.equal(normalizeChatLang('  En  '), 'en')
    assert.equal(normalizeChatLang('ru'), 'ru')
    assert.equal(normalizeChatLang('de'), 'ru')
    assert.equal(normalizeChatLang(''), 'ru')
    assert.equal(normalizeChatLang(null), 'ru')
    assert.equal(normalizeChatLang(undefined), 'ru')
    assert.equal(normalizeChatLang(123), 'ru')
    assert.equal(normalizeChatLang({}), 'ru')
})

test('chatLangFromRequest: читает lang из тела запроса и по умолчанию даёт ru', () => {
    assert.equal(chatLangFromRequest({ body: { lang: 'en' } }), 'en')
    assert.equal(chatLangFromRequest({ body: { lang: 'ru' } }), 'ru')
    assert.equal(chatLangFromRequest({ body: {} }), 'ru')
    assert.equal(chatLangFromRequest({}), 'ru')
    assert.equal(chatLangFromRequest(undefined), 'ru')
})

test('chatLangFromRequest: для /chat/photo понимает query и заголовок X-Chat-Lang', () => {
    assert.equal(chatLangFromRequest({ body: {}, query: { lang: 'en' } }), 'en')
    assert.equal(chatLangFromRequest({ body: {}, headers: { 'x-chat-lang': 'en' } }), 'en')
    assert.equal(chatLangFromRequest({ get: name => name === 'x-chat-lang' ? 'EN' : undefined }), 'en')
    assert.equal(chatLangFromRequest({ body: { lang: 'ru' }, query: { lang: 'en' } }), 'en')
    assert.equal(chatLangFromRequest({ body: {}, query: { lang: 'de' } }), 'ru')
    assert.equal(chatLangFromRequest({ get: () => undefined }), 'ru')
})
