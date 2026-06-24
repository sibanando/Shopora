import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';
import { indexProductById } from '../../search/indexer.js';

const router = Router();
router.use(authRequired, adminRequired);

router.get('/', async (_req, res) => {
  const result = await query(
    `SELECT p.*, c.slug AS category_slug, c.name AS category_name
     FROM products p LEFT JOIN categories c ON c.id = p.category_id
     ORDER BY p.created_at DESC`
  );
  res.json({ products: result.rows.map(format) });
});

router.post('/', async (req, res) => {
  const { categoryId, name, weight, price, mrp, imageUrl, badge, deal, stock, active } = req.body;
  if (!name || price == null) return res.status(400).json({ error: 'Name and price required' });
  const result = await query(
    `INSERT INTO products (category_id, name, weight, price, mrp, image_url, badge, deal, stock, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [categoryId || null, name, weight, price, mrp || price, imageUrl, badge, deal ?? false, stock ?? 100, active ?? true]
  );
  indexProductById(result.rows[0].id).catch((err) => console.error('Search index failed:', err));
  res.status(201).json({ product: format(result.rows[0]) });
});

router.put('/:id', async (req, res) => {
  const { categoryId, name, weight, price, mrp, imageUrl, badge, deal, stock, active } = req.body;
  const result = await query(
    `UPDATE products SET
      category_id = COALESCE($1, category_id), name = COALESCE($2, name),
      weight = COALESCE($3, weight), price = COALESCE($4, price), mrp = COALESCE($5, mrp),
      image_url = COALESCE($6, image_url), badge = $7, deal = COALESCE($8, deal),
      stock = COALESCE($9, stock), active = COALESCE($10, active), updated_at = NOW()
     WHERE id = $11 RETURNING *`,
    [categoryId, name, weight, price, mrp, imageUrl, badge ?? null, deal, stock, active, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Product not found' });
  indexProductById(req.params.id).catch((err) => console.error('Search index failed:', err));
  res.json({ product: format(result.rows[0]) });
});

router.delete('/:id', async (req, res) => {
  await query('UPDATE products SET active = FALSE, updated_at = NOW() WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

function format(p) {
  return {
    id: p.id,
    categoryId: p.category_id,
    categorySlug: p.category_slug,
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
