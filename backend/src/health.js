import { query } from './db.js';
import { getSearchIndexStats } from './search/indexer.js';

export async function runHealthChecks() {
  const checks = { api: 'healthy', database: 'down' };
  let productCount = 0;

  try {
    const dbResult = await query('SELECT 1 AS ok');
    if (dbResult.rows[0]?.ok === 1) checks.database = 'connected';

    const countResult = await query('SELECT COUNT(*)::int AS count FROM products WHERE active = TRUE');
    productCount = countResult.rows[0]?.count ?? 0;
    checks.products = productCount > 0 ? 'ok' : 'empty';
  } catch {
    checks.database = 'down';
    checks.products = 'unknown';
  }

  const degraded = checks.database !== 'connected';
  let searchIndex = null;
  if (!degraded) {
    try {
      searchIndex = await getSearchIndexStats();
    } catch {
      searchIndex = null;
    }
  }

  return {
    status: degraded ? 'degraded' : 'ok',
    service: 'shopora-backend',
    checks,
    productCount,
    searchIndex,
    timestamp: new Date().toISOString(),
  };
}
