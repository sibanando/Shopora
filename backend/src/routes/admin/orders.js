import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

const VALID_STATUS = ['pending', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'];

router.get('/', async (req, res) => {
  const { status } = req.query;
  let sql = `
    SELECT o.*, u.name AS customer_name, u.email AS customer_email,
      dl.label AS delivery_location_name, dl.slug AS delivery_location_slug,
      COALESCE(json_agg(json_build_object(
        'productName', oi.product_name, 'quantity', oi.quantity, 'lineTotal', oi.line_total
      )) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
    FROM orders o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN delivery_locations dl ON dl.id = o.delivery_location_id
    LEFT JOIN order_items oi ON oi.order_id = o.id`;
  const params = [];
  if (status) {
    params.push(status);
    sql += ` WHERE o.status = $${params.length}`;
  }
  sql += ' GROUP BY o.id, u.name, u.email, dl.label, dl.slug ORDER BY o.created_at DESC LIMIT 100';
  const result = await query(sql, params);
  res.json({ orders: result.rows.map(format) });
});

router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!VALID_STATUS.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const result = await query(
    'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
    [status, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Order not found' });
  res.json({ order: format(result.rows[0]) });
});

function format(o) {
  const locationLabel =
    o.delivery_location_name || o.delivery_location_label || null;
  return {
    id: o.id,
    status: o.status,
    paymentMethod: o.payment_method || 'cod',
    total: Number(o.total),
    customerName: o.customer_name,
    customerEmail: o.customer_email,
    deliveryAddress: o.delivery_address,
    deliveryLocationId: o.delivery_location_id,
    deliveryLocationLabel: locationLabel,
    deliveryLocationSlug: o.delivery_location_slug || null,
    items: o.items,
    createdAt: o.created_at,
  };
}

export default router;
