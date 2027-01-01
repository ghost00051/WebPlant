import { resolve } from 'node:path'
import { loadRouting, resolveRequest } from './lib/routing.mjs'

const dist = resolve(import.meta.dirname, '..', 'dist')
const { rules, fileExists } = await loadRouting(dist)

const debugPath = process.argv[2]
if (debugPath) {
  console.log(`Правил разобрано: ${rules.length}\n`)
  for (const rule of rules) {
    const matches = new RegExp(rule.pattern).test(debugPath)
    console.log(`${matches ? '→' : ' '} ${rule.source}`)
    for (const condition of rule.conditions) {
      console.log(`      cond: ${condition}`)
    }
  }
  const result = resolveRequest(rules, debugPath, { fileExists })
  console.log(`\n${debugPath} → ${result.status} ${result.location ?? ''} (${result.description})`)
  process.exit(0)
}

const cases = [
  ['/login', 200, 'вход'],
  ['/register', 200, 'регистрация'],
  ['/home', 200, 'личный раздел'],
  ['/my-plants', 200, 'мои растения'],
  ['/notifications', 200, 'центр уведомлений'],
  ['/add-plant', 200, 'добавление растения'],
  ['/edit-profile', 200, 'настройки профиля'],
  ['/reset-password', 200, 'восстановление пароля'],
  ['/plants', 200, 'справочник растений'],
  ['/plants/monstera', 200, 'карточка растения'],
  ['/care', 200, 'список статей'],
  ['/care/poliv-zimoy-i-letom', 200, 'статья'],
  ['/robots.txt', 200, 'robots.txt'],
  ['/sitemap.xml', 200, 'sitemap.xml'],
  ['/og-image.png', 200, 'обложка для соцсетей'],
  ['/favicon.ico', 200, 'фавикон'],
  ['/icons/icon-512.png', 200, 'иконка PWA'],
  ['/manifest.json', 200, 'манифест'],
  ['/manifest-en.json', 200, 'английский манифест PWA'],
  ['/sw.js', 200, 'service worker'],
  ['/404.html', 200, 'страница 404'],

  ['/some-nonexistent-page-xyz', 404, 'несуществующая страница'],
  ['/htaccess', 404, 'файл конфигурации недоступен'],
  ['/package.json', 404, 'package.json недоступен'],
  ['/indes.css', 404, 'несуществующий CSS (раньше отдавал HTML)'],
  ['/plants/monstera/extra', 404, 'лишний сегмент пути'],
  ['/wp-admin', 404, 'сканерский адрес'],
  ['/foo/bar/baz', 404, 'глубокий несуществующий путь'],
  ['/index.html', 301, 'дубль главной перенаправляется'],

  ['/plants/unknown-plant', 404, 'неизвестный slug растения — честный 404'],
  ['/care/unknown-article', 404, 'неизвестный slug статьи — честный 404'],
  ['/plants/', 301, 'слэш в конце нормализуется 301 (canonical без слэша)'],
  ['/care/', 301, 'слэш в конце нормализуется 301'],
  ['/plants/monstera/', 301, 'слэш в конце карточки нормализуется 301'],
  ['/care/poliv-zimoy-i-letom/', 301, 'слэш в конце статьи нормализуется 301'],
  ['/login/', 301, 'слэш в конце закрытого раздела нормализуется 301'],
  ['/garden/AbCdEfGhIjKlMnOpQrSt', 200, 'публичный сад по токену'],
  ['/garden/AbCdEfGhIjKlMnOpQrSt1234', 200, 'публичный сад с длинным токеном'],
  ['/garden/AbCdEfGhIjKlMnOpQrSt/', 301, 'слэш в конце ссылки на сад нормализуется 301'],
  ['/garden/short', 404, 'слишком короткий токен сада'],
  ['/garden/' + 'a'.repeat(65), 404, 'слишком длинный токен сада'],
  ['/garden/abc/extra', 404, 'лишний сегмент в ссылке на сад'],
  ['/garden', 404, 'сад без токена не отдаётся'],
  ['/garden.html', 404, '.html-дубль сада не отдаётся'],
  ['/plants.html', 301, '.html-дубль справочника перенаправляется'],
  ['/care.html', 301, '.html-дубль раздела ухода перенаправляется'],
  ['/login.html', 301, '.html-дубль входа перенаправляется'],
  ['/plants-monstera.html', 301, '.html-дубль карточки растения перенаправляется'],
  ['/care-letniy-uhod.html', 301, '.html-дубль статьи перенаправляется'],
  ['/en', 200, 'английская главная'],
  ['/en/plants', 200, 'английский справочник'],
  ['/en/plants/monstera', 200, 'английская карточка монстеры'],
  ['/en/plants/dracaena', 200, 'английская карточка драцены'],
  ['/en/plants/sansevieria', 200, 'английская карточка сансевиерии'],
  ['/en/care', 200, 'английский хаб статей'],
  ['/en/care/kak-chasto-polivat', 200, 'английская статья'],
  ['/en/care/poliv-draceny-zimoy', 200, 'английская статья про драцену зимой'],
  ['/en/', 301, 'слэш в конце английской главной — 301'],
  ['/en/plants/', 301, 'слэш в конце английского справочника нормализуется 301'],
  ['/en/plants/monstera/', 301, 'слэш в конце английской карточки нормализуется 301'],
  ['/en/care/', 301, 'слэш в конце английского хаба — 301'],
  ['/en/care/kak-chasto-polivat/', 301, 'слэш в конце английской статьи — 301'],
  ['/en.html', 301, '.html-дубль английской главной перенаправляется'],
  ['/en-plants.html', 301, '.html-дубль английского справочника перенаправляется'],
  ['/en-plants-monstera.html', 301, '.html-дубль английской карточки перенаправляется'],
  ['/en-care.html', 301, '.html-дубль английского хаба перенаправляется'],
  ['/en-care-kak-chasto-polivat.html', 301, '.html-дубль английской статьи перенаправляется'],
  ['/en/plants/unknown-plant', 404, 'неизвестный slug английской карточки — 404'],
  ['/en/care/unknown-article', 404, 'неизвестный slug английской статьи — 404'],
  ['/en/unknown', 404, 'несуществующий английский путь — 404'],
  ['/en/unknown-page', 404, 'несуществующая английская страница — 404'],
  ['/404.html', 200, 'страница 404 отдаётся как файл'],
  ['/unknown-page.html', 404, 'чужой .html не отдаётся']
]

