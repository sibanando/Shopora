import { Router } from 'express';
import { query } from '../db.js';
import { authRequired } from '../middleware/auth.js';
import { getIntegrationSettings, isPaymentMethodAllowed } from '../migrations/integrations.js';

const router = Router();

router.post('/', authRequired, async (req, res) => {
  const pool = (await import('../db.js')).pool;
  const dbClient = await pool.connect();
  try {
    const {
      items,
      deliveryAddress,
      deliveryCity,
      deliveryLocationId,
      deliveryLocationLabel,
      notes,
      paymentMethod = 'cod',
    } = req.body;
    if (!items?.length) return res.status(400).json({ error: 'Cart is empty' });
    if (!deliveryAddress) return res.status(400).json({ error: 'Delivery address required' });

    const paymentSettings = await getIntegrationSettings();
    const method = String(paymentMethod || 'cod').toLowerCase();
    if (!isPaymentMethodAllowed(method, paymentSettings)) {
      return res.status(400).json({ error: 'Selected payment method is not available' });
    }
    if (method === 'online') {
      return res.status(400).json({ error: 'Online payment is not available yet. Please use Cash on Delivery.' });
    }

    await dbClient.query('BEGIN');

    let itemsTotal = 0;
    const lineItems = [];

    for (const item of items) {
      const prod = await dbClient.query(
        'SELECT id, name, weight, price, stock FROM products WHERE id = $1 AND active = TRUE',
        [item.productId]
      );
      if (!prod.rows[0]) {
        await dbClient.query('ROLLBACK');
        return res.status(400).json({ error: `Product not found: ${item.productId}` });
      }
      const p = prod.rows[0];
      const qty = Math.max(1, Number(item.quantity) || 1);
      if (p.stock < qty) {
        await dbClient.query('ROLLBACK');
        return res.status(400).json({ error: `Insufficient stock for ${p.name}` });
      }
      const lineTotal = Number(p.price) * qty;
      itemsTotal += lineTotal;
      lineItems.push({ product: p, qty, lineTotal });
    }

    const settingsRes = await dbClient.query(
      `SELECT key, value FROM site_settings
       WHERE key IN ('free_delivery_threshold', 'delivery_fee', 'bulk_discount_min_items', 'bulk_discount_max')`
    );
    const settings = {};
    for (const row of settingsRes.rows) settings[row.key] = row.value;

    const freeMin = Number(settings.free_delivery_threshold) || 199;
    const deliveryFeeAmt = Number(settings.delivery_fee) || 25;
    const bulkMin = Number(settings.bulk_discount_min_items) || 3;
    const bulkMax = Number(settings.bulk_discount_max) || 40;

    const deliveryFee = itemsTotal >= freeMin ? 0 : deliveryFeeAmt;
    const discount = lineItems.length >= bulkMin ? Math.min(bulkMax, Math.floor(itemsTotal * 0.05)) : 0;
    const total = itemsTotal + deliveryFee - discount;

    const userRes = await dbClient.query('SELECT address, city FROM users WHERE id = $1', [req.user.sub]);
    const addr = deliveryAddress || userRes.rows[0]?.address || 'Address not set';
    const city = deliveryCity || userRes.rows[0]?.city || 'Bengaluru';

    let locationId = null;
    if (deliveryLocationId && deliveryLocationId !== 'current') {
      const locCheck = await dbClient.query(
        'SELECT id FROM delivery_locations WHERE id = $1 AND active = TRUE',
        [deliveryLocationId]
      );
      if (locCheck.rows[0]) locationId = locCheck.rows[0].id;
    }
    const locationLabel = deliveryLocationLabel ? String(deliveryLocationLabel).slice(0, 255) : null;

    const orderRes = await dbClient.query(
      `INSERT INTO orders (user_id, status, items_total, delivery_fee, discount, total, delivery_address, delivery_city, delivery_location_id, delivery_location_label, notes, payment_method)
       VALUES ($1, 'confirmed', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        req.user.sub,
        itemsTotal,
        deliveryFee,
        discount,
        total,
        addr,
        city,
        locationId,
        locationLabel,
        notes || null,
        method,
      ]
    );
    const order = orderRes.rows[0];

    for (const li of lineItems) {
      await dbClient.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_weight, unit_price, quantity, line_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [order.id, li.product.id, li.product.name, li.product.weight, li.product.price, li.qty, li.lineTotal]
      );
      await dbClient.query('UPDATE products SET stock = stock - $1, updated_at = NOW() WHERE id = $2', [
        li.qty,
        li.product.id,
      ]);
    }

    await dbClient.query('COMMIT');

    const full = await query(
      `SELECT o.*, COALESCE(json_agg(json_build_object(
          'productName', oi.product_name, 'weight', oi.product_weight,
          'unitPrice', oi.unit_price, 'quantity', oi.quantity, 'lineTotal', oi.line_total
        )) FILTER (WHERE oi.id IS NOT NULL), '[]') AS items
       FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = $1 GROUP BY o.id`,
      [order.id]
    );

    res.status(201).json({ order: formatOrder(full.rows[0], paymentSettings) });
  } catch (err) {
    await dbClient.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to create order' });
  } finally {
    dbClient.release();
  }
});

function formatOrder(o, paymentSettings = {}) {
  const method = o.payment_method || 'cod';
  const paymentLabel = method === 'online'
    ? (paymentSettings.online_payment_label || 'Pay Online')
    : (paymentSettings.cod_label || 'Cash on Delivery');

  return {
    id: o.id,
    status: o.status,
    paymentMethod: method,
    paymentLabel,
    itemsTotal: Number(o.items_total),
    deliveryFee: Number(o.delivery_fee),
    discount: Number(o.discount),
    total: Number(o.total),
    deliveryAddress: o.delivery_address,
    deliveryCity: o.delivery_city,
    deliveryLocationId: o.delivery_location_id,
    deliveryLocationLabel: o.delivery_location_label,
    items: o.items,
    createdAt: o.created_at,
  };
}

export default router;
