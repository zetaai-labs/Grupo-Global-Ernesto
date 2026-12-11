-- Grupo Global Gasbit module (client meeting, 8 Dec 2026): members enter Gasbit only through the
-- Intranet/Extranet. Grupo Global approves who may enter, and every entry is recorded.
CREATE TABLE IF NOT EXISTS gasbit_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'DENIED', 'REVOKED')),
  reason TEXT,
  decision_note TEXT,
  decided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gasbit_access_status_idx ON gasbit_access (status);

CREATE TABLE IF NOT EXISTS gasbit_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gasbit_visits_user_idx ON gasbit_visits (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gasbit_visits_time_idx ON gasbit_visits (created_at DESC);
