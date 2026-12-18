-- Indexes for the foreign keys the app filters or joins on in everyday screens (folder and file access,
-- chat, projects, courses, password resets, investor rooms, ZYLAX lists per company). PostgreSQL does not
-- index foreign keys by itself, so without these each lookup reads the whole table and slows down as data grows.
-- Only adds indexes: no data changes, safe to run on a live database.

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role_id);
CREATE INDEX IF NOT EXISTS idx_organizations_parent ON organizations (parent_org_id);

CREATE INDEX IF NOT EXISTS idx_folders_parent ON folders (parent_id);
CREATE INDEX IF NOT EXISTS idx_folder_permissions_folder ON folder_permissions (folder_id);
CREATE INDEX IF NOT EXISTS idx_folder_permissions_user ON folder_permissions (user_id);
CREATE INDEX IF NOT EXISTS idx_linked_folders_folder ON linked_folders (folder_id);
CREATE INDEX IF NOT EXISTS idx_metalinks_file ON metalinks (file_id);
CREATE INDEX IF NOT EXISTS idx_files_uploaded_by ON files (uploaded_by);

CREATE INDEX IF NOT EXISTS idx_conversation_members_user ON conversation_members (user_id);
CREATE INDEX IF NOT EXISTS idx_messages_user ON messages (user_id);

CREATE INDEX IF NOT EXISTS idx_project_members_user ON project_members (user_id);
CREATE INDEX IF NOT EXISTS idx_course_enrollments_user ON course_enrollments (user_id);
CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets (user_id);
CREATE INDEX IF NOT EXISTS idx_workflow_steps_approver ON workflow_steps (approver_id);

CREATE INDEX IF NOT EXISTS idx_vault_documents_room ON vault_documents (room_id);
CREATE INDEX IF NOT EXISTS idx_vault_room_access_investor ON vault_room_access (investor_id);
CREATE INDEX IF NOT EXISTS idx_vault_prospects_investor ON vault_prospects (investor_id);

CREATE INDEX IF NOT EXISTS idx_zx_records_owner_org ON zx_records (owner_org_id);
CREATE INDEX IF NOT EXISTS idx_zx_contacts_owner_org ON zx_contacts (owner_org_id);
CREATE INDEX IF NOT EXISTS idx_zx_products_owner_org ON zx_products (owner_org_id);
CREATE INDEX IF NOT EXISTS idx_zx_quotes_owner_org ON zx_quotes (owner_org_id);
CREATE INDEX IF NOT EXISTS idx_zx_quote_lines_product ON zx_quote_lines (product_id);
CREATE INDEX IF NOT EXISTS idx_zx_orders_owner_org ON zx_orders (owner_org_id);
CREATE INDEX IF NOT EXISTS idx_zx_invoices_owner_org ON zx_invoices (owner_org_id);
CREATE INDEX IF NOT EXISTS idx_zx_invoice_lines_invoice ON zx_invoice_lines (invoice_id);