console.log('Проверка правил .htaccess\n')

const failures = []
for (const [path, expected, description] of cases) {
  const result = resolveRequest(rules, path, { fileExists })
  const pass = result.status === expected
  const label = `${path.padEnd(30)} → ${String(result.status).padEnd(3)}`
  console.log(`  ${pass ? '✓' : '✗'} ${label} (${description})`)
  if (!pass) {
    failures.push(`${path}: получен ${result.status}, ожидался ${expected}`)
  }
}

console.log('\nРедирект на канонический хост\n')
const redirectCases = [
  ['/', { host: 'www.checktheplants.ru' }, 301, 'www → без www'],
  ['/plants', { host: 'www.checktheplants.ru' }, 301, 'на внутренней странице'],
  ['/login', { host: 'www.checktheplants.ru' }, 301, 'на странице входа'],
  ['/robots.txt', { host: 'www.checktheplants.ru' }, 301, 'для robots.txt']
]

for (const [path, options, expected, description] of redirectCases) {
  const result = resolveRequest(rules, path, { ...options, fileExists })
  const pass = result.status === expected
  console.log(
    `  ${pass ? '✓' : '✗'} ${path.padEnd(30)} → ${result.status} ${result.location ?? ''} (${description})`
  )
  if (!pass) failures.push(`${path} [${JSON.stringify(options)}]: получен ${result.status}`)
}

console.log('\nОтсутствие ложных редиректов\n')
const falseRedirectCases = ['/', '/login', '/plants']
for (const path of falseRedirectCases) {
  const result = resolveRequest(rules, path, { fileExists, host: 'checktheplants.ru' })
  const pass = result.status !== 301
  console.log(`  ${pass ? '✓' : '✗'} ${path.padEnd(30)} → ${result.status} (редиректа нет)`)
  if (!pass) failures.push(`${path}: ложный редирект при каноническом хосте`)
}

const total = cases.length + redirectCases.length + falseRedirectCases.length
console.log('')
if (failures.length) {
  console.error(`✗ Провалено проверок: ${failures.length} из ${total}`)
  for (const failure of failures) console.error(`  ✗ ${failure}`)
  process.exit(1)
}
console.log(`✓ Все ${total} проверок маршрутизации пройдены`)
