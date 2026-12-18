-- One-page company profile (client meeting, 11 Dec 2026): every registered company gets a profile built
-- from what it entered when it registered, viewable in the platform and downloadable as a PDF.
-- The company decides what other members may see:
--   summary       short "about us" text written by the company
--   shared        listed in the member directory for other verified members (default: no)
--   show_contact  contact name, email and phone visible to other members (default: no)
--   show_people   directors and representatives visible to other members (default: no)
--   show_size     number of employees visible to other members (default: yes)
--   show_revenue  annual revenue band visible to other members (default: no)
ALTER TABLE organizations ADD COLUMN IF NOT EXISTS profile_settings JSONB NOT NULL DEFAULT '{}'::jsonb;
