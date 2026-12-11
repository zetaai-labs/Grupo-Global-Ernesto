-- Inactive accounts (client meeting, 11 Dec 2026): outside members who register and then do nothing
-- get reminders, and are suspended (never deleted) after a set number of days. An administrator can
-- reactivate them at any time.
-- last_active_at: last time the person used the platform (or was reactivated). NULL = never.
-- inactivity_notice: how many reminders have been sent since then.
-- suspended_reason: why the account is suspended ('INACTIVITY' when the platform did it).
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS inactivity_notice SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_reason TEXT;

-- Start everyone's clock today, so nobody is suspended on the day this is switched on.
UPDATE users SET last_active_at = now() WHERE last_active_at IS NULL;
