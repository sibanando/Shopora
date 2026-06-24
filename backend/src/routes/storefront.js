import { Router } from 'express';
import { query } from '../db.js';
import { stripSecretSettings } from '../search/embeddingConfig.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const [settingsRes, promosRes, locationsRes, chipsRes, badgesRes] = await Promise.all([
      query('SELECT key, value FROM site_settings ORDER BY key'),
      query('SELECT id, title, subtitle, gradient, tag, sort_order FROM promos WHERE active = TRUE ORDER BY sort_order, created_at'),
      query('SELECT id, slug, label, delivery_mins, sort_order FROM delivery_locations WHERE active = TRUE ORDER BY sort_order, created_at'),
      query('SELECT id, slug, label, sort_order FROM filter_chips WHERE active = TRUE ORDER BY sort_order, created_at'),
      query('SELECT id, icon, title, subtitle, sort_order FROM trust_badges WHERE active = TRUE ORDER BY sort_order, created_at'),
    ]);

    const settings = {};
    for (const row of settingsRes.rows) settings[row.key] = row.value;

    res.json({
      settings: stripSecretSettings(settings),
      promos: promosRes.rows.map((p) => ({
        id: p.id,
        title: p.title,
        subtitle: p.subtitle,
        gradient: p.gradient,
        tag: p.tag,
        sortOrder: p.sort_order,
      })),
      locations: locationsRes.rows.map((l) => ({
        id: l.slug,
        slug: l.slug,
        label: l.label,
        mins: l.delivery_mins,
        sortOrder: l.sort_order,
      })),
      filterChips: chipsRes.rows.map((c) => ({
        id: c.slug,
        slug: c.slug,
        label: c.label,
        sortOrder: c.sort_order,
      })),
      trustBadges: badgesRes.rows.map((b) => ({
        id: b.id,
        icon: b.icon,
        title: b.title,
        subtitle: b.subtitle,
        sortOrder: b.sort_order,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load storefront content' });
  }
});

export default router;
