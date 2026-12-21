CREATE TABLE IF NOT EXISTS waitlist_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  discount_label text NOT NULL DEFAULT '',
  early_signup_count integer NOT NULL DEFAULT 0 CHECK (early_signup_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO waitlist_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS waitlist_signups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  email text NOT NULL UNIQUE CHECK (char_length(email) <= 254),
  phone text CHECK (char_length(phone) BETWEEN 1 AND 32),
  consented_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE waitlist_signups ALTER COLUMN phone DROP NOT NULL;

CREATE TABLE IF NOT EXISTS waitlist_admin_login_limits (
  ip_fingerprint text PRIMARY KEY,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0)
);
