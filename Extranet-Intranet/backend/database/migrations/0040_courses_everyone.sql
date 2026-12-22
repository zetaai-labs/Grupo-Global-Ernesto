-- Courses open to everyone (client, 21 Dec 2026): Ernesto asked for the Bilateral Knowledge course to be on
-- the Extranet as well, "so we attract more people". A new audience, EVERYONE, shows a course to the staff on
-- the Intranet and to the members (partners, clients, suppliers, investors) on the Extranet.
ALTER TABLE community_events_courses DROP CONSTRAINT IF EXISTS community_events_courses_access_tier_check;
ALTER TABLE community_events_courses ADD CONSTRAINT community_events_courses_access_tier_check
  CHECK (access_tier IN ('ALL_EMPLOYEES', 'DELEGATES_ONLY', 'EXECUTIVES', 'EVERYONE'));
