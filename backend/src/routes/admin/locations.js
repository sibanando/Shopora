import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';
import { formatProduct } from '../products.js';

const router = Router();
router.use(authRequired, adminRequired);

function parseDays(raw) {
  return Math.min(365, Math.max(1, Number(raw) || 30));
}

router.get('/:id/products', async (req, res) => {
  try {
    const loc = await query('SELECT id, label, slug FROM delivery_locations WHERE id = $1', [req.params.id]);
    if (!loc.rows[0]) return res.status(404).json({ error: 'Location not found' });

    const { rows } = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name,
         pl.active AS loc_active, pl.stock_override, pl.price_override, pl.sort_order AS loc_sort_order,
         pl.product_id IS NOT NULL AS assigned
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN product_locations pl ON pl.product_id = p.id AND pl.location_id = $1
       WHERE p.active = TRUE
       ORDER BY COALESCE(pl.sort_order, 9999), p.name`,
      [req.params.id]
    );

    res.json({
      location: { id: loc.rows[0].id, label: loc.rows[0].label, slug: loc.rows[0].slug },
      products: rows.map((p) => ({
        ...formatProduct(p),
        assigned: p.assigned,
        locActive: p.loc_active ?? false,
        stockOverride: p.stock_override != null ? Number(p.stock_override) : null,
        priceOverride: p.price_override != null ? Number(p.price_override) : null,
        sortOrder: p.loc_sort_order ?? 0,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch location products' });
  }
});

router.put('/:id/products', async (req, res) => {
  const pool = (await import('../../db.js')).pool;
  const client = await pool.connect();
  try {
    const loc = await client.query('SELECT id FROM delivery_locations WHERE id = $1', [req.params.id]);
    if (!loc.rows[0]) return res.status(404).json({ error: 'Location not found' });

    const { products } = req.body;
    if (!Array.isArray(products)) return res.status(400).json({ error: 'products array required' });

    await client.query('BEGIN');
    await client.query('DELETE FROM product_locations WHERE location_id = $1', [req.params.id]);

    for (const item of products) {
      if (!item.productId || !item.assigned) continue;
      await client.query(
        `INSERT INTO product_locations (product_id, location_id, active, stock_override, price_override, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          item.productId,
          req.params.id,
          item.active !== false,
          item.stockOverride ?? null,
          item.priceOverride ?? null,
          Number(item.sortOrder) || 0,
        ]
      );
    }

    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to update location products' });
  } finally {
    client.release();
  }
});

router.get('/:id/insights', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const locationId = req.params.id;
    const df = `o.created_at >= NOW() - INTERVAL '${days} days'`;

    const loc = await query('SELECT id, label, slug, delivery_mins FROM delivery_locations WHERE id = $1', [
      locationId,
    ]);
    if (!loc.rows[0]) return res.status(404).json({ error: 'Location not found' });

    const [stats, topProducts, segments, recentCustomers, catalogCount] = await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status != 'cancelled') AS orders,
           COALESCE(SUM(total) FILTER (WHERE status = 'delivered'), 0) AS revenue,
           COUNT(DISTINCT user_id) AS customers
         FROM orders o WHERE delivery_location_id = $1 AND ${df}`,
        [locationId]
      ),
      query(
        `SELECT oi.product_name, SUM(oi.quantity) AS quantity, SUM(oi.line_total) AS revenue
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.delivery_location_id = $1 AND ${df} AND o.status != 'cancelled'
         GROUP BY oi.product_name ORDER BY revenue DESC LIMIT 10`,
        [locationId]
      ),
      query(
        `WITH stats AS (
           SELECT u.id, COUNT(o.id) AS order_count,
             COALESCE(SUM(o.total) FILTER (WHERE o.status = 'delivered'), 0) AS total_spent
           FROM users u JOIN orders o ON o.user_id = u.id
           WHERE u.role = 'customer' AND o.delivery_location_id = $1 AND ${df} AND o.status != 'cancelled'
           GROUP BY u.id
         )
         SELECT
           COUNT(*) FILTER (WHERE order_count = 1) AS new_customers,
           COUNT(*) FILTER (WHERE order_count >= 2) AS repeat_customers,
           COUNT(*) FILTER (WHERE total_spent >= (
             SELECT COALESCE(PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY total_spent), 0) FROM stats
           )) AS high_value
         FROM stats`,
        [locationId]
      ),
      query(
        `SELECT u.id, u.name, u.email, COUNT(o.id) AS order_count,
           COALESCE(SUM(o.total) FILTER (WHERE o.status = 'delivered'), 0) AS total_spent,
           MAX(o.created_at) AS last_order_at
         FROM users u JOIN orders o ON o.user_id = u.id
         WHERE u.role = 'customer' AND o.delivery_location_id = $1 AND ${df} AND o.status != 'cancelled'
         GROUP BY u.id, u.name, u.email
         ORDER BY last_order_at DESC LIMIT 10`,
        [locationId]
      ),
      query('SELECT COUNT(*)::int AS n FROM product_locations WHERE location_id = $1 AND active = TRUE', [
        locationId,
      ]),
    ]);

    const s = stats.rows[0];
    const seg = segments.rows[0];

    res.json({
      days,
      location: {
        id: loc.rows[0].id,
        label: loc.rows[0].label,
        slug: loc.rows[0].slug,
        deliveryMins: loc.rows[0].delivery_mins,
      },
      summary: {
        orders: Number(s.orders),
        revenue: Number(s.revenue),
        customers: Number(s.customers),
        catalogProducts: catalogCount.rows[0].n,
        aov: Number(s.orders) ? Number(s.revenue) / Number(s.orders) : 0,
      },
      topProducts: topProducts.rows.map((r) => ({
        productName: r.product_name,
        quantity: Number(r.quantity),
        revenue: Number(r.revenue),
      })),
      segments: {
        new: Number(seg.new_customers),
        repeat: Number(seg.repeat_customers),
        highValue: Number(seg.high_value),
      },
      recentCustomers: recentCustomers.rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        orderCount: Number(r.order_count),
        totalSpent: Number(r.total_spent),
        lastOrderAt: r.last_order_at,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch location insights' });
  }
});

export default router;
