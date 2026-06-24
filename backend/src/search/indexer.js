import { query } from '../db.js';
import { buildProductSearchText } from './productText.js';
import { embedText, getEmbeddingProvider, toVectorLiteral } from './embeddings.js';

export async function indexProductById(productId) {
  const result = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1`,
    [productId]
  );
  if (!result.rows[0]) return { indexed: false, reason: 'not_found' };
  return indexProductRow(result.rows[0]);
}

export async function indexProductRow(product) {
  const searchText = buildProductSearchText(product);
  const provider = await getEmbeddingProvider();

  if (provider === 'disabled') {
    await query(
      `UPDATE products SET search_text = $1, updated_at = NOW() WHERE id = $2`,
      [searchText, product.id]
    );
    return { indexed: false, reason: 'provider_disabled', searchText };
  }

  const embedding = await embedText(searchText);
  if (!embedding) {
    await query(
      `UPDATE products SET search_text = $1, updated_at = NOW() WHERE id = $2`,
      [searchText, product.id]
    );
    return { indexed: false, reason: 'no_embedding', searchText };
  }

  await query(
    `UPDATE products
     SET search_text = $1, embedding = $2::vector, updated_at = NOW()
     WHERE id = $3`,
    [searchText, toVectorLiteral(embedding), product.id]
  );
  return { indexed: true, provider, searchText };
}

export async function indexAllMissingProducts() {
  const result = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.active = TRUE AND (p.embedding IS NULL OR p.search_text IS NULL)`
  );

  let indexed = 0;
  for (const row of result.rows) {
    const outcome = await indexProductRow(row);
    if (outcome.indexed) indexed += 1;
  }
  return { total: result.rows.length, indexed, provider: await getEmbeddingProvider() };
}

export async function reindexAllProducts() {
  const result = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.active = TRUE`
  );

  let indexed = 0;
  let failed = 0;
  for (const row of result.rows) {
    try {
      const outcome = await indexProductRow(row);
      if (outcome.indexed) indexed += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return {
    total: result.rows.length,
    indexed,
    failed,
    provider: await getEmbeddingProvider(),
  };
}

export async function getSearchIndexStats() {
  const result = await query(`
    SELECT
      COUNT(*) FILTER (WHERE active = TRUE) AS active_products,
      COUNT(*) FILTER (WHERE active = TRUE AND embedding IS NOT NULL) AS indexed_products
    FROM products
  `);
  return {
    activeProducts: Number(result.rows[0].active_products),
    indexedProducts: Number(result.rows[0].indexed_products),
    provider: await getEmbeddingProvider(),
  };
}
