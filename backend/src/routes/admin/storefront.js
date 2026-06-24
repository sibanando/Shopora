import { Router } from 'express';
import { query } from '../../db.js';
import { authRequired, adminRequired } from '../../middleware/auth.js';
import { getSearchIndexStats, reindexAllProducts } from '../../search/indexer.js';
import { getEmbeddingProvider, testEmbeddingConnection } from '../../search/embeddings.js';
import {
  getEmbeddingConfig,
  maskEmbeddingSettings,
  saveEmbeddingSettings,
  isProviderConfigured,
} from '../../search/embeddingConfig.js';
import { ensureEmbeddingDimensions } from '../../migrations/search.js';
import { getProviderCatalog, getProvider } from '../../search/providers.js';

const router = Router();
router.use(authRequired, adminRequired);

router.get('/', async (_req, res) => {
  const [settingsRes, promosRes, locationsRes, chipsRes, badgesRes] = await Promise.all([
    query('SELECT key, value FROM site_settings ORDER BY key'),
    query('SELECT * FROM promos ORDER BY sort_order, created_at'),
    query('SELECT * FROM delivery_locations ORDER BY sort_order, created_at'),
    query('SELECT * FROM filter_chips ORDER BY sort_order, created_at'),
    query('SELECT * FROM trust_badges ORDER BY sort_order, created_at'),
  ]);
  const settings = {};
  for (const row of settingsRes.rows) settings[row.key] = row.value;
  res.json({
    settings: maskEmbeddingSettings(settings),
    promos: promosRes.rows.map(formatPromo),
    locations: locationsRes.rows.map(formatLocation),
    filterChips: chipsRes.rows.map(formatChip),
    trustBadges: badgesRes.rows.map(formatBadge),
  });
});

router.get('/search/providers', async (_req, res) => {
  res.json({ providers: getProviderCatalog() });
});

router.get('/search/status', async (_req, res) => {
  const [stats, config] = await Promise.all([
    getSearchIndexStats(),
    getEmbeddingConfig(),
  ]);
  const active = await getEmbeddingProvider();
  const def = getProvider(config.provider);
  res.json({
    ...stats,
    provider: active,
    configuredProvider: config.provider,
    providerLabel: def.label,
    model: config.model,
    dimensions: config.dimensions,
    apiKeyConfigured: isProviderConfigured(config),
  });
});

router.put('/search/embedding', async (req, res) => {
  try {
    const before = await getEmbeddingConfig();
    await saveEmbeddingSettings(req.body || {});
    const after = await getEmbeddingConfig();
    const dimensionsChanged = before.dimensions !== after.dimensions;
    if (dimensionsChanged) {
      await ensureEmbeddingDimensions(after.dimensions);
    }
    res.json({
      ok: true,
      provider: await getEmbeddingProvider(),
      model: after.model,
      dimensions: after.dimensions,
      apiKeyConfigured: Boolean(after.apiKey),
      dimensionsChanged,
      reindexRequired: dimensionsChanged || before.provider !== after.provider,
    });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message || 'Failed to save embedding settings' });
  }
});

router.post('/search/reindex', async (_req, res) => {
  const result = await reindexAllProducts();
  res.json(result);
});

router.post('/search/test', async (req, res) => {
  try {
    const result = await testEmbeddingConnection(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, message: err.message || 'Test failed' });
  }
});

router.put('/search/settings', async (req, res) => {
  try {
    const body = req.body || {};

    if (body.reindex === true && Object.keys(body).length === 1) {
      const reindex = await reindexAllProducts();
      const config = await getEmbeddingConfig();
      return res.json({
        ok: true,
        provider: await getEmbeddingProvider(),
        model: config.model,
        dimensions: config.dimensions,
        apiKeyConfigured: Boolean(config.apiKey),
        reindex,
      });
    }

    const before = await getEmbeddingConfig();

    const searchKeys = [
      'search_placeholder',
      'search_semantic_enabled',
      'search_mode',
      'search_min_score',
    ];
    for (const key of searchKeys) {
      if (body[key] !== undefined) {
        await query(
          `INSERT INTO site_settings (key, value) VALUES ($1, $2)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
          [key, String(body[key])]
        );
      }
    }

    await saveEmbeddingSettings(body);
    const after = await getEmbeddingConfig();
    const dimensionsChanged = before.dimensions !== after.dimensions;
    const providerChanged = before.provider !== after.provider;
    if (dimensionsChanged) {
      await ensureEmbeddingDimensions(after.dimensions);
    }

    let reindex = null;
    const needsReindex = dimensionsChanged || providerChanged || body.reindex === true;
    if (needsReindex) {
      reindex = await reindexAllProducts();
    }

    res.json({
      ok: true,
      provider: await getEmbeddingProvider(),
      model: after.model,
      dimensions: after.dimensions,
      apiKeyConfigured: Boolean(after.apiKey),
      reindexRequired: dimensionsChanged || providerChanged,
      reindex,
    });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message || 'Failed to save search settings' });
  }
});

router.put('/settings', async (req, res) => {
  const blocked = new Set([
    'search_openai_api_key',
    'search_gemini_api_key',
    'search_anthropic_api_key',
    'search_azure_api_key',
    'search_cohere_api_key',
    'search_api_key',
  ]);
  const entries = Object.entries(req.body || {}).filter(([key]) => !blocked.has(key));
  for (const [key, value] of entries) {
    await query(
      `INSERT INTO site_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, String(value)]
    );
  }
  res.json({ ok: true });
});

router.post('/promos', async (req, res) => {
  const { title, subtitle, gradient, tag, sortOrder, active } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });
  const result = await query(
    `INSERT INTO promos (title, subtitle, gradient, tag, sort_order, active)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [title, subtitle || '', gradient || null, tag || 'Limited offer', sortOrder ?? 0, active ?? true]
  );
  res.status(201).json({ promo: formatPromo(result.rows[0]) });
});

router.put('/promos/:id', async (req, res) => {
  const { title, subtitle, gradient, tag, sortOrder, active } = req.body;
  const result = await query(
    `UPDATE promos SET title=COALESCE($1,title), subtitle=COALESCE($2,subtitle),
     gradient=COALESCE($3,gradient), tag=COALESCE($4,tag), sort_order=COALESCE($5,sort_order),
     active=COALESCE($6,active) WHERE id=$7 RETURNING *`,
    [title, subtitle, gradient, tag, sortOrder, active, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Promo not found' });
  res.json({ promo: formatPromo(result.rows[0]) });
});

router.delete('/promos/:id', async (req, res) => {
  await query('UPDATE promos SET active = FALSE WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

router.post('/locations', async (req, res) => {
  const { slug, label, deliveryMins, sortOrder, active } = req.body;
  if (!slug || !label) return res.status(400).json({ error: 'Slug and label required' });
  const result = await query(
    `INSERT INTO delivery_locations (slug, label, delivery_mins, sort_order, active)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [slug, label, deliveryMins ?? 15, sortOrder ?? 0, active ?? true]
  );
  res.status(201).json({ location: formatLocation(result.rows[0]) });
});

