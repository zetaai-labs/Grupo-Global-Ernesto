/**
 * Investor spaces (client, 10 Dec 2026): the four large sectors the investor lists are sorted into.
 * They reuse the sector codes in sectors.js, so a space and a sector always mean the same thing.
 * Codes are stored in the database: never rename one, only add.
 */
export const SPACE_NAMES = {
  AEROSPACE_DEFENCE: 'Defense & Aerospace',
  CLIMATE_ENERGY: 'Climate & Energy',
  HEALTHCARE: 'Healthcare & Biotech',
  LATAM_IBERIA: 'LatAm & Iberia',
}

export const INVESTOR_SPACES = Object.keys(SPACE_NAMES)
