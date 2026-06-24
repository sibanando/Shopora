import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';

const router = Router();
router.use(authRequired, adminRequired);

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

async function countAdmins(excludeId = null) {
  const params = excludeId ? [excludeId] : [];
  const sql = excludeId
    ? `SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND id <> $1`
    : `SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'`;
  const result = await query(sql, params);
  return result.rows[0].count;
}

router.get('/', async (_req, res) => {
  try {
    const result = await query(
      `SELECT id, email, role, name, phone, address, city, created_at, updated_at
       FROM users ORDER BY role DESC, created_at DESC`
    );
    res.json({ users: result.rows.map(formatUser) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await query(
      `SELECT id, email, role, name, phone, address, city, created_at, updated_at
       FROM users WHERE id = $1`,
      [req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json({ user: formatUser(result.rows[0]) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { email, password, name, role = 'customer', phone, address, city } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ error: 'Email, password, and name are required' });
    }
    if (!['customer', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Role must be customer or admin' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const hash = await bcrypt.hash(password, 10);
    const result = await query(
      `INSERT INTO users (email, password_hash, role, name, phone, address, city)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, email, role, name, phone, address, city, created_at, updated_at`,
      [email.toLowerCase(), hash, role, name, phone || null, address || null, city || 'Bengaluru']
    );
    res.status(201).json({ user: formatUser(result.rows[0]) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already in use' });
    console.error(err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { email, name, role, phone, address, city } = req.body;
    const existing = await query('SELECT id, role FROM users WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'User not found' });

    const current = existing.rows[0];
    const nextRole = role ?? current.role;
    if (!['customer', 'admin'].includes(nextRole)) {
      return res.status(400).json({ error: 'Role must be customer or admin' });
    }

    if (current.role === 'admin' && nextRole !== 'admin') {
      const admins = await countAdmins(current.id);
      if (admins === 0) {
        return res.status(400).json({ error: 'Cannot remove the last admin account' });
      }
      if (req.user.sub === current.id) {
        return res.status(400).json({ error: 'You cannot demote your own admin account' });
      }
    }

    const result = await query(
      `UPDATE users SET
        email = COALESCE($1, email),
        name = COALESCE($2, name),
        role = $3,
        phone = $4,
        address = $5,
        city = COALESCE($6, city),
        updated_at = NOW()
       WHERE id = $7
       RETURNING id, email, role, name, phone, address, city, created_at, updated_at`,
      [
        email?.toLowerCase() || null,
        name || null,
        nextRole,
        phone ?? null,
        address ?? null,
        city || null,
        req.params.id,
      ]
    );
    res.json({ user: formatUser(result.rows[0]) });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already in use' });
    console.error(err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

router.patch('/:id/password', async (req, res) => {
  try {
    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await query('SELECT id FROM users WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'User not found' });

    const hash = await bcrypt.hash(password, 10);
    await query('UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2', [
      hash,
      req.params.id,
    ]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    if (req.user.sub === req.params.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const existing = await query('SELECT id, role FROM users WHERE id = $1', [req.params.id]);
    if (!existing.rows[0]) return res.status(404).json({ error: 'User not found' });

    if (existing.rows[0].role === 'admin') {
      const admins = await countAdmins(existing.rows[0].id);
      if (admins === 0) {
        return res.status(400).json({ error: 'Cannot delete the last admin account' });
      }
    }

    await query('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete user' });
  }
});

export default router;
