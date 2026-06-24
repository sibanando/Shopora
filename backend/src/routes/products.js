import { Router } from 'express';
import { query } from '../db.js';
import { searchProducts } from '../search/searchProducts.js';

const router = Router();

router.get('/search', async (req, res) => {
  try {
    const { q, mode, category, deal, bestseller, under50, fresh } = req.query;
    const result = await searchProducts({ q, mode, category, deal, bestseller, under50, fresh });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Search failed' });
  }
});

router.get('/', async (req, res) => {
  try {
    const { category, search, deal, bestseller, under50, fresh, locationId } = req.query;

    if (locationId && locationId !== 'current') {
      const catalogCount = await query(
        'SELECT COUNT(*)::int AS n FROM product_locations WHERE location_id = $1 AND active = TRUE',
        [locationId]
      );
      if (catalogCount.rows[0].n > 0) {
        let sql = `
          SELECT p.*, c.slug AS category_slug, c.name AS category_name,
            COALESCE(pl.price_override, p.price) AS price,
            COALESCE(pl.stock_override, p.stock) AS stock
          FROM product_locations pl
          JOIN products p ON p.id = pl.product_id
          LEFT JOIN categories c ON c.id = p.category_id
          WHERE pl.location_id = $1 AND pl.active = TRUE AND p.active = TRUE`;
        const params = [locationId];

        if (category && category !== 'all') {
          params.push(category);
          sql += ` AND c.slug = $${params.length}`;
        }
        if (search) {
          params.push(`%${search.toLowerCase()}%`);
          sql += ` AND (LOWER(p.name) LIKE $${params.length} OR LOWER(c.name) LIKE $${params.length})`;
        }
        if (deal === 'true') sql += ` AND p.deal = TRUE`;
        if (bestseller === 'true') sql += ` AND p.badge = 'Bestseller'`;
        if (under50 === 'true') sql += ` AND COALESCE(pl.price_override, p.price) < 50`;
        if (fresh === 'true') sql += ` AND p.badge = 'Fresh'`;

        sql += ' ORDER BY pl.sort_order, p.name';
        const result = await query(sql, params);
        return res.json({ products: result.rows.map(formatProduct) });
      }
    }

    let sql = `
      SELECT p.*, c.slug AS category_slug, c.name AS category_name
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      WHERE p.active = TRUE`;
    const params = [];

    if (category && category !== 'all') {
      params.push(category);
      sql += ` AND c.slug = $${params.length}`;
    }
    if (search) {
      params.push(`%${search.toLowerCase()}%`);
      sql += ` AND (LOWER(p.name) LIKE $${params.length} OR LOWER(c.name) LIKE $${params.length})`;
    }
    if (deal === 'true') sql += ` AND p.deal = TRUE`;
    if (bestseller === 'true') sql += ` AND p.badge = 'Bestseller'`;
    if (under50 === 'true') sql += ` AND p.price < 50`;
    if (fresh === 'true') sql += ` AND p.badge = 'Fresh'`;

    sql += ' ORDER BY p.name';
    const result = await query(sql, params);
    res.json({ products: result.rows.map(formatProduct) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name
       FROM products p LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = $1 AND p.active = TRUE`,
      [req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Product not found' });
    res.json({ product: formatProduct(result.rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch product' });
  }
});

export function formatProduct(p) {
  return {
    id: p.id,
    categoryId: p.category_id,
    categorySlug: p.category_slug,
    categoryName: p.category_name,
    name: p.name,
    weight: p.weight,
    price: Number(p.price),
    mrp: Number(p.mrp),
    imageUrl: p.image_url,
    badge: p.badge,
    deal: p.deal,
    stock: p.stock,
    active: p.active,
  };
}

export default router;
