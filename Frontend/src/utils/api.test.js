import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ApiError,
  createMessengerLinkCode,
  getCareStreak,
  getMessengerChannels,
  isApiUnavailable,
  normalizeCareStreakPayload,
  normalizeChatAnswerPayload,
  normalizeGuestChatLang,
  normalizeMessengerChannelsPayload,
  safeExternalUrl,
  sendGuestChatMessage,
  unlinkMessenger,
  updateMessengerPreferences
} from './api.js'

function jsonResponse (body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
}

async function withFetchMock (handler, run) {
  const originalFetch = globalThis.fetch
  globalThis.fetch = handler
  try {
    return await run()
  } finally {
    globalThis.fetch = originalFetch
  }
}

async function expectApiError (promise, check) {
  await assert.rejects(promise, error => {
    assert.ok(error instanceof ApiError)
    assert.ok(error instanceof Error)
    check?.(error)
    return true
  })
}

test('getMessengerChannels: нормализует каналы и отбрасывает неизвестные', async () => {
  const calls = []

  await withFetchMock(url => {
    calls.push(String(url))
    return jsonResponse({
      channels: [
        {
          channel: 'telegram',
          title: 'Telegram',
          configured: true,
          botUsername: 'leyka_bot',
          botUrl: 'https://t.me/leyka_bot',
          linked: true,
          externalUsername: '@ivan',
          linkedAt: '2026-10-20T10:00:00.000Z',
          notificationsEnabled: false
        },
        { channel: 'max', configured: false },
        { channel: 'vk', configured: true }
      ],
      linkCodeTtlMinutes: 15
    })
  }, async () => {
    const data = await getMessengerChannels()

    assert.equal(data.channels.length, 2)
    assert.equal(data.linkCodeTtlMinutes, 15)

    const telegram = data.channels[0]
    assert.equal(telegram.channel, 'telegram')
    assert.equal(telegram.configured, true)
    assert.equal(telegram.linked, true)
    assert.equal(telegram.externalUsername, '@ivan')
    assert.equal(telegram.notificationsEnabled, false)
    assert.equal(telegram.botUsername, 'leyka_bot')

    const max = data.channels[1]
    assert.equal(max.channel, 'max')
    assert.equal(max.title, 'MAX')
    assert.equal(max.configured, false)
    assert.equal(max.linked, false)
    assert.equal(max.notificationsEnabled, true)
  })

  assert.equal(calls.length, 1)
  assert.match(calls[0], /\/bots$/)
})

test('getMessengerChannels: 404 отдаёт понятную ошибку недоступности', async () => {
  await withFetchMock(
    () => new Response('Not found', { status: 404 }),
    async () => {
      await expectApiError(getMessengerChannels(), error => {
        assert.equal(error.status, 404)
        assert.equal(isApiUnavailable(error), true)
        assert.match(error.message, /недоступн/i)
      })
    }
  )
})

test('getMessengerChannels: 503 с сообщением сервера сохраняет текст', async () => {
  await withFetchMock(
    () => jsonResponse({ message: 'Канал не настроен на сервере' }, 503),
    async () => {
      await expectApiError(getMessengerChannels(), error => {
        assert.equal(error.status, 503)
        assert.equal(error.message, 'Канал не настроен на сервере')
        assert.equal(isApiUnavailable(error), true)
      })
    }
  )
})

test('getMessengerChannels: сетевая ошибка не ломает страницу', async () => {
  await withFetchMock(
    () => Promise.reject(new TypeError('Failed to fetch')),
    async () => {
      await expectApiError(getMessengerChannels(), error => {
        assert.equal(error.code, 'network')
        assert.equal(isApiUnavailable(error), true)
        assert.match(error.message, /связаться с сервером/i)
      })
    }
  )
})

test('getMessengerChannels: таймаут превращается в дружелюбную ошибку', async () => {
  await withFetchMock(
    (url, options = {}) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(jsonResponse({ channels: [] })), 500)
        options.signal?.addEventListener('abort', () => {
          clearTimeout(timer)
          const error = new Error('Aborted')
          error.name = 'AbortError'
          reject(error)
        })
      }),
    async () => {
      await expectApiError(getMessengerChannels({ timeoutMs: 20 }), error => {
        assert.equal(error.code, 'timeout')
        assert.match(error.message, /не ответил вовремя/i)
      })
    }
  )
})

