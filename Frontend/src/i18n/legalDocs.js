import privacyRu from '../../document/PrivacyPolicy.pdf'
import privacyEn from '../../document/en/PrivacyPolicy.en.pdf'
import consentRu from '../../document/soglasieNaObrabotkuPD.pdf'
import consentEn from '../../document/en/PersonalDataConsent.en.pdf'
import termsRu from '../../document/UserAgreementTemplate.pdf'
import termsEn from '../../document/en/UserAgreement.en.pdf'

export const LEGAL_DOCS = {
  privacy: { ru: privacyRu, en: privacyEn },
  consent: { ru: consentRu, en: consentEn },
  terms: { ru: termsRu, en: termsEn },
}
