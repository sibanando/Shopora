import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

function parseDays(raw) {
  const days = Math.min(365, Math.max(1, Number(raw) || 30));
  return days;
}

function dateFilter(days, alias = 'o') {
  return `${alias}.created_at >= NOW() - INTERVAL '${days} days'`;
}

router.get('/overview', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const df = dateFilter(days);

    const [totals, series] = await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status != 'cancelled') AS orders,
           COALESCE(SUM(total) FILTER (WHERE status = 'delivered'), 0) AS revenue
         FROM orders o WHERE ${df}`
      ),
      query(
        `SELECT DATE(created_at) AS day,
           COUNT(*) FILTER (WHERE status != 'cancelled') AS orders,
           COALESCE(SUM(total) FILTER (WHERE status = 'delivered'), 0) AS revenue
         FROM orders o WHERE ${df}
         GROUP BY DATE(created_at) ORDER BY day`
      ),
    ]);

    const orders = Number(totals.rows[0].orders);
    const revenue = Number(totals.rows[0].revenue);

    res.json({
      days,
      totals: { orders, revenue, aov: orders ? revenue / orders : 0 },
      series: series.rows.map((r) => ({
        day: r.day,
        orders: Number(r.orders),
        revenue: Number(r.revenue),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch analytics overview' });
  }
});

router.get('/by-location', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const df = dateFilter(days, 'o');

    const { rows } = await query(
      `SELECT
         COALESCE(dl.id::text, 'unassigned') AS location_id,
         COALESCE(dl.label, 'Unassigned') AS location_label,
         COALESCE(dl.delivery_mins, 0) AS delivery_mins,
         COUNT(*) FILTER (WHERE o.status != 'cancelled') AS orders,
         COALESCE(SUM(o.total) FILTER (WHERE o.status = 'delivered'), 0) AS revenue
       FROM orders o
       LEFT JOIN delivery_locations dl ON dl.id = o.delivery_location_id
       WHERE ${df}
       GROUP BY dl.id, dl.label, dl.delivery_mins
       ORDER BY revenue DESC`
    );

    res.json({
      days,
      locations: rows.map((r) => ({
        locationId: r.location_id,
        locationLabel: r.location_label,
        deliveryMins: Number(r.delivery_mins),
        orders: Number(r.orders),
        revenue: Number(r.revenue),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch location analytics' });
  }
});

router.get('/by-product', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const { locationId } = req.query;
    const df = dateFilter(days, 'o');
    const params = [];
    let locationClause = '';

    if (locationId && locationId !== 'unassigned') {
      params.push(locationId);
      locationClause = ` AND o.delivery_location_id = $${params.length}`;
    } else if (locationId === 'unassigned') {
      locationClause = ' AND o.delivery_location_id IS NULL';
    }

    const { rows } = await query(
      `SELECT
         oi.product_id,
         oi.product_name,
         SUM(oi.quantity) AS quantity,
         SUM(oi.line_total) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE ${df} AND o.status != 'cancelled'${locationClause}
       GROUP BY oi.product_id, oi.product_name
       ORDER BY revenue DESC
       LIMIT 50`,
      params
    );

    res.json({
      days,
      locationId: locationId || null,
      products: rows.map((r) => ({
        productId: r.product_id,
        productName: r.product_name,
        quantity: Number(r.quantity),
        revenue: Number(r.revenue),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch product analytics' });
  }
});

router.get('/locations/:id/summary', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const df = dateFilter(days, 'o');
    const locationId = req.params.id;

    const loc = await query('SELECT id, label, slug, delivery_mins FROM delivery_locations WHERE id = $1', [
      locationId,
    ]);
    if (!loc.rows[0]) return res.status(404).json({ error: 'Location not found' });

    const [stats, topProducts, customers] = await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE status != 'cancelled') AS orders,
           COALESCE(SUM(total) FILTER (WHERE status = 'delivered'), 0) AS revenue,
           COUNT(DISTINCT user_id) AS customers
         FROM orders o
         WHERE delivery_location_id = $1 AND ${df}`,
        [locationId]
      ),
      query(
        `SELECT oi.product_name, SUM(oi.quantity) AS quantity, SUM(oi.line_total) AS revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.delivery_location_id = $1 AND ${df} AND o.status != 'cancelled'
         GROUP BY oi.product_name ORDER BY revenue DESC LIMIT 10`,
        [locationId]
      ),
      query(
        `SELECT COUNT(DISTINCT user_id) AS total FROM orders o
         WHERE delivery_location_id = $1 AND ${df} AND status != 'cancelled'`,
        [locationId]
      ),
    ]);

    const s = stats.rows[0];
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
        aov: Number(s.orders) ? Number(s.revenue) / Number(s.orders) : 0,
      },
      topProducts: topProducts.rows.map((r) => ({
        productName: r.product_name,
        quantity: Number(r.quantity),
        revenue: Number(r.revenue),
      })),
      customerCount: Number(customers.rows[0].total),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch location summary' });
  }
});

export default router;
