-- Meeting recordings (client, 22 Dec 2026): Ernesto wants meetings recorded and open to the whole team in
-- India and Spain ("no hay nada que ocultar"). A staff member presses Record in a meeting; everyone in the
-- call sees that it is being recorded; the video is saved when recording stops. All staff can watch;
-- only the Super Administrator deletes. Opening and deleting are audited.
CREATE TABLE IF NOT EXISTS meeting_recordings (
  recording_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  participants JSONB NOT NULL DEFAULT '[]'::jsonb,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(255) NOT NULL,
  mime VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meeting_recordings_created ON meeting_recordings (created_at DESC);
