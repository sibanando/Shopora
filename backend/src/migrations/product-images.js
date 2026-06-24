import { query } from '../db.js';

const PRODUCT_IMAGES = {
  'Amul Taaza Toned Milk': '/images/products/amul-milk.svg',
  'Banana Robusta': '/images/products/banana.svg',
  "Lay's Classic Salted": '/images/products/lays.svg',
  'Coca-Cola Zero Sugar': '/images/products/coke-zero.svg',
  'Maggi 2-Minute Noodles': '/images/products/maggi.svg',
  'Brown Bread — Whole Wheat': '/images/products/bread.svg',
  'Tomato Hybrid': '/images/products/tomato.svg',
  'Britannia Good Day Cookies': '/images/products/cookies.svg',
  'Dove Cream Beauty Bar': '/images/products/dove.svg',
  'Surf Excel Easy Wash': '/images/products/surf-excel.svg',
  'Onion Premium': '/images/products/onion.svg',
  'Real Fruit Power Orange': '/images/products/orange-juice.svg',
  'Mother Dairy Classic Curd': '/images/products/curd.svg',
  'Kurkure Masala Munch': '/images/products/kurkure.svg',
  'Eggs — Farm Fresh': '/images/products/eggs.svg',
  'Scotch-Brite Scrub Pad': '/images/products/scrub-pad.svg',
};

export async function migrateProductImages() {
  for (const [name, imageUrl] of Object.entries(PRODUCT_IMAGES)) {
    await query(
      `UPDATE products SET image_url = $1
       WHERE name = $2 AND (image_url IS NULL OR image_url LIKE '%unsplash.com%')`,
      [imageUrl, name]
    );
  }
}
