-- Investor spaces (client, 10 Dec 2026): the investor lists come in four large sectors
-- (Defense & Aerospace, Climate & Energy, Healthcare & Biotech, LatAm & Iberia). A fund can sit in
-- more than one space, so spaces is a list of sector codes from src/config/spaces.js.
-- Two more facts from the lists: the kind of investor (VC, family office…) and whether it is
-- actively investing. Both are fund facts, not personal data, so they are plain text for filtering.
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS spaces TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS fund_type VARCHAR(120);
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS activity VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_vault_prospects_spaces ON vault_prospects USING GIN (spaces);
