-- Follow-up plan (client, 18 Dec 2026): the messages Ernesto prepares for each fund (subject, Spanish and
-- English first message, short LinkedIn/WhatsApp message, follow-ups on days 3, 7 and 14, suggested
-- contact). They name contact people, so they are stored encrypted with the vault key, like the contacts.
ALTER TABLE vault_prospects ADD COLUMN IF NOT EXISTS encrypted_plan TEXT;
