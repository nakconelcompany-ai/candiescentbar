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

CREATE TABLE IF NOT EXISTS store_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  currency char(3) NOT NULL DEFAULT 'NGN' CHECK (currency IN ('NGN', 'GHS', 'ZAR', 'KES', 'USD')),
  shipping_fee_minor integer NOT NULL DEFAULT 0 CHECK (shipping_fee_minor >= 0),
  shipping_regions text NOT NULL DEFAULT 'Worldwide',
  shipping_note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO store_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS store_products (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  size_label text NOT NULL DEFAULT '' CHECK (char_length(size_label) <= 40),
  image_url text NOT NULL DEFAULT '' CHECK (char_length(image_url) <= 1000),
  price_minor integer NOT NULL CHECK (price_minor > 0),
  stock_quantity integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  is_active boolean NOT NULL DEFAULT false,
  is_demo boolean NOT NULL DEFAULT false,
  seed_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE store_products ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS seed_key text UNIQUE;
ALTER TABLE store_products ADD COLUMN IF NOT EXISTS stock_quantity integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0);

CREATE TABLE IF NOT EXISTS store_product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id bigint NOT NULL REFERENCES store_products (id) ON DELETE CASCADE,
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 180),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  image_data bytea NOT NULL,
  sort_order smallint NOT NULL DEFAULT 0 CHECK (sort_order BETWEEN 0 AND 9),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS store_product_images_product_idx
  ON store_product_images (product_id, sort_order, created_at);

INSERT INTO store_products (name, description, size_label, image_url, price_minor, is_active, is_demo, seed_key)
VALUES
  ('Velvet Bloom Eau de Parfum', 'A soft floral sample profile with a warm, elegant finish. Replace this demo copy with your real fragrance notes.', '50 ml', '/assets/images/hero-bg-2.webp', 1250000, true, true, 'demo-velvet-bloom'),
  ('Golden Hour Eau de Parfum', 'A luminous sample fragrance for a memorable everyday signature. Replace the sample details and price in Admin.', '50 ml', '/assets/images/hero-bg-2.webp', 1750000, true, true, 'demo-golden-hour'),
  ('Rose Atelier Eau de Parfum', 'A romantic sample scent with a polished floral character. Edit this product in Admin before accepting orders.', '100 ml', '/assets/images/hero-bg-2.webp', 2250000, true, true, 'demo-rose-atelier')
ON CONFLICT (seed_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS store_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  shipping_address text NOT NULL,
  shipping_city text NOT NULL,
  shipping_country text NOT NULL,
  currency char(3) NOT NULL,
  items jsonb NOT NULL,
  subtotal_minor integer NOT NULL CHECK (subtotal_minor >= 0),
  shipping_minor integer NOT NULL CHECK (shipping_minor >= 0),
  total_minor integer NOT NULL CHECK (total_minor >= 0),
  payment_status text NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'failed')),
  fulfillment_status text NOT NULL DEFAULT 'pending'
    CHECK (fulfillment_status IN ('pending', 'processing', 'shipped', 'completed', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);

CREATE INDEX IF NOT EXISTS store_orders_created_at_idx ON store_orders (created_at DESC);
