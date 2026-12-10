-- One active session per account (client meeting, 8 Dec 2026): a new sign-in ends the previous one,
-- so a shared or stolen account cannot stay open on a second computer. Each sign-in raises
-- users.session_version (0006); login_session_version remembers the version the latest sign-in issued,
-- so the old device can be told "signed in on another device" rather than a generic "session ended".
ALTER TABLE users ADD COLUMN IF NOT EXISTS login_session_version INTEGER;
