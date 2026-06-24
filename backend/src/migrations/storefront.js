import { query } from '../db.js';

const CREATE_SQL = `
CREATE TABLE IF NOT EXISTS site_settings (
  key VARCHAR(64) PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS promos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  subtitle VARCHAR(255),
  gradient VARCHAR(255) NOT NULL DEFAULT 'linear-gradient(135deg, #318616 0%, #12b347 100%)',
  tag VARCHAR(64) DEFAULT 'Limited offer',
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS delivery_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(64) UNIQUE NOT NULL,
  label VARCHAR(255) NOT NULL,
  delivery_mins INT NOT NULL DEFAULT 15,
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS filter_chips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(64) UNIQUE NOT NULL,
  label VARCHAR(64) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trust_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  icon VARCHAR(16) NOT NULL DEFAULT '⚡',
  title VARCHAR(128) NOT NULL,
  subtitle VARCHAR(255),
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

async function seedIfEmpty() {
  const { rows } = await query('SELECT COUNT(*)::int AS n FROM site_settings');
  if (rows[0].n > 0) return;

  const settings = [
    ['search_placeholder', 'Search for products, brands and more'],
    ['products_heading', 'Popular near you'],
    ['categories_heading', 'Shop by category'],
    ['footer_tagline', 'Groceries & essentials delivered to your door.'],
    ['free_delivery_threshold', '199'],
    ['delivery_fee', '25'],
    ['bulk_discount_min_items', '3'],
    ['bulk_discount_max', '40'],
    ['default_delivery_mins', '11'],
  ];
  for (const [key, value] of settings) {
    await query('INSERT INTO site_settings (key, value) VALUES ($1, $2)', [key, value]);
  }

  const promos = [
    ['Free delivery on first order', 'Use code SHOPORA50 · Min ₹199', 'linear-gradient(135deg, #318616 0%, #12b347 100%)', 1],
    ['Deal of the day — Up to 40% off', 'Snacks, drinks & instant food', 'linear-gradient(135deg, #ff6b00 0%, #ff9800 100%)', 2],
    ['Fresh fruits & vegetables', 'Farm-fresh · Delivered in minutes', 'linear-gradient(135deg, #256610 0%, #318616 50%, #f8cb46 100%)', 3],
  ];
  for (const [title, subtitle, gradient, order] of promos) {
    await query(
      'INSERT INTO promos (title, subtitle, gradient, sort_order) VALUES ($1,$2,$3,$4)',
      [title, subtitle, gradient, order]
    );
  }

  const locations = [
    ['kor', 'Home — Koramangala, Bengaluru', 11, 1],
    ['ind', 'Office — Indiranagar, Bengaluru', 14, 2],
    ['hsr', 'Other — HSR Layout, Bengaluru', 16, 3],
  ];
  for (const [slug, label, mins, order] of locations) {
    await query(
      'INSERT INTO delivery_locations (slug, label, delivery_mins, sort_order) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO NOTHING',
      [slug, label, mins, order]
    );
  }

  const chips = [
    ['all', 'All', 1], ['deal', 'Deals', 2], ['bestseller', 'Bestsellers', 3],
    ['under50', 'Under ₹50', 4], ['fresh', 'Fresh', 5],
  ];
  for (const [slug, label, order] of chips) {
    await query(
      'INSERT INTO filter_chips (slug, label, sort_order) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING',
      [slug, label, order]
    );
  }

  const badges = [
    ['⚡', 'Express delivery', 'Under 15 minutes', 1],
    ['💰', 'Best prices', 'Daily deals & offers', 2],
    ['🛡️', 'Quality assured', 'Freshness guaranteed', 3],
  ];
  for (const [icon, title, subtitle, order] of badges) {
    await query(
      'INSERT INTO trust_badges (icon, title, subtitle, sort_order) VALUES ($1,$2,$3,$4)',
      [icon, title, subtitle, order]
    );
  }
}

export async function migrateStorefront() {
  await query(CREATE_SQL);
  await seedIfEmpty();
  console.log('Storefront CMS ready');
}
