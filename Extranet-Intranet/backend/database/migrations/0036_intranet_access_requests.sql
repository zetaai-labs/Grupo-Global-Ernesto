-- Intranet access requests (18 Dec 2026): a member (partner, client, supplier, investor) who chooses
-- the Intranet is no longer sent to the Extranet without a word. They can ask for Intranet access,
-- and an administrator approves it (choosing the staff role) or declines it.
-- previous_role: the account's role when it asked (kept for the record).
-- granted_role: the staff role given on approval.
CREATE TABLE IF NOT EXISTS intranet_access_requests (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  previous_role TEXT,
  granted_role TEXT,
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One open request per person.
CREATE UNIQUE INDEX IF NOT EXISTS uq_intranet_access_pending
  ON intranet_access_requests (user_id) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_intranet_access_status ON intranet_access_requests (status, created_at DESC);
