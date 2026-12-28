import { getLanguage } from '../../../../../i18n'
import { downloadFromApi } from '../../../../../utils/download'

/** Downloads the one-page PDF of a company profile in the reader's language. */
export function downloadProfilePdf(profile, own = false) {
  const url = own ? '/organizations/me/profile/pdf' : `/organizations/${profile.org_id}/profile/pdf`
  return downloadFromApi(`${url}?lang=${getLanguage()}`, `${profile.legal_name} - profile.pdf`)
}
