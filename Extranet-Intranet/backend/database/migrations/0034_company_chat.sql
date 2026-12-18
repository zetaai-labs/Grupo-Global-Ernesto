-- Every verified member company gets one chat room with the Grupo Global team (client journey review,
-- 14 Dec 2026). Before this, shared client rooms only existed in the demo seed data, so a newly approved
-- company opened Team Chat and found nobody to talk to.
-- org_id marks that room; one room per company.
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS org_id UUID REFERENCES organizations(org_id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS conversations_org_room ON conversations (org_id) WHERE org_id IS NOT NULL;
