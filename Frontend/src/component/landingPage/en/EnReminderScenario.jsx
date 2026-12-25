import { useState } from 'react'
import { Link } from 'react-router-dom'
import { pluralizePlants } from './enDemoGardenData.js'

function EnReminderScenario({ dueLeft }) {
    const [remindersOn, setRemindersOn] = useState(false)
    const remaining = Math.max(0, Number(dueLeft) || 0)

    return (
        <div className='landingReminderScenario'>
            <div className='landingReminderHeading'>
                <span className='landingReminderIcon' aria-hidden='true'>
                    ☀
                </span>
                <p className='landingReminderTitle'>{remaining ? 'Watering due today' : 'All plants watered'}</p>
            </div>
            <p className='landingReminderText' aria-live='polite'>
                {remaining > 0
                    ? `The demo garden still has ${remaining} ${pluralizePlants(remaining)} waiting for water. Mark them as watered in the demo — and the day clears: Watered will immediately work out the next watering.`
                    : 'All the demo plants are watered. On a day like this, the Watered app shows when the next watering is due and reminds you ahead of time.'}
            </p>
            {remindersOn ? (
                <p className='landingReminderStatus' role='status'>
                    Reminders are on in the demo: the next watering is tomorrow at
                    9:00 AM. With an account, it arrives as a push notification or in
                    Telegram/MAX. <Link to='/register'>Create an account</Link>
                </p>
            ) : (
                <button
                    type='button'
                    className='landingReminderButton'
                    onClick={() => setRemindersOn(true)}
                >
                    Turn on reminders
                </button>
            )}
        </div>
    )
}

export default EnReminderScenario
