import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

function parseDays(raw) {
  return Math.min(365, Math.max(1, Number(raw) || 30));
}

function locationClause(locationId, alias = 'o', params = []) {
  if (!locationId) return '';
  if (locationId === 'unassigned') return ` AND ${alias}.delivery_location_id IS NULL`;
  params.push(locationId);
  return ` AND ${alias}.delivery_location_id = $${params.length}`;
}

function segmentFilter(segment) {
  if (segment === 'new') return 'HAVING COUNT(o.id) = 1';
  if (segment === 'repeat') return 'HAVING COUNT(o.id) >= 2';
  if (segment === 'high_value') return '';
  return '';
}

async function buildCustomerStats(locationId, days, segment) {
  const params = [days];
  const locFilter = locationClause(locationId, 'o', params);
  const df = `o.created_at >= NOW() - INTERVAL '1 day' * $1 AND o.status != 'cancelled'`;

  const having = segmentFilter(segment);

  let highValueClause = '';
  if (segment === 'high_value') {
    const locInner = locationId
      ? locationId === 'unassigned'
        ? ' AND o2.delivery_location_id IS NULL'
        : ` AND o2.delivery_location_id = $2`
      : '';
    highValueClause = `
      AND cs.total_spent >= (
        SELECT PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY total_spent)
        FROM (
          SELECT u2.id, COALESCE(SUM(o2.total) FILTER (WHERE o2.status = 'delivered'), 0) AS total_spent
          FROM users u2
          JOIN orders o2 ON o2.user_id = u2.id
          WHERE u2.role = 'customer' AND o2.created_at >= NOW() - INTERVAL '1 day' * $1
            AND o2.status != 'cancelled'${locInner}
          GROUP BY u2.id
        ) spend
      )`;
  }

  const { rows } = await query(
    `WITH customer_stats AS (
       SELECT
         u.id, u.name, u.email, u.phone, u.city,
         COUNT(o.id) AS order_count,
         COALESCE(SUM(o.total) FILTER (WHERE o.status = 'delivered'), 0) AS total_spent,
         MAX(o.created_at) AS last_order_at
       FROM users u
       JOIN orders o ON o.user_id = u.id
       WHERE u.role = 'customer' AND ${df}${locFilter}
       GROUP BY u.id, u.name, u.email, u.phone, u.city
       ${having}
     )
     SELECT cs.* FROM customer_stats cs
     WHERE 1=1 ${highValueClause}
     ORDER BY cs.total_spent DESC, cs.last_order_at DESC
     LIMIT 200`,
    params
  );

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    city: r.city,
    orderCount: Number(r.order_count),
    totalSpent: Number(r.total_spent),
    lastOrderAt: r.last_order_at,
    segment: Number(r.order_count) >= 2 ? 'repeat' : 'new',
  }));
}

router.get('/segments', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const { locationId } = req.query;
    const params = [days];
    const locFilter = locationClause(locationId, 'o', params);
    const df = `o.created_at >= NOW() - INTERVAL '1 day' * $1 AND o.status != 'cancelled'`;

    const { rows } = await query(
      `WITH stats AS (
         SELECT u.id, COUNT(o.id) AS order_count,
           COALESCE(SUM(o.total) FILTER (WHERE o.status = 'delivered'), 0) AS total_spent
         FROM users u
         JOIN orders o ON o.user_id = u.id
         WHERE u.role = 'customer' AND ${df}${locFilter}
         GROUP BY u.id
       )
       SELECT
         COUNT(*) FILTER (WHERE order_count = 1) AS new_customers,
         COUNT(*) FILTER (WHERE order_count >= 2) AS repeat_customers,
         COUNT(*) FILTER (WHERE total_spent >= (
           SELECT COALESCE(PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY total_spent), 0) FROM stats
         )) AS high_value
       FROM stats`,
      params
    );

    const s = rows[0];
    res.json({
      days,
      locationId: locationId || null,
      segments: {
        new: Number(s.new_customers),
        repeat: Number(s.repeat_customers),
        highValue: Number(s.high_value),
        all: Number(s.new_customers) + Number(s.repeat_customers),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch CRM segments' });
  }
});

router.get('/customers', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const { locationId, segment } = req.query;
    const customers = await buildCustomerStats(locationId, days, segment);
    res.json({ days, locationId: locationId || null, segment: segment || 'all', customers });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch CRM customers' });
  }
});

router.get('/customers/export', async (req, res) => {
  try {
    const days = parseDays(req.query.days);
    const { locationId, segment } = req.query;
    const customers = await buildCustomerStats(locationId, days, segment);

    const header = ['Name', 'Email', 'Phone', 'City', 'Orders', 'Total Spent', 'Last Order', 'Segment'];
    const lines = customers.map((c) =>
      [
        c.name,
        c.email,
        c.phone || '',
        c.city || '',
        c.orderCount,
        c.totalSpent.toFixed(2),
        c.lastOrderAt ? new Date(c.lastOrderAt).toISOString() : '',
        c.segment,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="crm-customers.csv"');
    res.send([header.join(','), ...lines].join('\n'));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to export CRM customers' });
  }
});

export default router;
