// Business sectors (same codes as backend/src/config/sectors.js). Labels are English keys for t().
// Includes the client's Gatsbie categories (meeting, 8 Dec 2026).
export const SECTOR_LABELS = {
  FINTECH: 'Fintech',
  REAL_ESTATE: 'Real estate',
  HEALTHCARE: 'Healthcare, biology & ecology',
  CYBERSECURITY: 'Cybersecurity',
  CROSS_BORDER_TRADE: 'Cross-border trade',
  AEROSPACE_DEFENCE: 'Aerospace & defence',
  CLIMATE_ENERGY: 'Climate & energy',
  LATAM_IBERIA: 'LATAM Iberia',
  FAMILY_OFFICES: 'Family offices',
}

export const SECTOR_OPTIONS = Object.entries(SECTOR_LABELS)

// Investor spaces (client, 10 Dec 2026): the four large sectors the investor lists are sorted into.
// Same codes as backend/src/config/spaces.js.
export const SPACE_LABELS = {
  AEROSPACE_DEFENCE: 'Defense & Aerospace',
  CLIMATE_ENERGY: 'Climate & Energy',
  HEALTHCARE: 'Healthcare & Biotech',
  LATAM_IBERIA: 'LatAm & Iberia',
}

export const SPACE_OPTIONS = Object.entries(SPACE_LABELS)
