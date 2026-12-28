-- PDF Library (client, 21 Dec 2026): Ernesto keeps 100+ PDFs that staff open inside the Intranet instead
-- of downloading them. Only the Super Administrator adds, edits and removes PDFs and sections. Each section
-- says which roles, departments (HR > People > Departments) or people may open it. A protected section can
-- be opened but never downloaded.
CREATE TABLE IF NOT EXISTS pdf_sections (
  section_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(150) NOT NULL,
  description TEXT,
  protected BOOLEAN NOT NULL DEFAULT false,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Who may open a section. kind 'role' = a role name, 'department' = the department's record id,
-- 'user' = a user id. The Super Administrator always sees every section.
CREATE TABLE IF NOT EXISTS pdf_section_access (
  access_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES pdf_sections(section_id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('role', 'department', 'user')),
  value VARCHAR(80) NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (section_id, kind, value)
);

CREATE TABLE IF NOT EXISTS pdf_documents (
  document_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES pdf_sections(section_id) ON DELETE RESTRICT,
  title VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pdf_documents_section ON pdf_documents(section_id);
CREATE INDEX IF NOT EXISTS idx_pdf_section_access_lookup ON pdf_section_access(kind, value);
