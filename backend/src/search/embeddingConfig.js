import { query } from '../db.js';
import {
  getProvider,
  getAllKeySettings,
  getAllSecretKeys,
  getDefaultDimensions,
  getDefaultModel,
} from './providers.js';

const CONFIG_KEYS = [
  'search_embedding_provider',
  'search_embedding_model',
  'search_embedding_dimensions',
  'search_azure_endpoint',
  'search_azure_deployment',
  ...getAllKeySettings(),
];

const SECRET_KEYS = new Set(getAllSecretKeys());

let cache = null;
let cacheAt = 0;
const CACHE_TTL_MS = 5000;

export function invalidateEmbeddingConfig() {
  cache = null;
  cacheAt = 0;
}

async function loadRawSettings() {
  const result = await query(
    `SELECT key, value FROM site_settings WHERE key = ANY($1)`,
    [CONFIG_KEYS]
  );
  const settings = {
    search_embedding_provider: 'local',
    search_embedding_model: 'text-embedding-3-small',
    search_embedding_dimensions: '384',
    search_azure_endpoint: '',
    search_azure_deployment: '',
  };
  for (const key of getAllKeySettings()) settings[key] = '';
  for (const row of result.rows) settings[row.key] = row.value;
  return settings;
}

function readApiKey(settings, providerDef) {
  if (!providerDef.keySetting) return '';
  const fromDb = settings[providerDef.keySetting]?.trim();
  if (fromDb) return fromDb;
  if (providerDef.envKey && process.env[providerDef.envKey]?.trim()) {
    return process.env[providerDef.envKey].trim();
  }
  return '';
}

export async function getEmbeddingConfig() {
  if (cache && Date.now() - cacheAt < CACHE_TTL_MS) return cache;

  const settings = await loadRawSettings();
  const providerId =
    settings.search_embedding_provider || process.env.SEARCH_EMBEDDING_PROVIDER || 'local';
  const providerDef = getProvider(providerId);
  const model =
    settings.search_embedding_model ||
    process.env.SEARCH_EMBEDDING_MODEL ||
    getDefaultModel(providerId);
  const dimensions = Number(
    settings.search_embedding_dimensions ||
      process.env.SEARCH_EMBEDDING_DIMENSIONS ||
      getDefaultDimensions(providerId)
  );

  cache = {
    provider: providerId,
    model,
    dimensions,
    apiKey: readApiKey(settings, providerDef),
    endpoint: settings.search_azure_endpoint?.trim() || process.env.AZURE_OPENAI_ENDPOINT?.trim() || '',
    deployment:
      settings.search_azure_deployment?.trim() || process.env.AZURE_OPENAI_DEPLOYMENT?.trim() || '',
    settings,
  };
  cacheAt = Date.now();
  return cache;
}

export function isProviderConfigured(config) {
  const def = getProvider(config.provider);
  if (!def.needsKey) return true;
  if (config.provider === 'azure') {
    return Boolean(config.apiKey && config.endpoint && config.deployment);
  }
  return Boolean(config.apiKey);
}

export async function resolveEmbeddingProvider() {
  const config = await getEmbeddingConfig();
  if (config.provider === 'disabled') return 'disabled';
  if (config.provider === 'local') return 'local';
  if (isProviderConfigured(config)) return config.provider;
  return 'local';
}

export function maskEmbeddingSettings(settings) {
  const out = { ...settings };
  for (const key of SECRET_KEYS) {
    const flag = key.replace('_api_key', '_api_key_configured');
    out[flag] = Boolean(out[key]?.trim());
    delete out[key];
  }
  return out;
}

export function stripSecretSettings(settings) {
  const out = { ...settings };
  for (const key of SECRET_KEYS) delete out[key];
  for (const key of Object.keys(out)) {
    if (key.endsWith('_api_key_configured')) delete out[key];
  }
  return out;
}

export async function saveEmbeddingSettings(payload) {
  const current = await loadRawSettings();
  const providerId = payload.search_embedding_provider ?? current.search_embedding_provider;
  const providerDef = getProvider(providerId);

  let model = payload.search_embedding_model ?? current.search_embedding_model;
  let dimensions = payload.search_embedding_dimensions ?? current.search_embedding_dimensions;

  if (payload.search_embedding_provider && !payload.search_embedding_model) {
    model = getDefaultModel(providerId);
  }
  if (payload.search_embedding_provider && !payload.search_embedding_dimensions) {
    dimensions = String(getDefaultDimensions(providerId));
  }

  const toSave = {
    search_embedding_provider: providerId,
    search_embedding_model: model || getDefaultModel(providerId),
    search_embedding_dimensions: String(dimensions || getDefaultDimensions(providerId)),
  };

  if (payload.search_azure_endpoint !== undefined) {
    toSave.search_azure_endpoint = String(payload.search_azure_endpoint).trim();
  }
  if (payload.search_azure_deployment !== undefined) {
    toSave.search_azure_deployment = String(payload.search_azure_deployment).trim();
  }

  const newKey = payload.search_api_key?.trim();
  if (newKey && providerDef.keySetting) {
    toSave[providerDef.keySetting] = newKey;
  }

  for (const key of getAllKeySettings()) {
    if (payload[key]?.trim()) toSave[key] = payload[key].trim();
  }

  for (const [key, value] of Object.entries(toSave)) {
    await query(
      `INSERT INTO site_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, value]
    );
  }

  invalidateEmbeddingConfig();
  return getEmbeddingConfig();
}
