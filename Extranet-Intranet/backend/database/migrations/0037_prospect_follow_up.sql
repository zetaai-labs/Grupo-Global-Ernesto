-- Investor follow-up (client, 18 Dec 2026): Ernesto tracks each fund from the Intranet with a priority,
-- the next step, a follow-up date, a meeting stage, and an "opted out" stage for anyone who asks not to be
-- contacted again (GDPR objection: recorded with its date and never contacted after that).

ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS priority TEXT CHECK (priority IN ('P1', 'P2', 'P3'));
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS next_step VARCHAR(500);
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS follow_up_on DATE;
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS opted_out_at TIMESTAMPTZ;

ALTER TABLE vault_prospects DROP CONSTRAINT IF EXISTS vault_prospects_stage_check;
ALTER TABLE vault_prospects ADD CONSTRAINT vault_prospects_stage_check CHECK (stage IN (
  'NOT_CONTACTED', 'CONTACTED', 'MEETING', 'INTERESTED', 'NDA_SIGNED', 'IN_DEAL_ROOM', 'NOT_INTERESTED', 'OPTED_OUT'
));

CREATE INDEX IF NOT EXISTS idx_vault_prospects_follow_up ON vault_prospects (follow_up_on) WHERE follow_up_on IS NOT NULL;
