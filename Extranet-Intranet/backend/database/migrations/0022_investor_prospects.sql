-- Investor prospects (client, 3-4 Dec 2026): funds found by an outside matching service such as Gatsbie
-- that have not joined the platform. They live inside the Investor Vault, so only the Super Administrator
-- sees them. Fund facts are stored as plain text so they can be filtered; contact people, the ready-made
-- outreach email and notes are personal data and are encrypted with the vault key.

CREATE TABLE IF NOT EXISTS vault_prospects (
  prospect_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source             VARCHAR(60) NOT NULL DEFAULT 'MANUAL',
  firm_name          VARCHAR(255) NOT NULL,
  match_score        INTEGER CHECK (match_score BETWEEN 0 AND 100),
  quick_score        BOOLEAN NOT NULL DEFAULT false,
  verdict            VARCHAR(60),
  location           VARCHAR(255),
  website            VARCHAR(500),
  linkedin           VARCHAR(500),
  stages             TEXT,
  sectors            TEXT,
  ticket_text        VARCHAR(255),
  ticket_min_eur     NUMERIC(16, 2),
  ticket_max_eur     NUMERIC(16, 2),
  target_locations   TEXT,
  description        TEXT,
  thesis             TEXT,
  why_match          TEXT,
  evidence           TEXT,
  portfolio          TEXT,
  contact_count      INTEGER NOT NULL DEFAULT 0,
  encrypted_contacts TEXT,
  data_issues        JSONB NOT NULL DEFAULT '[]'::jsonb,
  stage              TEXT NOT NULL DEFAULT 'NOT_CONTACTED'
    CHECK (stage IN ('NOT_CONTACTED', 'CONTACTED', 'INTERESTED', 'NDA_SIGNED', 'IN_DEAL_ROOM', 'NOT_INTERESTED')),
  investor_id        UUID REFERENCES investors_vault(investor_id) ON DELETE SET NULL,
  created_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Importing the same list again updates the funds instead of adding them twice.
CREATE UNIQUE INDEX IF NOT EXISTS uq_vault_prospect_firm ON vault_prospects(source, lower(firm_name));
CREATE INDEX IF NOT EXISTS idx_vault_prospects_score ON vault_prospects(match_score DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS vault_prospect_notes (
  note_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id    UUID NOT NULL REFERENCES vault_prospects(prospect_id) ON DELETE CASCADE,
  encrypted_body TEXT NOT NULL,
  created_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vault_prospect_notes ON vault_prospect_notes(prospect_id, created_at);

-- Project facts for deal rooms, used to rank the best-fit investors for each project.
ALTER TABLE vault_deal_rooms ADD COLUMN IF NOT EXISTS target_amount_eur NUMERIC(16, 2);
ALTER TABLE vault_deal_rooms ADD COLUMN IF NOT EXISTS location VARCHAR(255);
ALTER TABLE vault_deal_rooms ADD COLUMN IF NOT EXISTS keywords TEXT;
