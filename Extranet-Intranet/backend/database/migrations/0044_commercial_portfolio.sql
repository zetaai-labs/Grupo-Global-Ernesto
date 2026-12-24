-- Commercial portfolio (client, 24 Dec 2026): one catalogue of products and services for every seller,
-- with a small sales academy per item ("How to sell this product or service").

ALTER TABLE zx_products ADD COLUMN IF NOT EXISTS kind VARCHAR(10) NOT NULL DEFAULT 'PRODUCT' CHECK (kind IN ('PRODUCT', 'SERVICE'));
CREATE INDEX IF NOT EXISTS idx_zx_products_category ON zx_products (lower(category));
COMMENT ON COLUMN zx_products.kind IS 'PRODUCT (has stock) or SERVICE (no stock).';

-- The sales guide of one product or service.
CREATE TABLE IF NOT EXISTS zx_product_sales_guides (
  product_id UUID PRIMARY KEY REFERENCES zx_products(product_id) ON DELETE CASCADE,
  selling_points TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(selling_points) <= 30),
  needs_solved TEXT[] NOT NULL DEFAULT '{}' CHECK (cardinality(needs_solved) <= 30),
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
COMMENT ON TABLE zx_product_sales_guides IS 'Commercial portfolio: how to sell a product or service (one row per product).';
COMMENT ON COLUMN zx_product_sales_guides.selling_points IS 'Sales arguments, one per item.';
COMMENT ON COLUMN zx_product_sales_guides.needs_solved IS 'Customer needs this product or service solves, one per item.';

-- Frequently asked questions of a product or service, in display order.
CREATE TABLE IF NOT EXISTS zx_product_faqs (
  faq_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES zx_products(product_id) ON DELETE CASCADE,
  position SMALLINT NOT NULL CHECK (position BETWEEN 0 AND 49),
  question VARCHAR(500) NOT NULL CHECK (char_length(trim(question)) >= 3),
  answer TEXT NOT NULL CHECK (char_length(trim(answer)) >= 1 AND char_length(answer) <= 5000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (product_id, position)
);
COMMENT ON TABLE zx_product_faqs IS 'Commercial portfolio: frequently asked questions about a product or service.';