router.put('/locations/:id', async (req, res) => {
  const { slug, label, deliveryMins, sortOrder, active } = req.body;
  const result = await query(
    `UPDATE delivery_locations SET slug=COALESCE($1,slug), label=COALESCE($2,label),
     delivery_mins=COALESCE($3,delivery_mins), sort_order=COALESCE($4,sort_order),
     active=COALESCE($5,active) WHERE id=$6 RETURNING *`,
    [slug, label, deliveryMins, sortOrder, active, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Location not found' });
  res.json({ location: formatLocation(result.rows[0]) });
});

router.delete('/locations/:id', async (req, res) => {
  await query('UPDATE delivery_locations SET active = FALSE WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

router.post('/filter-chips', async (req, res) => {
  const { slug, label, sortOrder, active } = req.body;
  if (!slug || !label) return res.status(400).json({ error: 'Slug and label required' });
  const result = await query(
    `INSERT INTO filter_chips (slug, label, sort_order, active) VALUES ($1,$2,$3,$4) RETURNING *`,
    [slug, label, sortOrder ?? 0, active ?? true]
  );
  res.status(201).json({ filterChip: formatChip(result.rows[0]) });
});

router.put('/filter-chips/:id', async (req, res) => {
  const { slug, label, sortOrder, active } = req.body;
  const result = await query(
    `UPDATE filter_chips SET slug=COALESCE($1,slug), label=COALESCE($2,label),
     sort_order=COALESCE($3,sort_order), active=COALESCE($4,active) WHERE id=$5 RETURNING *`,
    [slug, label, sortOrder, active, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Filter chip not found' });
  res.json({ filterChip: formatChip(result.rows[0]) });
});

router.delete('/filter-chips/:id', async (req, res) => {
  await query('UPDATE filter_chips SET active = FALSE WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

router.post('/trust-badges', async (req, res) => {
  const { icon, title, subtitle, sortOrder, active } = req.body;
  if (!title) return res.status(400).json({ error: 'Title required' });
  const result = await query(
    `INSERT INTO trust_badges (icon, title, subtitle, sort_order, active) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [icon || '⚡', title, subtitle || '', sortOrder ?? 0, active ?? true]
  );
  res.status(201).json({ trustBadge: formatBadge(result.rows[0]) });
});

router.put('/trust-badges/:id', async (req, res) => {
  const { icon, title, subtitle, sortOrder, active } = req.body;
  const result = await query(
    `UPDATE trust_badges SET icon=COALESCE($1,icon), title=COALESCE($2,title),
     subtitle=COALESCE($3,subtitle), sort_order=COALESCE($4,sort_order),
     active=COALESCE($5,active) WHERE id=$6 RETURNING *`,
    [icon, title, subtitle, sortOrder, active, req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ error: 'Trust badge not found' });
  res.json({ trustBadge: formatBadge(result.rows[0]) });
});

router.delete('/trust-badges/:id', async (req, res) => {
  await query('UPDATE trust_badges SET active = FALSE WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

function formatPromo(p) {
  return {
    id: p.id, title: p.title, subtitle: p.subtitle, gradient: p.gradient,
    tag: p.tag, sortOrder: p.sort_order, active: p.active,
  };
}

function formatLocation(l) {
  return {
    id: l.id, slug: l.slug, label: l.label,
    deliveryMins: l.delivery_mins, sortOrder: l.sort_order, active: l.active,
  };
}

function formatChip(c) {
  return {
    id: c.id, slug: c.slug, label: c.label, sortOrder: c.sort_order, active: c.active,
  };
}

function formatBadge(b) {
  return {
    id: b.id, icon: b.icon, title: b.title, subtitle: b.subtitle,
    sortOrder: b.sort_order, active: b.active,
  };
}

export default router;
