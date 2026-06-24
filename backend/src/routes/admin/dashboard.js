import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

router.get('/stats', async (_req, res) => {
  try {
    const [users, products, orders, revenue] = await Promise.all([
      query("SELECT COUNT(*) FROM users WHERE role = 'customer'"),
      query('SELECT COUNT(*) FROM products WHERE active = TRUE'),
      query("SELECT COUNT(*) FROM orders WHERE status != 'cancelled'"),
      query("SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE status = 'delivered'"),
    ]);
    const recent = await query(
      `SELECT o.id, o.status, o.total, o.created_at, u.name AS customer_name, u.email
       FROM orders o JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC LIMIT 5`
    );
    res.json({
      stats: {
        customers: Number(users.rows[0].count),
        products: Number(products.rows[0].count),
        orders: Number(orders.rows[0].count),
        revenue: Number(revenue.rows[0].total),
      },
      recentOrders: recent.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

export default router;
