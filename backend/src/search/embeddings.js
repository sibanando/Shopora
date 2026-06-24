import { getEmbeddingConfig, resolveEmbeddingProvider, isProviderConfigured } from './embeddingConfig.js';
import { getProvider } from './providers.js';

function simpleHash(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export async function getEmbeddingProvider() {
  return resolveEmbeddingProvider();
}

export function localEmbed(text, dims) {
  const vec = new Float32Array(dims);
  const tokens = String(text).toLowerCase().split(/\W+/).filter(Boolean);
  for (const token of tokens) {
    for (let i = 0; i < 3; i++) {
      const idx = simpleHash(`${token}:${i}`) % dims;
      vec[idx] += 1;
    }
  }
  const norm = Math.sqrt(vec.reduce((sum, value) => sum + value * value, 0)) || 1;
  return Array.from(vec, (value) => value / norm);
}

async function openAiEmbed(text, config, { azure = false } = {}) {
  const url = azure
    ? `${config.endpoint.replace(/\/$/, '')}/openai/deployments/${config.deployment}/embeddings?api-version=2024-02-01`
    : 'https://api.openai.com/v1/embeddings';

  const body = azure
    ? { input: text, dimensions: config.dimensions }
    : { model: config.model, input: text, dimensions: config.dimensions };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...(azure ? { 'api-key': config.apiKey } : { Authorization: `Bearer ${config.apiKey}` }),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || data.message || 'Embedding request failed');
  }
  return data.data[0].embedding;
}

async function geminiEmbed(text, config) {
  const model = config.model.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${config.apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${model}`,
      content: { parts: [{ text }] },
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message || 'Gemini embedding failed');
  }
  return data.embedding?.values;
}

async function anthropicVoyageEmbed(text, config) {
  const res = await fetch('https://api.voyageai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: [text],
      model: config.model,
      input_type: 'document',
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || data.message || 'Voyage embedding failed');
  }
  return data.data[0].embedding;
}

async function cohereEmbed(text, config) {
  const res = await fetch('https://api.cohere.com/v1/embed', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      texts: [text],
      model: config.model,
      input_type: 'search_document',
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Cohere embedding failed');
  }
  return data.embeddings[0];
}

const EMBEDDERS = {
  openai: (text, config) => openAiEmbed(text, config),
  azure: (text, config) => openAiEmbed(text, config, { azure: true }),
  gemini: geminiEmbed,
  anthropic: anthropicVoyageEmbed,
  cohere: cohereEmbed,
};

export async function embedText(text) {
  const active = await resolveEmbeddingProvider();
  const config = await getEmbeddingConfig();

  if (active === 'disabled') return null;
  if (active === 'local') return localEmbed(text, config.dimensions);

  const embedder = EMBEDDERS[active];
  if (!embedder) return localEmbed(text, config.dimensions);
  return embedder(text, config);
}

function buildTestConfig(overrides = {}) {
  const providerId = overrides.search_embedding_provider;
  const providerDef = getProvider(providerId);
  return {
    provider: providerId,
    model: overrides.search_embedding_model || getProvider(providerId).defaultModel,
    dimensions: Number(overrides.search_embedding_dimensions || getProvider(providerId).defaultDimensions),
    apiKey: overrides.search_api_key?.trim() || overrides[providerDef.keySetting]?.trim() || '',
    endpoint: overrides.search_azure_endpoint?.trim() || '',
    deployment: overrides.search_azure_deployment?.trim() || '',
  };
}

export async function testEmbeddingConnection(overrides = {}) {
  const saved = await getEmbeddingConfig();
  const providerId = overrides.search_embedding_provider || saved.provider;
  const providerDef = getProvider(providerId);

  if (providerId === 'local') {
    return { ok: true, message: 'Built-in embeddings ready — no API key required.' };
  }
  if (providerId === 'disabled') {
    return { ok: true, message: 'Semantic search is off — keyword search only.' };
  }

  const config = {
    ...saved,
    ...buildTestConfig({ ...overrides, search_embedding_provider: providerId }),
  };
  if (overrides.search_api_key?.trim()) config.apiKey = overrides.search_api_key.trim();
  if (overrides[providerDef.keySetting]?.trim()) config.apiKey = overrides[providerDef.keySetting].trim();

  if (!isProviderConfigured(config)) {
    if (providerId === 'azure') {
      return { ok: false, message: 'Add Azure endpoint, deployment name, and API key.' };
    }
    return { ok: false, message: `Add your ${providerDef.label} API key first.` };
  }

  try {
    let vector;
    if (providerId === 'local') {
      vector = localEmbed('Shopora search connection test', config.dimensions);
    } else {
      const embedder = EMBEDDERS[providerId];
      if (!embedder) throw new Error('Unsupported provider');
      vector = await embedder('Shopora search connection test', config);
    }
    const dims = vector?.length || config.dimensions;
    return {
      ok: true,
      message: `${providerDef.label} connected — ${config.model}, ${dims} dimensions`,
    };
  } catch (err) {
    return { ok: false, message: err.message || 'Connection test failed' };
  }
}

/** @deprecated use testEmbeddingConnection */
export async function testOpenAiConnection(key, model, dimensions) {
  return testEmbeddingConnection({
    search_embedding_provider: 'openai',
    search_api_key: key,
    search_embedding_model: model,
    search_embedding_dimensions: dimensions,
  });
}

export function toVectorLiteral(values) {
  return `[${values.join(',')}]`;
}
