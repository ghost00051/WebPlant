import { useState } from 'react'
import { PRODUCT_SUGGESTIONS } from '../../utils/careActionForm.js'
import { t } from '../../i18n/ui.js'

const EN_CARE_TITLES = {
  fertilize: 'Feeding',
  spray: 'Spraying',
  leaf_clean: 'Leaf wiping',
  rotate: 'Rotate toward light',
  pest_check: 'Pest check',
  humidity_support: 'Air humidity'
}

function CareTaskCard ({ item, busy, onMark, onOpenSheet }) {
  const [product, setProduct] = useState('')
  const [dose, setDose] = useState('')
  const [formOpen, setFormOpen] = useState(false)

  const needsProduct = item.action_code === 'fertilize'
  const plantName = item.plant_name || t('Растение', 'Plant')
  const title = t(
    item.title || 'Уход',
    EN_CARE_TITLES[item.action_code] ?? item.title ?? 'Care'
  )

  const submit = event => {
    if (event) event.preventDefault()
    if (busy) return
    if (needsProduct && !product.trim()) return
    onMark(item, { product, dose })
  }

  return (
    <li className='careTaskCard'>
      <div className='careTaskMain'>
        <p className='careTaskTitle'>{title}</p>
        <p className='careTaskMeta'>{plantName} · {t('сегодня', 'today')}</p>
      </div>

      <div className='careTaskActions'>
        <button
          type='button'
          className='careTaskSheetButton'
          onClick={() => onOpenSheet(item)}
          aria-label={t(
            `Все задачи на сегодня: «${plantName}»`,
            `All tasks for today: “${plantName}”`
          )}
        >
          {t('Уход', 'Care')}
        </button>

        {needsProduct && formOpen ? (
          <form className='careTaskForm' onSubmit={submit}>
            <label className='careTaskField'>
              {t('Чем подкармливали', 'What did you feed it with')}
              <input
                type='text'
                value={product}
                maxLength={160}
                onChange={event => setProduct(event.target.value)}
                placeholder={t('Например, Покон', 'For example, Pokon')}
                disabled={busy}
              />
            </label>
            <div className='careTaskChips' role='group' aria-label={t('Популярные средства', 'Popular products')}>
              {PRODUCT_SUGGESTIONS.map(name => (
                <button
                  key={name}
                  type='button'
                  className={product === name ? 'is-active' : ''}
                  onClick={() => setProduct(name)}
                  disabled={busy}
                >
                  {name}
                </button>
              ))}
            </div>
            <label className='careTaskField'>
              {t('Дозировка', 'Dosage')}
              <input
                type='text'
                value={dose}
                maxLength={120}
                onChange={event => setDose(event.target.value)}
                placeholder={t('Например, 1 колпачок на 1 л', 'For example, 1 cap per 1 L')}
                disabled={busy}
              />
            </label>
            <div className='careTaskFormActions'>
              <button
                type='button'
                className='careTaskCancel'
                onClick={() => setFormOpen(false)}
                disabled={busy}
              >
                {t('Отмена', 'Cancel')}
              </button>
              <button
                type='submit'
                className='careTaskMark'
                disabled={busy || !product.trim()}
                aria-busy={busy || undefined}
              >
                {busy ? t('Сохраняем…', 'Saving…') : t('Отметить', 'Mark as done')}
              </button>
            </div>
          </form>
        ) : (
          <button
            type='button'
            className='careTaskMark'
            onClick={needsProduct ? () => setFormOpen(true) : submit}
            disabled={busy}
            aria-busy={busy || undefined}
            aria-label={
              needsProduct
                ? t(
                    `Записать подкормку: «${plantName}»`,
                    `Log feeding: “${plantName}”`
                  )
                : t(
                    `Отметить «${title}»: «${plantName}»`,
                    `Mark “${title}” done: “${plantName}”`
                  )
            }
          >
            {busy ? t('Отмечаем…', 'Marking…') : t('Отметить', 'Mark as done')}
          </button>
        )}
      </div>
    </li>
  )
}

export default CareTaskCard
