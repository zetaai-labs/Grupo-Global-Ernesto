-- Sign in with Google, Microsoft or LinkedIn (launch page, Dec 2026). Each link binds an existing
-- account to one provider's permanent subject; accounts are never created by a provider sign-in.
-- The Grupo Global SSO (WordPress OIDC) keeps using users.oidc_issuer / users.oidc_subject.
CREATE TABLE IF NOT EXISTS user_identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google', 'microsoft', 'linkedin')),
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (issuer, subject),
  UNIQUE (user_id, provider)
);
CREATE INDEX IF NOT EXISTS user_identities_user_idx ON user_identities (user_id);
