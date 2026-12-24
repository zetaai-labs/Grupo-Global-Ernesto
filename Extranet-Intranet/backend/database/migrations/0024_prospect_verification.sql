-- Information filter (client meeting, 8 Dec 2026): what arrives from an outside list such as
-- Gasbit/Gatsbie is not trusted until Grupo Global checks it. A prospect starts UNVERIFIED;
-- the Super Administrator marks it VERIFIED (facts confirmed) or MISMATCH (what the list says
-- does not match what the investor says or negotiates). Only verified prospects can become
-- investor records. A re-import that changes key facts sends a prospect back to UNVERIFIED.
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
  CHECK (verification_status IN ('UNVERIFIED', 'VERIFIED', 'MISMATCH'));
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS verified_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
