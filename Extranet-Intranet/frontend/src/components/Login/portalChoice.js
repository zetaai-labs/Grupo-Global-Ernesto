// The choice made on the /access page: which side of the platform, and from which country or region.
// Kept in this browser only, so a returning visitor goes straight to sign-in.

const KEY = 'gg_portal_choice'

export const PORTALS = {
  intranet: {
    title: 'Intranet',
    audience: 'For Grupo Global employees',
    summary: 'Your daily workspace: calendar, files, team chat, HR and company tools.',
    regions: [
      ['SPAIN', 'Spain (headquarters)', 'ES'],
      ['EUROPE', 'Europe', 'EU'],
      ['INDIA', 'India', 'IN'],
      ['GLOBAL', 'Global', '🌐'],
    ],
    // Company accounts: Google Workspace, Microsoft 365, or the Grupo Global SSO.
    providers: ['sso', 'google', 'microsoft'],
  },
  extranet: {
    title: 'Extranet',
    audience: 'For partners, clients, suppliers, investors and members',
    summary: 'Deals, documents, events, investor rooms and your company profile.',
    regions: [
      ['SPAIN_EU', 'Spain / European Union', 'EU'],
      ['INDIA', 'India', 'IN'],
      ['UAE_DUBAI', 'UAE / Dubai', 'AE'],
      ['LATAM', 'Latin America', 'LA'],
      ['USA_CAN', 'United States & Canada', 'US'],
      ['MOROCCO', 'Morocco', 'MA'],
      ['AFRICA', 'Africa', 'AF'],
      ['GLOBAL', 'Other countries', '🌐'],
    ],
    providers: ['sso', 'google', 'microsoft', 'linkedin'],
  },
}

export function readPortalChoice() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || 'null')
    const portal = PORTALS[value?.workspace]
    if (!portal) return null
    const region = portal.regions.find(([code]) => code === value.region)
    return { workspace: value.workspace, region: region ? region[0] : null }
  } catch {
    return null
  }
}

export function savePortalChoice(workspace, region) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ workspace, region }))
  } catch {
    // Private mode: the choice simply is not remembered.
  }
}

export const regionLabel = (workspace, code) => PORTALS[workspace]?.regions.find(([value]) => value === code)?.[1] || ''
