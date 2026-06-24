import { query } from '../db.js';

const SEARCH_SETTINGS = [
  ['search_mode', 'hybrid'],
  ['search_semantic_enabled', 'true'],
  ['search_min_score', '0.15'],
  ['search_embedding_provider', 'local'],
  ['search_embedding_model', 'text-embedding-3-small'],
  ['search_embedding_dimensions', '384'],
  ['search_openai_api_key', ''],
  ['search_gemini_api_key', ''],
  ['search_anthropic_api_key', ''],
  ['search_azure_api_key', ''],
  ['search_azure_endpoint', ''],
  ['search_azure_deployment', ''],
  ['search_cohere_api_key', ''],
];

export async function migrateSearch() {
  await query('CREATE EXTENSION IF NOT EXISTS vector');

  await query(`
    ALTER TABLE products
    ADD COLUMN IF NOT EXISTS search_text TEXT
  `);

  await query(`
    ALTER TABLE products
    ADD COLUMN IF NOT EXISTS embedding vector(384)
  `);

  await query(`
    CREATE INDEX IF NOT EXISTS idx_products_search_tsv
    ON products USING gin (
      to_tsvector('english', coalesce(search_text, name, ''))
    )
  `);

  for (const [key, value] of SEARCH_SETTINGS) {
    await query(
      `INSERT INTO site_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO NOTHING`,
      [key, value]
    );
  }
}

export async function ensureEmbeddingDimensions(dimensions) {
  const dims = Number(dimensions) || 384;
  const applied = await query(
    `SELECT value FROM site_settings WHERE key = 'search_embedding_dimensions_applied'`
  );
  if (applied.rows[0]?.value === String(dims)) return false;

  await query('UPDATE products SET embedding = NULL WHERE embedding IS NOT NULL');
  await query(`ALTER TABLE products ALTER COLUMN embedding TYPE vector(${dims})`);
  await query(
    `INSERT INTO site_settings (key, value) VALUES ('search_embedding_dimensions_applied', $1)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [String(dims)]
  );
  return true;
}

export async function getSearchSettings() {
  const keys = [
    ...SEARCH_SETTINGS.map(([k]) => k),
    'search_placeholder',
  ];
  const result = await query(
    `SELECT key, value FROM site_settings WHERE key = ANY($1)`,
    [keys]
  );
  const settings = {
    search_mode: 'hybrid',
    search_semantic_enabled: 'true',
    search_min_score: '0.15',
    search_embedding_provider: 'local',
    search_embedding_model: 'text-embedding-3-small',
    search_embedding_dimensions: '384',
  };
  for (const row of result.rows) settings[row.key] = row.value;
  return settings;
}
