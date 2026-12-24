-- Login map (client meeting, 11 Dec 2026): where each sign-in comes from, and whether it used a VPN,
-- proxy or Tor. Locations are approximate (from the IP address), never GPS. Only administrators see
-- this, rows are deleted after LOGIN_EVENT_RETENTION_DAYS (default 365) and with the account (GDPR).
CREATE TABLE IF NOT EXISTS login_events (
  event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  ip TEXT,
  country_code VARCHAR(2),
  region TEXT,
  city TEXT,
  latitude NUMERIC(8, 5),
  longitude NUMERIC(8, 5),
  network TEXT,
  is_vpn BOOLEAN,
  is_proxy BOOLEAN,
  is_tor BOOLEAN,
  is_hosting BOOLEAN,
  -- Why an administrator was alerted: VPN, PROXY, TOR, HOSTING, NEW_COUNTRY (empty = nothing unusual).
  flags TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_events_created_idx ON login_events (created_at DESC);
CREATE INDEX IF NOT EXISTS login_events_user_idx ON login_events (user_id, created_at DESC);
