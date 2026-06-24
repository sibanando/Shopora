import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

router.get('/', async (_req, res) => {
  const result = await query('SELECT * FROM categories ORDER BY sort_order');
  res.json({ categories: result.rows });
});

router.post('/', async (req, res) => {
  const { slug, name, icon, color, sortOrder, active } = req.body;
  if (!slug || !name) return res.status(400).json({ error: 'Slug and name required' });
  const result = await query(
    `INSERT INTO categories (slug, name, icon, color, sort_order, active)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [slug, name, icon || '🛍️', color || '#E8F5F0', sortOrder ?? 0, active ?? true]
  );
  res.status(201).json({ category: result.rows[0] });
});

router.put('/:id', async (req, res) => {
  const { name, icon, color, sortOrder, active } = req.body;
  const result = await query(
    `UPDATE categories SET
      name = COALESCE($1, name), icon = COALESCE($2, icon), color = COALESCE($3, color),
      sort_order = COALESCE($4, sort_order), active = COALESCE($5, active)
     WHERE id = $6 RETURNING *`,
    [name, icon, color, sortOrder, active, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Category not found' });
  res.json({ category: result.rows[0] });
});

export default router;
