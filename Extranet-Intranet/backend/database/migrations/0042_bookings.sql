-- Agenda and interview booking (client, 23 Dec 2026): one place to organise interviews, business meetings
-- and appointments with the directors. Each director connects their Google Calendar; their free times are
-- worked out from their working hours, their Google Calendar, the platform calendar and earlier bookings,
-- and staff book a free time.

-- The directors people can book. Chosen by the Super Administrator or HR.
CREATE TABLE IF NOT EXISTS booking_hosts (
  host_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(120),
  active BOOLEAN NOT NULL DEFAULT true,
  timezone VARCHAR(64) NOT NULL DEFAULT 'Europe/Madrid',
  -- Days 1 (Monday) to 7 (Sunday); times in the director's own time zone.
  work_days SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5}',
  day_start TIME NOT NULL DEFAULT '09:00',
  day_end TIME NOT NULL DEFAULT '18:00',
  slot_minutes SMALLINT NOT NULL DEFAULT 30 CHECK (slot_minutes IN (15, 30, 45, 60, 90, 120)),
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (day_end > day_start)
);

-- A person's connection to their own Google Calendar. Tokens are stored encrypted.
CREATE TABLE IF NOT EXISTS google_calendar_links (
  link_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  google_email VARCHAR(255),
  refresh_token TEXT NOT NULL,
  access_token TEXT,
  access_expires_at TIMESTAMPTZ,
  last_sync_at TIMESTAMPTZ,
  last_error VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  booking_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('interview', 'business', 'appointment')),
  title VARCHAR(200) NOT NULL,
  notes TEXT,
  guest_name VARCHAR(150),
  guest_email VARCHAR(255),
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  calendar_event_id INTEGER REFERENCES calendar_events(id) ON DELETE SET NULL,
  google_event_id VARCHAR(255),
  video_room VARCHAR(64),
  cancelled_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_bookings_host_time ON bookings (host_user_id, starts_at) WHERE status = 'confirmed';
CREATE INDEX IF NOT EXISTS idx_bookings_booked_by ON bookings (booked_by, starts_at);
