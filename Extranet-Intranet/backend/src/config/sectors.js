/**
 * Business sectors used by organisations, investors, deal rooms, prospects and matchmaking.
 * The client's Gatsbie categories (meeting, 8 Dec 2026) were added: Aerospace & Defence,
 * Climate & Energy, Healthcare / biology / ecology (the existing HEALTHCARE code), LATAM Iberia
 * and Family offices. Codes are stored in the database: never rename one, only add.
 */
export const SECTOR_NAMES = {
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

export const SECTORS = Object.keys(SECTOR_NAMES)