test('getMessengerChannels: некорректный ответ помечается invalid-response', async () => {
  await withFetchMock(() => jsonResponse({ ok: true }), async () => {
    await expectApiError(getMessengerChannels(), error => {
      assert.equal(error.code, 'invalid-response')
    })
  })
})

test('createMessengerLinkCode: отправляет канал и возвращает диплинк с кодом', async () => {
  let capturedUrl = ''
  let capturedOptions = null

  await withFetchMock((url, options) => {
    capturedUrl = String(url)
    capturedOptions = options
    return jsonResponse({
      channel: 'telegram',
      code: 'AB12CD34',
      deepLink: 'https://t.me/leyka_bot?start=AB12CD34',
      botUsername: 'leyka_bot',
      expiresAt: '2026-10-25T12:15:00.000Z'
    })
  }, async () => {
    const data = await createMessengerLinkCode('telegram')

    assert.equal(data.channel, 'telegram')
    assert.equal(data.code, 'AB12CD34')
    assert.equal(data.deepLink, 'https://t.me/leyka_bot?start=AB12CD34')
    assert.equal(data.botUsername, 'leyka_bot')
    assert.match(data.expiresAt, /^2026-10-25/)
  })

  assert.match(capturedUrl, /\/bots\/link-code$/)
  assert.equal(capturedOptions.method, 'POST')
  assert.equal(capturedOptions.credentials, 'include')
  assert.deepEqual(JSON.parse(capturedOptions.body), { channel: 'telegram' })
})

test('createMessengerLinkCode: отклоняет небезопасную ссылку и неизвестный канал', async () => {
  await withFetchMock(
    () => jsonResponse({
      channel: 'max',
      code: 'ABC',
      deepLink: 'javascript:alert(1)'
    }),
    async () => {
      await expectApiError(createMessengerLinkCode('max'), error => {
        assert.equal(error.code, 'invalid-response')
        assert.match(error.message, /код подключения/i)
      })
    }
  )

  await expectApiError(createMessengerLinkCode('vk'), error => {
    assert.equal(error.code, 'invalid-channel')
  })
})

test('unlinkMessenger: отвязывает канал и возвращает статус', async () => {
  let capturedUrl = ''
  let capturedOptions = null

  await withFetchMock((url, options) => {
    capturedUrl = String(url)
    capturedOptions = options
    return jsonResponse({ channel: 'max', linked: false })
  }, async () => {
    const data = await unlinkMessenger('max')
    assert.deepEqual(data, { channel: 'max', linked: false })
  })

  assert.match(capturedUrl, /\/bots\/unlink$/)
  assert.equal(capturedOptions.method, 'POST')
  assert.deepEqual(JSON.parse(capturedOptions.body), { channel: 'max' })
})

test('updateMessengerPreferences: отправляет тумблер напоминаний', async () => {
  let capturedOptions = null

  await withFetchMock((url, options) => {
    capturedOptions = options
    return jsonResponse({ channel: 'telegram', notificationsEnabled: false })
  }, async () => {
    const data = await updateMessengerPreferences('telegram', false)
    assert.deepEqual(data, { channel: 'telegram', notificationsEnabled: false })
  })

  assert.equal(capturedOptions.method, 'PATCH')
  assert.deepEqual(JSON.parse(capturedOptions.body), {
    channel: 'telegram',
    notificationsEnabled: false
  })
})

test('getCareStreak: нормализует серию, неделю и итоги', async () => {
  await withFetchMock(() => jsonResponse({
    current: 4,
    best: 9,
    lastWateredAt: '2026-10-24T08:00:00.000Z',
    week: {
      wateredOnTime: 3,
      wateredLate: 1,
      skipped: 0,
      scheduled: 4,
      photos: 2,
      careActions: 5,
      startDate: '2026-10-19',
      days: [
        { date: '2026-10-19', status: 'on_time' },
        { date: null },
        { date: '2026-10-20', status: 'late' }
      ]
    },
    latestRecap: {
      id: 42,
      title: '🌿 Итоги недели',
      body: 'Отличная неделя',
      createdAt: '2026-10-19T16:00:00.000Z',
      payload: { stats: { photos: 2 } }
    },
    updatedAt: '2026-10-25T09:00:00.000Z'
  }), async () => {
    const streak = await getCareStreak()

    assert.equal(streak.current, 4)
    assert.equal(streak.best, 9)
    assert.equal(streak.week.wateredOnTime, 3)
    assert.equal(streak.week.wateredLate, 1)
    assert.equal(streak.week.photos, 2)
    assert.equal(streak.week.days.length, 2)
    assert.deepEqual(streak.week.days[0], { date: '2026-10-19', status: 'on_time' })
    assert.equal(streak.latestRecap.id, 42)
    assert.equal(streak.latestRecap.body, 'Отличная неделя')
    assert.deepEqual(streak.latestRecap.payload.stats, { photos: 2 })
  })
})

