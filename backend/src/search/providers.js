/** Embedding provider catalog — add new providers here. */

export const PROVIDER_IDS = [
  'local',
  'openai',
  'gemini',
  'anthropic',
  'azure',
  'cohere',
  'disabled',
];

export const PROVIDERS = {
  local: {
    id: 'local',
    label: 'Built-in',
    description: 'Free · offline · good for demos',
    needsKey: false,
    defaultModel: '',
    defaultDimensions: 384,
    docsUrl: null,
    keyHint: null,
    extraFields: [],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    description: 'GPT embeddings · industry standard',
    needsKey: true,
    keySetting: 'search_openai_api_key',
    envKey: 'OPENAI_API_KEY',
    defaultModel: 'text-embedding-3-small',
    defaultDimensions: 1536,
    docsUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-…',
    extraFields: [],
  },
  gemini: {
    id: 'gemini',
    label: 'Google Gemini',
    description: 'Gemini embedding models',
    needsKey: true,
    keySetting: 'search_gemini_api_key',
    envKey: 'GEMINI_API_KEY',
    defaultModel: 'text-embedding-004',
    defaultDimensions: 768,
    docsUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AI…',
    extraFields: [],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic / Voyage',
    description: 'Claude ecosystem · Voyage AI embeddings',
    needsKey: true,
    keySetting: 'search_anthropic_api_key',
    envKey: 'VOYAGE_API_KEY',
    defaultModel: 'voyage-3-lite',
    defaultDimensions: 512,
    docsUrl: 'https://www.voyageai.com/',
    keyHint: 'pa-…',
    extraFields: [],
    note: 'Anthropic does not offer a public embeddings API. Shopora uses Voyage AI — the recommended embedding partner for Claude workflows.',
  },
  azure: {
    id: 'azure',
    label: 'Azure OpenAI',
    description: 'Enterprise Azure-hosted models',
    needsKey: true,
    keySetting: 'search_azure_api_key',
    envKey: 'AZURE_OPENAI_API_KEY',
    endpointSetting: 'search_azure_endpoint',
    deploymentSetting: 'search_azure_deployment',
    defaultModel: 'text-embedding-3-small',
    defaultDimensions: 1536,
    docsUrl: 'https://portal.azure.com/',
    keyHint: 'Azure API key',
    extraFields: ['endpoint', 'deployment'],
  },
  cohere: {
    id: 'cohere',
    label: 'Cohere',
    description: 'Multilingual embed models',
    needsKey: true,
    keySetting: 'search_cohere_api_key',
    envKey: 'COHERE_API_KEY',
    defaultModel: 'embed-english-v3.0',
    defaultDimensions: 1024,
    docsUrl: 'https://dashboard.cohere.com/api-keys',
    keyHint: 'cohere…',
    extraFields: [],
  },
  disabled: {
    id: 'disabled',
    label: 'Off',
    description: 'Keyword search only',
    needsKey: false,
    defaultModel: '',
    defaultDimensions: 384,
    docsUrl: null,
    keyHint: null,
    extraFields: [],
  },
};

export function getProvider(id) {
  return PROVIDERS[id] || PROVIDERS.local;
}

export function getProviderCatalog() {
  return PROVIDER_IDS.map((id) => {
    const p = PROVIDERS[id];
    return {
      id: p.id,
      label: p.label,
      description: p.description,
      needsKey: p.needsKey,
      defaultModel: p.defaultModel,
      defaultDimensions: p.defaultDimensions,
      docsUrl: p.docsUrl,
      keyHint: p.keyHint,
      extraFields: p.extraFields || [],
      note: p.note || null,
    };
  });
}

export function getAllKeySettings() {
  return PROVIDER_IDS.map((id) => PROVIDERS[id].keySetting).filter(Boolean);
}

export function getAllSecretKeys() {
  return getAllKeySettings();
}

export function getDefaultDimensions(providerId) {
  return getProvider(providerId).defaultDimensions || 384;
}

export function getDefaultModel(providerId) {
  return getProvider(providerId).defaultModel || '';
}
