-- "Live" panel of the investor spaces (client, 10 Dec 2026, like the one in Gatsbie): what changed
-- in each space, newest first. One row per change to an investor prospect: a new investor, a new
-- activity line from a list, added to a space, outreach stage changed, details verified.
-- Only fund facts are kept here (activity text, stage, space). Contact people stay encrypted in
-- vault_prospects and never appear in this table. Deleting a prospect (GDPR) deletes its events.
CREATE TABLE IF NOT EXISTS vault_prospect_events (
  event_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id UUID NOT NULL REFERENCES vault_prospects(prospect_id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('NEW_INVESTOR', 'ACTIVITY', 'JOINED_SPACE', 'STAGE', 'VERIFIED')),
  space       TEXT,
  detail      VARCHAR(255),
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vault_prospect_events_time ON vault_prospect_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_vault_prospect_events_prospect ON vault_prospect_events(prospect_id);