test('normalizeCareStreakPayload: пустые значения превращаются в нули и null', () => {
  const streak = normalizeCareStreakPayload({ current: '3', best: -1, week: null })

  assert.equal(streak.current, 3)
  assert.equal(streak.best, 0)
  assert.equal(streak.lastWateredAt, null)
  assert.equal(streak.latestRecap, null)
  assert.deepEqual(streak.week, {
    wateredOnTime: 0,
    wateredLate: 0,
    skipped: 0,
    scheduled: 0,
    photos: 0,
    careActions: 0,
    startDate: null,
    days: []
  })
})

test('normalizeCareStreakPayload: без объекта кидает понятную ошибку', () => {
  assert.throws(
    () => normalizeCareStreakPayload(null),
    error => error instanceof ApiError && error.code === 'invalid-response'
  )
})

test('safeExternalUrl: пропускает только http(s) ссылки', () => {
  assert.equal(safeExternalUrl('https://t.me/bot'), 'https://t.me/bot')
  assert.equal(safeExternalUrl(' http://example.com '), 'http://example.com')
  assert.equal(safeExternalUrl('javascript:alert(1)'), '')
  assert.equal(safeExternalUrl('data:text/html,hi'), '')
  assert.equal(safeExternalUrl(null), '')
})

test('normalizeMessengerChannelsPayload: добавляет отсутствующие каналы', () => {
  const data = normalizeMessengerChannelsPayload({
    channels: [{ channel: 'telegram', configured: true }]
  })

  assert.equal(data.channels.length, 2)
  assert.equal(data.channels[0].channel, 'telegram')
  assert.equal(data.channels[1].channel, 'max')
  assert.equal(data.channels[1].configured, false)
  assert.equal(data.linkCodeTtlMinutes, 15)
})

test('normalizeChatAnswerPayload: возвращает текст, сессию и признаки деградации', () => {
  const answer = normalizeChatAnswerPayload({
    text: '  Поливайте монстеру раз в 7–10 дней.  ',
    sessionId: '11111111-1111-4111-8111-111111111111',
    usage: { input_tokens: 12, output_tokens: 30 },
    local: true
  })

  assert.equal(answer.text, 'Поливайте монстеру раз в 7–10 дней.')
  assert.equal(answer.sessionId, '11111111-1111-4111-8111-111111111111')
  assert.deepEqual(answer.usage, { input_tokens: 12, output_tokens: 30 })
  assert.equal(answer.local, true)
  assert.equal(answer.degraded, false)
})

test('normalizeChatAnswerPayload: без текста и с мусором — понятная ошибка', () => {
  assert.throws(
    () => normalizeChatAnswerPayload(null),
    error => error instanceof ApiError && error.code === 'invalid-response'
  )
  assert.throws(
    () => normalizeChatAnswerPayload({ text: '   ' }),
    error => error instanceof ApiError && error.code === 'invalid-response'
  )

  const answer = normalizeChatAnswerPayload({ text: 'Ответ', sessionId: 's1' })
  assert.equal(answer.sessionId, null)
  assert.equal(answer.degraded, false)
})

test('sendGuestChatMessage: постит вопрос в гостевой чат и передаёт sessionId', async () => {
  let capturedUrl = ''
  let capturedOptions = null

  await withFetchMock((url, options) => {
    capturedUrl = String(url)
    capturedOptions = options
    return jsonResponse({
      text: 'Судя по описанию, растению не хватает света.',
      sessionId: '33333333-3333-4333-8333-333333333333',
      usage: null
    })
  }, async () => {
    const answer = await sendGuestChatMessage({
      message: '  Почему желтеют листья?  ',
      sessionId: '22222222-2222-4222-8222-222222222222'
    })

    assert.equal(answer.text, 'Судя по описанию, растению не хватает света.')
    assert.equal(answer.sessionId, '33333333-3333-4333-8333-333333333333')
  })

  assert.match(capturedUrl, /\/chat\/chat$/)
  assert.equal(capturedOptions.method, 'POST')
  assert.equal(capturedOptions.credentials, 'include')
  assert.deepEqual(JSON.parse(capturedOptions.body), {
    message: 'Почему желтеют листья?',
    sessionId: '22222222-2222-4222-8222-222222222222'
  })
})

