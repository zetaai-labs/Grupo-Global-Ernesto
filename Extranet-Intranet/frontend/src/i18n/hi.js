// Hindi dictionary (Technical Document 2.2 lists ES, EN, AR and HI). The English text is the key; missing keys fall back to English.
import hi1 from './hi.1'
import hi2 from './hi.2'
import hi3 from './hi.3'
import hi4 from './hi.4'
import { meetingHi } from './meeting'
import { accessHi } from './access'
import { intranetAccessHi } from './intranetaccess'
import { registerPopupHi } from './registerpopup'
import { qaFixesHi } from './qafixes'
import { prospectFollowUpHi } from './prospectfollowup'
import { pdfLibraryHi } from './pdflibrary'
import { courseAccessHi } from './courseaccess'
import { bookingsHi } from './bookings'
import { portfolioHi } from './portfolio'
import { recordingsHi } from './recordings'
import { signInsHi } from './signins'

export default { ...portfolioHi, ...bookingsHi, ...recordingsHi, ...signInsHi, ...courseAccessHi, ...pdfLibraryHi, ...qaFixesHi, ...hi1, ...hi2, ...hi3, ...hi4, ...meetingHi, ...accessHi, ...intranetAccessHi, ...registerPopupHi, ...prospectFollowUpHi }
