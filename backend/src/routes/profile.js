import { Router } from 'express';
import { query } from '../db.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();

router.get('/', authRequired, async (req, res) => {
  try {
    const result = await query(
      'SELECT id, email, role, name, phone, address, city, created_at, updated_at FROM users WHERE id = $1',
      [req.user.sub]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json({ user: formatUser(result.rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

router.put('/', authRequired, async (req, res) => {
  try {
    const { name, phone, address, city } = req.body;
    const result = await query(
      `UPDATE users SET
        name = COALESCE($1, name),
        phone = COALESCE($2, phone),
        address = COALESCE($3, address),
        city = COALESCE($4, city),
        updated_at = NOW()
       WHERE id = $5
       RETURNING id, email, role, name, phone, address, city, created_at, updated_at`,
      [name, phone, address, city, req.user.sub]
    );
    res.json({ user: formatUser(result.rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

router.get('/orders', authRequired, async (req, res) => {
  try {
    const orders = await query(
      `SELECT o.*, COALESCE(json_agg(json_build_object(
          'id', oi.id, 'productName', oi.product_name, 'weight', oi.product_weight,
          'unitPrice', oi.unit_price, 'quantity', oi.quantity, 'lineTotal', oi.line_total
        ) ORDER BY oi.product_name) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [req.user.sub]
    );
    res.json({ orders: orders.rows.map(formatOrder) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

function formatUser(u) {
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    name: u.name,
    phone: u.phone,
    address: u.address,
    city: u.city,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

function formatOrder(o) {
  return {
    id: o.id,
    status: o.status,
    paymentMethod: o.payment_method || 'cod',
    itemsTotal: Number(o.items_total),
    deliveryFee: Number(o.delivery_fee),
    discount: Number(o.discount),
    total: Number(o.total),
    deliveryAddress: o.delivery_address,
    deliveryCity: o.delivery_city,
    notes: o.notes,
    items: o.items,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export default router;
