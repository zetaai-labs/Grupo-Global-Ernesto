/**
 * The support mailbox, from SUPPORT_EMAIL. No built-in default: an address on a domain the client does not own
 * would send members' messages (with their personal data) to a stranger. Empty means "not set yet": screens hide
 * the address and requests stay inside the platform (tickets and notifications).
 */
export const supportEmail = () => String(process.env.SUPPORT_EMAIL || '').trim()

/** Where privacy (GDPR) requests go: PRIVACY_CONTACT_EMAIL, else the support mailbox, else none. */
export const privacyEmail = () => String(process.env.PRIVACY_CONTACT_EMAIL || '').trim() || supportEmail()
