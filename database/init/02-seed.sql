-- Seed data for Shopora
-- Default passwords: admin123 / customer123 (bcrypt hashed)

INSERT INTO users (email, password_hash, role, name, phone, address, city) VALUES
  (
    'admin@shopora.com',
    '$2a$10$tUkWsklTgp3DPa0/pT0eaezlnG85uZnQrtX0l3AwV82tKAVZkHAd6',
    'admin',
    'Shopora Admin',
    '9876543210',
    'Shopora HQ, Koramangala',
    'Bengaluru'
  ),
  (
    'customer@shopora.com',
    '$2a$10$tUkWsklTgp3DPa0/pT0eaezlnG85uZnQrtX0l3AwV82tKAVZkHAd6',
    'customer',
    'Ayush Nayak',
    '9123456780',
    '42 5th Block, Koramangala',
    'Bengaluru'
  );

INSERT INTO categories (slug, name, icon, color, sort_order) VALUES
  ('fruits', 'Fruits & Veg', '🥬', '#E3F9E5', 1),
  ('dairy', 'Dairy', '🥛', '#E8F0FF', 2),
  ('snacks', 'Snacks', '🍿', '#FFF3E0', 3),
  ('drinks', 'Drinks', '🥤', '#E0F7FA', 4),
  ('instant', 'Instant Food', '🍜', '#FCE4EC', 5),
  ('bakery', 'Bakery', '🥐', '#FFF8E1', 6),
  ('personal', 'Personal Care', '🧴', '#F3E5F5', 7),
  ('home', 'Home', '🏠', '#ECEFF1', 8);

INSERT INTO products (category_id, name, weight, price, mrp, image_url, badge, deal, stock)
SELECT c.id, p.name, p.weight, p.price, p.mrp, p.image_url, p.badge, p.deal, p.stock
FROM (VALUES
  ('dairy', 'Amul Taaza Toned Milk', '500 ml', 28, 30, '/images/products/amul-milk.svg', 'Bestseller', false, 200),
  ('fruits', 'Banana Robusta', '1 kg', 49, 65, '/images/products/banana.svg', NULL, true, 150),
  ('snacks', 'Lay''s Classic Salted', '52 g', 20, 20, '/images/products/lays.svg', NULL, false, 300),
  ('drinks', 'Coca-Cola Zero Sugar', '750 ml', 45, 50, '/images/products/coke-zero.svg', '10% OFF', true, 180),
  ('instant', 'Maggi 2-Minute Noodles', '560 g', 68, 75, '/images/products/maggi.svg', 'Bestseller', false, 220),
  ('bakery', 'Brown Bread — Whole Wheat', '400 g', 42, 45, '/images/products/bread.svg', NULL, false, 90),
  ('fruits', 'Tomato Hybrid', '500 g', 32, 40, '/images/products/tomato.svg', 'Fresh', true, 120),
  ('snacks', 'Britannia Good Day Cookies', '600 g', 95, 110, '/images/products/cookies.svg', '14% OFF', true, 80),
  ('personal', 'Dove Cream Beauty Bar', '125 g × 3', 189, 210, '/images/products/dove.svg', NULL, true, 60),
  ('home', 'Surf Excel Easy Wash', '1 kg', 135, 155, '/images/products/surf-excel.svg', NULL, false, 70),
  ('fruits', 'Onion Premium', '1 kg', 38, 45, '/images/products/onion.svg', NULL, false, 200),
  ('drinks', 'Real Fruit Power Orange', '1 L', 99, 110, '/images/products/orange-juice.svg', NULL, true, 100),
  ('dairy', 'Mother Dairy Classic Curd', '400 g', 34, 36, '/images/products/curd.svg', 'Bestseller', false, 150),
  ('snacks', 'Kurkure Masala Munch', '90 g', 20, 20, '/images/products/kurkure.svg', NULL, false, 250),
  ('dairy', 'Eggs — Farm Fresh', '6 pcs', 54, 60, '/images/products/eggs.svg', 'Fresh', true, 180),
  ('home', 'Scotch-Brite Scrub Pad', '2 pcs', 30, 35, '/images/products/scrub-pad.svg', NULL, false, 120)
) AS p(cat_slug, name, weight, price, mrp, image_url, badge, deal, stock)
JOIN categories c ON c.slug = p.cat_slug;
