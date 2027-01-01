import { useEffect, useId, useRef, useState } from 'react'
import './RuStoreBadge.css'

function RuStoreBadge({ lang = 'ru', className = '' }) {
    const isEn = lang === 'en'
    const [open, setOpen] = useState(false)
    const wrapRef = useRef(null)
    const noteId = useId()

    useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
            if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false)
        }
        const onKeyDown = event => {
            if (event.key === 'Escape') {
                setOpen(false)
                const button = wrapRef.current?.querySelector('button')
                button?.blur()
            }
        }
        document.addEventListener('pointerdown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
            document.removeEventListener('pointerdown', onPointerDown)
            document.removeEventListener('keydown', onKeyDown)
        }
    }, [open])

    return (
        <span
            className={`ruStoreBadgeWrap ${className}`.trim()}
            ref={wrapRef}
            data-open={open ? 'true' : undefined}
        >
            <button
                type='button'
                className='ruStoreBadge'
                aria-label={
                    isEn
                        ? 'Download in RuStore — app in development'
                        : 'Скачать в RuStore — приложение в разработке'
                }
                aria-describedby={noteId}
                onClick={() => setOpen(value => !value)}
            >
                <span className='ruStoreBadgeIcon' aria-hidden='true'>
                    <svg viewBox='0 0 24 24' focusable='false'>
                        <path
                            d='M12 3.5v10.2m0 0 4-4m-4 4-4-4M5.5 16.5v2.2a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-2.2'
                            fill='none'
                            stroke='currentColor'
                            strokeWidth='2.2'
                            strokeLinecap='round'
                            strokeLinejoin='round'
                        />
                    </svg>
                </span>
                <span className='ruStoreBadgeText'>
                    <span className='ruStoreBadgeCaption'>
                        {isEn ? 'Download in' : 'Скачать в'}
                    </span>
                    <span className='ruStoreBadgeName'>RuStore</span>
                </span>
            </button>
            <span className='ruStoreBadgeNote' id={noteId} role='tooltip'>
                {isEn ? 'In development — coming soon' : 'В разработке — скоро в RuStore'}
            </span>
        </span>
    )
}

export default RuStoreBadge
