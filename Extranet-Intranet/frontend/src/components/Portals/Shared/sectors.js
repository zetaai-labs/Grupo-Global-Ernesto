// Business sectors (same codes as backend/src/config/sectors.js). Labels are English keys for t().
// Includes the client's Gasbit categories (meeting, 8 Dec 2026).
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
