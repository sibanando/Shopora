import { query } from '../db.js';

const CREATE_SQL = `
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
`;

async function backfillOrderLocations() {
  const { rows: locations } = await query(
    'SELECT id, label FROM delivery_locations WHERE active = TRUE ORDER BY length(label) DESC'
  );
  for (const loc of locations) {
    await query(
      `UPDATE orders SET delivery_location_id = $1
       WHERE delivery_location_id IS NULL
         AND (delivery_address ILIKE '%' || $2 || '%' OR delivery_location_label ILIKE '%' || $2 || '%')`,
      [loc.id, loc.label]
    );
  }
}

export async function migrateLocationCommerce() {
  await query(CREATE_SQL);
  await backfillOrderLocations();
  console.log('Location commerce schema ready');
}
