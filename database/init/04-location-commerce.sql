-- Location-aware commerce: order location tracking + per-location product catalog

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_location_id UUID REFERENCES delivery_locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS delivery_location_label VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_location ON orders(delivery_location_id);

CREATE TABLE IF NOT EXISTS product_locations (
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES delivery_locations(id) ON DELETE CASCADE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  stock_override INT,
  price_override DECIMAL(10, 2),
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (product_id, location_id)
);

CREATE INDEX IF NOT EXISTS idx_product_locations_location ON product_locations(location_id);
