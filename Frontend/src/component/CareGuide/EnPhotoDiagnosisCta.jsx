import { Link } from 'react-router-dom'
import './PhotoDiagnosisCta.css'

function EnPhotoDiagnosisCta() {
    return (
        <section className='photoDiagnosis' aria-labelledby='photoDiagnosisTitle'>
            <div className='photoDiagnosisBody'>
                <h2 className='photoDiagnosisTitle' id='photoDiagnosisTitle'>Check your plant from a photo</h2>
                <p className='photoDiagnosisLead'>
                    Yellowing leaves rarely have a single cause: overwatering, too little light,
                    hard water and pests can all look much the same. Send a photo to the Watered
                    AI assistant — it will look at the leaves, stems and soil and tell you
                    where to start.
                </p>
                <ol className='photoDiagnosisSteps'>
                    <li>Photograph the whole plant in daylight.</li>
                    <li>Take separate close-ups of the yellowing leaves and the soil around the roots.</li>
                    <li>Attach the photos in the chat and ask a follow-up question.</li>
                </ol>
            </div>
            <div className='photoDiagnosisActions'>
                <Link className='photoDiagnosisPrimary' to='/register'>
                    Check it from a photo
                </Link>
                <p className='photoDiagnosisNote'>
                    Photo diagnosis is available with a free account: the chat with the AI
                    assistant opens as soon as you sign up.
                </p>
                <Link className='photoDiagnosisSecondary' to='/en/plants'>
                    First, confirm the plant species
                </Link>
            </div>
        </section>
    )
}

export default EnPhotoDiagnosisCta
