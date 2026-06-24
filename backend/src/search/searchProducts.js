import { query } from '../db.js';
import { embedText, getEmbeddingProvider, toVectorLiteral } from './embeddings.js';
import { getSearchSettings } from '../migrations/search.js';
import { formatProduct } from '../routes/products.js';

export async function searchProducts({ q, mode, category, deal, bestseller, under50, fresh }) {
  const settings = await getSearchSettings();
  const semanticEnabled = settings.search_semantic_enabled !== 'false';
  const effectiveMode = mode || settings.search_mode || 'hybrid';
  const minScore = Number(settings.search_min_score) || 0.15;
  const provider = await getEmbeddingProvider();

  function buildFilterClause() {
    const filters = [];
    const filterParams = [];
    const addFilter = (sql, value) => {
      filterParams.push(value);
      filters.push(sql.replace('$N', `$${filterParams.length}`));
    };
    if (category && category !== 'all') addFilter(`c.slug = $N`, category);
    if (deal === 'true') filters.push(`p.deal = TRUE`);
    if (bestseller === 'true') filters.push(`p.badge = 'Bestseller'`);
    if (under50 === 'true') filters.push(`p.price < 50`);
    if (fresh === 'true') filters.push(`p.badge = 'Fresh'`);
    return {
      whereClause: ['p.active = TRUE', ...filters].join(' AND '),
      filterParams,
    };
  }

  const { whereClause, filterParams } = buildFilterClause();
  const term = String(q || '').trim();

  if (!term) {
    const result = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${whereClause}
       ORDER BY p.name
       LIMIT 100`,
      filterParams
    );
    return { products: result.rows.map(formatProduct), mode: 'browse' };
  }

  const useSemantic =
    semanticEnabled &&
    provider !== 'disabled' &&
    (effectiveMode === 'semantic' || effectiveMode === 'hybrid');

  if (!useSemantic || effectiveMode === 'keyword') {
    const params = [...filterParams, `%${term.toLowerCase()}%`];
    const likeParam = `$${params.length}`;
    const result = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${whereClause}
         AND (
           LOWER(p.name) LIKE ${likeParam}
           OR LOWER(c.name) LIKE ${likeParam}
           OR LOWER(COALESCE(p.search_text, '')) LIKE ${likeParam}
         )
       ORDER BY p.name
       LIMIT 50`,
      params
    );
    return { products: result.rows.map(formatProduct), mode: 'keyword' };
  }

  try {
    const queryEmbedding = await embedText(term);
    if (!queryEmbedding) throw new Error('embedding_unavailable');

    const params = [...filterParams, toVectorLiteral(queryEmbedding)];
    const vectorParam = `$${params.length}`;

    if (effectiveMode === 'semantic') {
      params.push(minScore);
      const minParam = `$${params.length}`;
      const result = await query(
        `SELECT p.*, c.slug AS category_slug, c.name AS category_name,
                (1 - (p.embedding <=> ${vectorParam}::vector)) AS score
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE ${whereClause}
           AND p.embedding IS NOT NULL
           AND (1 - (p.embedding <=> ${vectorParam}::vector)) >= ${minParam}
         ORDER BY p.embedding <=> ${vectorParam}::vector
         LIMIT 50`,
        params
      );
      return { products: result.rows.map(formatProduct), mode: 'semantic' };
    }

    params.push(term);
    const textParam = `$${params.length}`;
    params.push(minScore);
    const minParam = `$${params.length}`;
    const result = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name,
              (
                0.55 * (1 - (p.embedding <=> ${vectorParam}::vector)) +
                0.45 * ts_rank(
                  to_tsvector('english', coalesce(p.search_text, p.name, '')),
                  plainto_tsquery('english', ${textParam})
                )
              ) AS score
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${whereClause}
         AND p.embedding IS NOT NULL
         AND (
           (1 - (p.embedding <=> ${vectorParam}::vector)) >= ${minParam}
           OR to_tsvector('english', coalesce(p.search_text, p.name, ''))
              @@ plainto_tsquery('english', ${textParam})
         )
       ORDER BY score DESC
       LIMIT 50`,
      params
    );
    return { products: result.rows.map(formatProduct), mode: 'hybrid' };
  } catch {
    const fallbackParams = [...filterParams, `%${term.toLowerCase()}%`];
    const likeParam = `$${fallbackParams.length}`;
    const result = await query(
      `SELECT p.*, c.slug AS category_slug, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${whereClause}
         AND (
           LOWER(p.name) LIKE ${likeParam}
           OR LOWER(c.name) LIKE ${likeParam}
           OR LOWER(COALESCE(p.search_text, '')) LIKE ${likeParam}
         )
       ORDER BY p.name
       LIMIT 50`,
      fallbackParams
    );
    return { products: result.rows.map(formatProduct), mode: 'keyword_fallback' };
  }
}