test('sendGuestChatMessage: пустой и слишком длинный вопрос не уходят на сервер', async () => {
  let calls = 0
  await withFetchMock(() => {
    calls += 1
    return jsonResponse({ text: 'ok' })
  }, async () => {
    await expectApiError(sendGuestChatMessage({ message: '   ' }), error => {
      assert.equal(error.code, 'empty-message')
      assert.equal(error.status, 400)
    })
    await expectApiError(sendGuestChatMessage({ message: 'а'.repeat(1001) }), error => {
      assert.equal(error.code, 'message-too-long')
      assert.equal(error.status, 400)
    })
  })
  assert.equal(calls, 0)
})

test('sendGuestChatMessage: 429 и 503 приходят как ApiError с сообщением сервера', async () => {
  await withFetchMock(
    () => jsonResponse({ message: 'На сегодня лимит сообщений исчерпан.' }, 429),
    async () => {
      await expectApiError(sendGuestChatMessage({ message: 'Полив?' }), error => {
        assert.equal(error.status, 429)
        assert.match(error.message, /лимит/)
      })
    }
  )

  await withFetchMock(
    () => jsonResponse({ message: 'Сервис временно недоступен.' }, 503),
    async () => {
      await expectApiError(sendGuestChatMessage({ message: 'Полив?' }), error => {
        assert.equal(error.status, 503)
      })
    }
  )
})

test('normalizeGuestChatLang: особым случаем является только en, остальное — русский путь', () => {
  assert.equal(normalizeGuestChatLang('en'), 'en')
  assert.equal(normalizeGuestChatLang(' EN '), 'en')
  assert.equal(normalizeGuestChatLang('ru'), '')
  assert.equal(normalizeGuestChatLang('de'), '')
  assert.equal(normalizeGuestChatLang(undefined), '')
  assert.equal(normalizeGuestChatLang(null), '')
})

test('sendGuestChatMessage: lang=en передаётся в теле запроса, ru/неизвестный — не передаётся', async () => {
  let capturedBody = null
  let capturedUrl = ''

  await withFetchMock((url, options) => {
    capturedUrl = String(url)
    capturedBody = JSON.parse(options.body)
    return jsonResponse({
      text: 'Water it when the top 3–4 cm of soil is dry.',
      sessionId: '33333333-3333-4333-8333-333333333333'
    })
  }, async () => {
    const answer = await sendGuestChatMessage({
      message: '  How often should I water?  ',
      lang: 'en'
    })
    assert.match(answer.text, /Water it/)
  })

  assert.match(capturedUrl, /\/chat\/chat$/)
  assert.deepEqual(capturedBody, {
    message: 'How often should I water?',
    lang: 'en'
  })

  let ruBody = null
  await withFetchMock((url, options) => {
    ruBody = JSON.parse(options.body)
    return jsonResponse({ text: 'Поливайте по мере просыхания.' })
  }, async () => {
    await sendGuestChatMessage({ message: 'Полив?', lang: 'ru' })
  })
  assert.deepEqual(ruBody, { message: 'Полив?' })
})

test('sendGuestChatMessage: при lang=en ошибки валидации и ответа — на английском', async () => {
  let calls = 0
  await withFetchMock(() => {
    calls += 1
    return jsonResponse({ text: 'ok' })
  }, async () => {
    await expectApiError(sendGuestChatMessage({ message: '   ', lang: 'en' }), error => {
      assert.equal(error.code, 'empty-message')
      assert.match(error.message, /Write a question/)
    })
    await expectApiError(sendGuestChatMessage({ message: 'a'.repeat(1001), lang: 'en' }), error => {
      assert.equal(error.code, 'message-too-long')
      assert.match(error.message, /too long/i)
    })
  })
  assert.equal(calls, 0)

  assert.throws(
    () => normalizeChatAnswerPayload({ text: '   ' }, { lang: 'en' }),
    error => error.code === 'invalid-response' && /Alice did not return an answer/.test(error.message)
  )
  assert.throws(
    () => normalizeChatAnswerPayload(null, { lang: 'en' }),
    error => error.code === 'invalid-response' && /invalid AI assistant response/.test(error.message)
  )
})
