import { api } from './api.js';
import { showToast, setButtonLoading } from './toast.js';
import { navState, pageHeader, statusBadge } from './nav-state.js';

function isProviderKeyConfigured(s, providerId) {
  const map = {
    openai: 'search_openai_api_key_configured',
    gemini: 'search_gemini_api_key_configured',
    anthropic: 'search_anthropic_api_key_configured',
    azure: 'search_azure_api_key_configured',
    cohere: 'search_cohere_api_key_configured',
  };
  return Boolean(s[map[providerId]]);
}

function providerNeedsKey(providerId, catalog) {
  return catalog.find((p) => p.id === providerId)?.needsKey;
}

function searchPanelHTML(s, searchStatus, catalog) {
  const provider = s.search_embedding_provider || 'local';
  const semanticOn = s.search_semantic_enabled !== 'false';
  const indexed = searchStatus?.indexedProducts ?? 0;
  const total = searchStatus?.activeProducts ?? 0;
  const pct = total ? Math.round((indexed / total) * 100) : 0;
  const indexComplete = total > 0 && indexed >= total;
  const activeProvider = searchStatus?.configuredProvider || provider;
  const providerMeta = catalog.find((p) => p.id === activeProvider) || catalog[0] || {};
  const keyOk = searchStatus?.apiKeyConfigured || isProviderKeyConfigured(s, activeProvider);
  const needsKey = providerNeedsKey(provider, catalog) && !keyOk;
  const needsReindex = !indexComplete && semanticOn && provider !== 'disabled';
  const providerLabel = searchStatus?.providerLabel || providerMeta.label || activeProvider;

  const cards = catalog.length
    ? catalog.map((p) => providerCard(p.id, provider, p.label, p.description)).join('')
    : providerCard('local', provider, 'Built-in', 'Free · offline');

  return `
    <div class="panel search-panel">
      <div class="search-panel-head">
        <div>
          <h3>Smart search</h3>
          <p class="hint search-subtitle">Control how customers find products — placeholder text, AI matching, and your embedding provider.</p>
        </div>
        <span class="search-status-pill ${indexComplete && !needsKey ? 'ok' : needsKey ? 'warn' : 'pending'}">
          ${needsKey ? 'Setup needed' : indexComplete ? 'Index ready' : `${indexed}/${total} indexed`}
        </span>
      </div>

      <div class="search-overview">
        <div class="search-stat">
          <span>Products indexed</span>
          <strong>${indexed}<small> / ${total}</small></strong>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
        </div>
        <div class="search-stat">
          <span>Active engine</span>
          <strong>${esc(providerLabel)}</strong>
          <small>${esc(searchStatus?.model || s.search_embedding_model || '—')}</small>
        </div>
        <div class="search-stat">
          <span>Credentials</span>
          <strong class="${keyOk || !providerNeedsKey(provider, catalog) ? 'ok-text' : 'warn-text'}">${!providerNeedsKey(provider, catalog) ? 'Not required' : keyOk ? 'Saved' : 'Not set'}</strong>
          <small>${semanticOn ? 'Smart search on' : 'Smart search off'}</small>
        </div>
      </div>

      ${needsKey ? `<div class="search-alert">Select <strong>${esc(providerMeta.label || provider)}</strong> below and add your API credentials to enable AI search.</div>` : ''}
      ${needsReindex && !needsKey ? '<div class="search-alert search-alert--info">Some products are not indexed yet. Save settings or tap <strong>Rebuild search index</strong>.</div>' : ''}

      <script type="application/json" id="provider-catalog-data">${JSON.stringify(catalog).replace(/<\//g, '<\\/')}</script>
      <form id="search-unified-form" class="search-form">
        <section class="search-section">
          <h4>Storefront search bar</h4>
          <label class="full-width">Placeholder text
            <input name="search_placeholder" value="${esc(s.search_placeholder || 'Search for products, brands and more')}" />
          </label>
          <label class="check-row">
            <input name="search_semantic_enabled" type="checkbox" ${semanticOn ? 'checked' : ''} />
            <span><strong>Smart search</strong> — understand meaning, not just exact words (e.g. “breakfast eggs” finds eggs)</span>
          </label>
          <label>Matching style
            <select name="search_mode" id="search-mode-select">
              <option value="hybrid" ${!s.search_mode || s.search_mode === 'hybrid' ? 'selected' : ''}>Hybrid — smart + keyword (recommended)</option>
              <option value="semantic" ${s.search_mode === 'semantic' ? 'selected' : ''}>Semantic — meaning only</option>
              <option value="keyword" ${s.search_mode === 'keyword' ? 'selected' : ''}>Keyword — exact text match</option>
            </select>
          </label>
        </section>

        <section class="search-section">
          <h4>AI embedding provider</h4>
          <p class="hint section-hint">Choose who generates search vectors. Built-in works offline; cloud providers need an API key from their dashboard.</p>
          <div class="provider-cards provider-cards--wide" role="radiogroup" aria-label="Embedding provider">
            ${cards}
          </div>

          <div id="provider-config" class="provider-config ${providerNeedsKey(provider, catalog) ? '' : 'hidden'}">
            <div class="provider-config-head">
              <h5 id="provider-config-title">${esc(providerMeta.label || 'Provider')} settings</h5>
              <a id="provider-docs-link" class="hint docs-link ${providerMeta.docsUrl ? '' : 'hidden'}" href="${esc(providerMeta.docsUrl || '#')}" target="_blank" rel="noopener">Get API key ↗</a>
            </div>
            <p id="provider-config-note" class="hint provider-note ${providerMeta.note ? '' : 'hidden'}">${esc(providerMeta.note || '')}</p>
            <div class="form-grid">
              <div id="azure-fields" class="azure-fields full-width ${provider === 'azure' ? '' : 'hidden'}">
                <label>Azure endpoint URL
                  <input name="search_azure_endpoint" value="${esc(s.search_azure_endpoint || '')}" placeholder="https://your-resource.openai.azure.com" />
                </label>
                <label>Deployment name
                  <input name="search_azure_deployment" value="${esc(s.search_azure_deployment || '')}" placeholder="text-embedding-3-small" />
                </label>
              </div>
              <label class="full-width" id="api-key-label">API key
                <div class="input-with-action">
                  <input name="search_api_key" id="provider-key-input" type="password" autocomplete="new-password"
                    placeholder="${isProviderKeyConfigured(s, provider) ? 'Saved — enter only to replace' : 'Paste API key…'}" />
                  <button type="button" class="btn btn-sm" id="toggle-api-key">Show</button>
                </div>
              </label>
              <label>Model
                <input name="search_embedding_model" id="embedding-model-input" value="${esc(s.search_embedding_model || providerMeta.defaultModel || '')}" placeholder="${esc(providerMeta.defaultModel || '')}" />
              </label>
              <label>Vector size
                <input name="search_embedding_dimensions" id="embedding-dims-input" type="number" min="128" max="3072"
                  value="${esc(s.search_embedding_dimensions || providerMeta.defaultDimensions || '384')}" />
              </label>
            </div>
            <div class="inline-actions">
              <button type="button" class="btn" id="test-provider">Test connection</button>
              <span id="test-provider-result" class="test-result" aria-live="polite"></span>
            </div>
          </div>
        </section>

        <details class="search-advanced">
          <summary>Advanced options</summary>
          <label>Minimum match score (0–1)
            <input name="search_min_score" type="number" step="0.01" min="0" max="1" value="${esc(s.search_min_score || '0.15')}" />
          </label>
          <p class="hint">Lower = more results, higher = stricter matches. Default 0.15 works well for grocery.</p>
        </details>

        <div class="search-form-actions">
          <button type="submit" class="btn primary" id="save-search-btn">Save search settings</button>
          <button type="button" class="btn" id="reindex-search">Rebuild search index</button>
        </div>
        <p id="search-save-status" class="hint save-status" aria-live="polite"></p>
      </form>
    </div>`;
}

function providerCard(value, current, title, desc) {
  const selected = (current || 'local') === value ? 'selected' : '';
  return `
    <label class="provider-card ${selected}">
      <input type="radio" name="search_embedding_provider" value="${value}" ${selected ? 'checked' : ''} />
      <span class="provider-card-title">${title}</span>
      <span class="provider-card-desc">${desc}</span>
    </label>`;
}

export async function storefrontView() {
  const [data, searchStatus, providerData] = await Promise.all([
    api('/api/admin/storefront'),
    api('/api/admin/storefront/search/status').catch(() => null),
    api('/api/admin/storefront/search/providers').catch(() => ({ providers: [] })),
  ]);
  const s = data.settings;
  const catalog = providerData.providers || [];

  let manageProductsHTML = '';
  if (navState.manageLocationId) {
    const locProducts = await api(`/api/admin/locations/${navState.manageLocationId}/products`);
    manageProductsHTML = `
      <div class="panel" id="manage-location-products">
        <div class="panel-head">
          <h3>Manage products — ${esc(locProducts.location.label)}</h3>
          <button type="button" class="btn" id="close-manage-products">Close</button>
        </div>
        <p class="panel-desc">Assigned products appear on the storefront when customers select this location. Empty catalog shows all products.</p>
        <form id="location-products-form">
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Assign</th><th>Product</th><th>Price override</th><th>Stock override</th><th>Sort</th></tr></thead>
              <tbody>${locProducts.products
                .map(
                  (p) => `
                <tr>
                  <td class="text-center"><input type="checkbox" name="assigned" data-product-id="${p.id}" ${p.assigned ? 'checked' : ''} /></td>
                  <td><strong>${esc(p.name)}</strong> <span class="cell-muted">₹${p.price}</span></td>
                  <td><input type="number" step="0.01" data-price-override="${p.id}" value="${p.priceOverride ?? ''}" placeholder="Default" /></td>
                  <td><input type="number" data-stock-override="${p.id}" value="${p.stockOverride ?? ''}" placeholder="Default" /></td>
                  <td><input type="number" data-sort-order="${p.id}" value="${p.sortOrder || 0}" style="width:4.5rem" /></td>
                </tr>`
                )
                .join('')}</tbody>
            </table>
          </div>
          <div class="form-actions"><button type="submit" class="btn primary">Save catalog</button></div>
        </form>
      </div>`;
  }

  return `
    ${pageHeader('Storefront', 'Control site copy, delivery zones, promos, search, and customer-facing content.')}

    <div class="panel">
      <div class="panel-head"><h3>Site settings</h3></div>
      <p class="panel-desc">Headings, footer text, and default delivery pricing shown on the storefront.</p>
      <form id="settings-form" class="form-grid form-grid--3">
        <label>Products heading<input name="products_heading" value="${esc(s.products_heading)}" /></label>
        <label>Categories heading<input name="categories_heading" value="${esc(s.categories_heading)}" /></label>
        <label>Footer tagline<input name="footer_tagline" value="${esc(s.footer_tagline)}" /></label>
        <label>Free delivery min (₹)<input name="free_delivery_threshold" type="number" value="${esc(s.free_delivery_threshold)}" /></label>
        <label>Delivery fee (₹)<input name="delivery_fee" type="number" value="${esc(s.delivery_fee)}" /></label>
        <label>Bulk discount min items<input name="bulk_discount_min_items" type="number" value="${esc(s.bulk_discount_min_items)}" /></label>
        <label>Max bulk discount (₹)<input name="bulk_discount_max" type="number" value="${esc(s.bulk_discount_max)}" /></label>
        <label>Default delivery mins<input name="default_delivery_mins" type="number" value="${esc(s.default_delivery_mins)}" /></label>
        <div class="form-actions"><button type="submit" class="btn primary">Save settings</button></div>
      </form>
    </div>

    ${searchPanelHTML(s, searchStatus, catalog)}

    <div class="panel">
      <div class="panel-head"><h3>Payment options</h3></div>
      <p class="panel-desc">Configure checkout payment methods and labels.</p>
      <form id="payment-settings-form" class="form-grid form-grid--3">
        <label class="check"><input name="cod_enabled" type="checkbox" ${s.cod_enabled !== 'false' ? 'checked' : ''} /> Enable Cash on Delivery</label>
        <label>COD label<input name="cod_label" value="${esc(s.cod_label || 'Cash on Delivery')}" /></label>
        <label class="check"><input name="online_payment_enabled" type="checkbox" ${s.online_payment_enabled === 'true' ? 'checked' : ''} /> Show online payment option</label>
        <label>Online payment label<input name="online_payment_label" value="${esc(s.online_payment_label || 'Pay Online (UPI/Card)')}" /></label>
        <div class="form-actions"><button type="submit" class="btn primary">Save payment settings</button></div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>WhatsApp integration</h3></div>
      <p class="panel-desc">Order confirmations and customer support via WhatsApp.</p>
      <form id="whatsapp-settings-form" class="form-grid">
        <label class="check"><input name="whatsapp_enabled" type="checkbox" ${s.whatsapp_enabled !== 'false' ? 'checked' : ''} /> Enable WhatsApp</label>
        <label class="check"><input name="whatsapp_show_floating" type="checkbox" ${s.whatsapp_show_floating !== 'false' ? 'checked' : ''} /> Show floating button on storefront</label>
        <label>WhatsApp number<input name="whatsapp_number" value="${esc(s.whatsapp_number || '')}" placeholder="919876543210 (country code, no +)" /></label>
        <label>Button label<input name="whatsapp_button_label" value="${esc(s.whatsapp_button_label || 'Chat on WhatsApp')}" /></label>
        <label class="full-width">Default help message<textarea name="whatsapp_help_message" rows="2">${esc(s.whatsapp_help_message || 'Hi Shopora, I need help with my order.')}</textarea></label>
        <label class="full-width">Order confirmation template<textarea name="whatsapp_order_template" rows="3" placeholder="Use {order_id}, {total}, {payment_method}">${esc(s.whatsapp_order_template || 'Hi Shopora, I placed order {order_id} for ₹{total}. Payment: {payment_method}. Please confirm.')}</textarea></label>
        <div class="form-actions"><button type="submit" class="btn primary">Save WhatsApp settings</button></div>
      </form>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3>Promo banners</h3>
        <button type="button" class="btn primary" id="add-promo">+ Add promo</button>
      </div>
      <div class="panel-nested hidden" id="promo-form-panel">
        <form id="promo-form" class="form-grid form-grid--3">
          <input type="hidden" name="id" />
          <label>Title<input name="title" required /></label>
          <label>Subtitle<input name="subtitle" /></label>
          <label>Tag<input name="tag" value="Limited offer" /></label>
          <label class="full-width">Gradient CSS<input name="gradient" placeholder="linear-gradient(...)" /></label>
          <label>Sort order<input name="sortOrder" type="number" value="0" /></label>
          <label class="check"><input name="active" type="checkbox" checked /> Active</label>
          <div class="form-actions">
            <button type="submit" class="btn primary">Save promo</button>
            <button type="button" class="btn" id="cancel-promo">Cancel</button>
          </div>
        </form>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Title</th><th>Subtitle</th><th class="text-center">Order</th><th class="text-center">Status</th><th class="action-col">Actions</th></tr></thead>
          <tbody>${data.promos.map((p) => `
            <tr>
              <td><strong>${esc(p.title)}</strong></td>
              <td class="cell-muted">${esc(p.subtitle)}</td>
              <td class="text-center cell-numeric">${p.sortOrder}</td>
              <td class="text-center">${statusBadge(p.active)}</td>
              <td class="action-col"><span class="action-group">
                <button type="button" class="link edit-promo" data-id="${p.id}">Edit</button>
                <button type="button" class="link del-promo" data-id="${p.id}">Hide</button>
              </span></td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>

    ${manageProductsHTML}

    <div class="panel">
      <div class="panel-head">
        <h3>Delivery locations</h3>
        <button type="button" class="btn primary" id="add-location">+ Add location</button>
      </div>
      <p class="panel-desc">Delivery zones shown in the location picker. Use Insights for analytics and Products for per-location catalog.</p>
      <div class="panel-nested hidden" id="location-form-panel">
        <form id="location-form" class="form-grid form-grid--3">
          <input type="hidden" name="id" />
          <label>Slug<input name="slug" required placeholder="kor" /></label>
          <label>Label<input name="label" required /></label>
          <label>Delivery mins<input name="deliveryMins" type="number" value="15" /></label>
          <label>Sort order<input name="sortOrder" type="number" value="0" /></label>
          <label class="check"><input name="active" type="checkbox" checked /> Active</label>
          <div class="form-actions"><button type="submit" class="btn primary">Save location</button></div>
        </form>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Label</th><th>Slug</th><th class="text-center">Mins</th><th class="text-center">Status</th><th class="action-col">Actions</th></tr></thead>
          <tbody>${data.locations.map((l) => `
            <tr>
              <td><strong>${esc(l.label)}</strong></td>
              <td class="cell-muted">${esc(l.slug)}</td>
              <td class="text-center cell-numeric">${l.deliveryMins}</td>
              <td class="text-center">${statusBadge(l.active)}</td>
              <td class="action-col"><span class="action-group">
                <button type="button" class="link location-insights" data-id="${l.id}">Insights</button>
                <button type="button" class="link manage-location-products" data-id="${l.id}">Products</button>
                <button type="button" class="link edit-location" data-id="${l.id}">Edit</button>
                <button type="button" class="link del-location" data-id="${l.id}">Hide</button>
              </span></td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3>Filter chips</h3>
        <button type="button" class="btn primary" id="add-chip">+ Add filter</button>
      </div>
      <div class="panel-nested hidden" id="chip-form-panel">
        <form id="chip-form" class="form-grid form-grid--3">
          <input type="hidden" name="id" />
          <label>Slug<input name="slug" required placeholder="deal" /></label>
          <label>Label<input name="label" required /></label>
          <label>Sort order<input name="sortOrder" type="number" value="0" /></label>
          <label class="check"><input name="active" type="checkbox" checked /> Active</label>
          <div class="form-actions"><button type="submit" class="btn primary">Save filter</button></div>
        </form>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Label</th><th>Slug</th><th class="text-center">Order</th><th class="text-center">Status</th><th class="action-col">Actions</th></tr></thead>
          <tbody>${data.filterChips.map((c) => `
            <tr>
              <td><strong>${esc(c.label)}</strong></td>
              <td class="cell-muted">${esc(c.slug)}</td>
              <td class="text-center cell-numeric">${c.sortOrder}</td>
              <td class="text-center">${statusBadge(c.active)}</td>
              <td class="action-col"><span class="action-group">
                <button type="button" class="link edit-chip" data-id="${c.id}">Edit</button>
                <button type="button" class="link del-chip" data-id="${c.id}">Hide</button>
              </span></td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3>Trust badges</h3>
        <button type="button" class="btn primary" id="add-badge">+ Add badge</button>
      </div>
      <div class="panel-nested hidden" id="badge-form-panel">
        <form id="badge-form" class="form-grid form-grid--3">
          <input type="hidden" name="id" />
          <label>Icon (emoji)<input name="icon" value="⚡" /></label>
          <label>Title<input name="title" required /></label>
          <label>Subtitle<input name="subtitle" /></label>
          <label>Sort order<input name="sortOrder" type="number" value="0" /></label>
          <label class="check"><input name="active" type="checkbox" checked /> Active</label>
          <div class="form-actions"><button type="submit" class="btn primary">Save badge</button></div>
        </form>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th class="text-center">Icon</th><th>Title</th><th>Subtitle</th><th class="text-center">Status</th><th class="action-col">Actions</th></tr></thead>
          <tbody>${data.trustBadges.map((b) => `
            <tr>
              <td class="text-center"><span class="cell-icon">${b.icon}</span></td>
              <td><strong>${esc(b.title)}</strong></td>
              <td class="cell-muted">${esc(b.subtitle)}</td>
              <td class="text-center">${statusBadge(b.active)}</td>
              <td class="action-col"><span class="action-group">
                <button type="button" class="link edit-badge" data-id="${b.id}">Edit</button>
                <button type="button" class="link del-badge" data-id="${b.id}">Hide</button>
              </span></td>
            </tr>`).join('')}</tbody>
        </table>
      </div>
    </div>`;
}

function esc(v) {
  return String(v ?? '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function bindStorefrontEvents(navigate) {
  const refresh = () => {
    if (typeof navigate === 'function') navigate();
    else navigate.refresh?.();
  };
  const goInsights = (id) => {
    if (typeof navigate === 'object' && navigate.goLocationInsights) {
      navigate.goLocationInsights(id);
    }
  };
  const goManageProducts = (id) => {
    if (typeof navigate === 'object' && navigate.goManageProducts) {
      navigate.goManageProducts(id);
    }
  };
  const catalogEl = document.getElementById('provider-catalog-data');
  const catalog = catalogEl ? JSON.parse(catalogEl.textContent || '[]') : [];

  function readSearchPayload(fd) {
    const payload = {
      search_placeholder: fd.get('search_placeholder'),
      search_semantic_enabled: fd.get('search_semantic_enabled') === 'on' ? 'true' : 'false',
      search_mode: fd.get('search_mode'),
      search_min_score: fd.get('search_min_score'),
      search_embedding_provider: fd.get('search_embedding_provider') || 'local',
      search_embedding_model: fd.get('search_embedding_model'),
      search_embedding_dimensions: fd.get('search_embedding_dimensions'),
      search_azure_endpoint: fd.get('search_azure_endpoint'),
      search_azure_deployment: fd.get('search_azure_deployment'),
    };
    const apiKey = fd.get('search_api_key')?.trim();
    if (apiKey) payload.search_api_key = apiKey;
    return payload;
  }

  function getSelectedProviderMeta() {
    const id = document.querySelector('[name=search_embedding_provider]:checked')?.value || 'local';
    return catalog.find((p) => p.id === id) || { id, label: id, needsKey: false };
  }

  function updateProviderUI() {
    const meta = getSelectedProviderMeta();
    const selected = meta.id;

    document.querySelectorAll('.provider-card').forEach((card) => {
      card.classList.toggle('selected', card.querySelector('input')?.value === selected);
    });

    const configPanel = document.getElementById('provider-config');
    configPanel?.classList.toggle('hidden', !meta.needsKey);

    document.getElementById('azure-fields')?.classList.toggle('hidden', selected !== 'azure');
    document.getElementById('provider-config-title').textContent = `${meta.label} settings`;

    const docsLink = document.getElementById('provider-docs-link');
    if (docsLink) {
      docsLink.href = meta.docsUrl || '#';
      docsLink.classList.toggle('hidden', !meta.docsUrl);
    }

    const note = document.getElementById('provider-config-note');
    if (note) {
      note.textContent = meta.note || '';
      note.classList.toggle('hidden', !meta.note);
    }

    const modelInput = document.getElementById('embedding-model-input');
    const dimsInput = document.getElementById('embedding-dims-input');
    if (modelInput && !modelInput.dataset.userEdited && meta.defaultModel) {
      modelInput.placeholder = meta.defaultModel;
    }
    if (dimsInput && !dimsInput.dataset.userEdited && meta.defaultDimensions) {
      dimsInput.value = meta.defaultDimensions;
    }
  }

  const form = document.getElementById('search-unified-form');
  document.querySelectorAll('[name=search_embedding_provider]').forEach((radio) => {
    radio.addEventListener('change', () => {
      document.getElementById('embedding-model-input')?.removeAttribute('data-user-edited');
      document.getElementById('embedding-dims-input')?.removeAttribute('data-user-edited');
      updateProviderUI();
    });
  });
  document.getElementById('embedding-model-input')?.addEventListener('input', (e) => {
    e.target.dataset.userEdited = '1';
  });
  document.getElementById('embedding-dims-input')?.addEventListener('input', (e) => {
    e.target.dataset.userEdited = '1';
  });
  updateProviderUI();

  document.getElementById('toggle-api-key')?.addEventListener('click', () => {
    const input = document.getElementById('provider-key-input');
    const btn = document.getElementById('toggle-api-key');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
  });

  document.getElementById('test-provider')?.addEventListener('click', async () => {
    const formEl = document.getElementById('search-unified-form');
    const fd = new FormData(formEl);
    const resultEl = document.getElementById('test-provider-result');
    const btn = document.getElementById('test-provider');
    setButtonLoading(btn, true, 'Testing…');
    resultEl.textContent = '';
    resultEl.className = 'test-result';
    try {
      const result = await api('/api/admin/storefront/search/test', {
        method: 'POST',
        body: JSON.stringify(readSearchPayload(fd)),
      });
      resultEl.textContent = result.message;
      resultEl.classList.add(result.ok ? 'ok' : 'err');
      showToast(result.message, result.ok ? 'success' : 'error');
    } catch (err) {
      resultEl.textContent = err.message;
      resultEl.classList.add('err');
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
      btn.textContent = 'Test connection';
    }
  });

  document.getElementById('search-unified-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('save-search-btn');
    const status = document.getElementById('search-save-status');
    setButtonLoading(btn, true, 'Saving…');
    status.textContent = '';
    try {
      const fd = new FormData(e.target);
      const payload = readSearchPayload(fd);
      const result = await api('/api/admin/storefront/search/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      let msg = 'Search settings saved.';
      if (result.reindex?.indexed != null) {
        msg += ` Re-indexed ${result.reindex.indexed} of ${result.reindex.total} products.`;
      } else if (result.reindexRequired) {
        msg += ' Rebuild the search index to apply provider changes.';
      }
      status.textContent = msg;
      showToast(msg, 'success');
      refresh();
    } catch (err) {
      status.textContent = err.message;
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
      btn.textContent = 'Save search settings';
    }
  });

  document.getElementById('reindex-search')?.addEventListener('click', async () => {
    const btn = document.getElementById('reindex-search');
    setButtonLoading(btn, true, 'Indexing…');
    try {
      const result = await api('/api/admin/storefront/search/settings', {
        method: 'PUT',
        body: JSON.stringify({ reindex: true }),
      });
      const count = result.reindex?.indexed ?? result.reindex?.total ?? 0;
      const total = result.reindex?.total ?? count;
      showToast(`Search index rebuilt — ${count}/${total} products`, 'success');
      refresh();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
      btn.textContent = 'Rebuild search index';
    }
  });

  document.getElementById('settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    await api('/api/admin/storefront/settings', { method: 'PUT', body: JSON.stringify(payload) });
    refresh();
  });

  document.getElementById('payment-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      cod_enabled: fd.get('cod_enabled') === 'on' ? 'true' : 'false',
      cod_label: fd.get('cod_label'),
      online_payment_enabled: fd.get('online_payment_enabled') === 'on' ? 'true' : 'false',
      online_payment_label: fd.get('online_payment_label'),
    };
    await api('/api/admin/storefront/settings', { method: 'PUT', body: JSON.stringify(payload) });
    refresh();
  });

  document.getElementById('whatsapp-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      whatsapp_enabled: fd.get('whatsapp_enabled') === 'on' ? 'true' : 'false',
      whatsapp_show_floating: fd.get('whatsapp_show_floating') === 'on' ? 'true' : 'false',
      whatsapp_number: fd.get('whatsapp_number'),
      whatsapp_button_label: fd.get('whatsapp_button_label'),
      whatsapp_help_message: fd.get('whatsapp_help_message'),
      whatsapp_order_template: fd.get('whatsapp_order_template'),
    };
    await api('/api/admin/storefront/settings', { method: 'PUT', body: JSON.stringify(payload) });
    refresh();
  });

  document.getElementById('add-promo')?.addEventListener('click', () => {
    const panel = document.getElementById('promo-form-panel');
    panel.classList.remove('hidden');
    document.getElementById('promo-form').reset();
    panel.querySelector('[name=id]').value = '';
    panel.querySelector('[name=active]').checked = true;
  });
  document.getElementById('cancel-promo')?.addEventListener('click', () => {
    document.getElementById('promo-form-panel').classList.add('hidden');
  });
  document.getElementById('promo-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      title: fd.get('title'), subtitle: fd.get('subtitle'), tag: fd.get('tag'),
      gradient: fd.get('gradient'), sortOrder: Number(fd.get('sortOrder')),
      active: fd.get('active') === 'on',
    };
    const id = fd.get('id');
    if (id) await api(`/api/admin/storefront/promos/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/admin/storefront/promos', { method: 'POST', body: JSON.stringify(payload) });
    refresh();
  });
  document.querySelectorAll('.edit-promo').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await api('/api/admin/storefront');
      const p = data.promos.find((x) => x.id === btn.dataset.id);
      if (!p) return;
      const panel = document.getElementById('promo-form-panel');
      panel.classList.remove('hidden');
      const f = document.getElementById('promo-form');
      f.querySelector('[name=id]').value = p.id;
      f.querySelector('[name=title]').value = p.title;
      f.querySelector('[name=subtitle]').value = p.subtitle || '';
      f.querySelector('[name=tag]').value = p.tag || '';
      f.querySelector('[name=gradient]').value = p.gradient || '';
      f.querySelector('[name=sortOrder]').value = p.sortOrder;
      f.querySelector('[name=active]').checked = p.active;
    });
  });
  document.querySelectorAll('.del-promo').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('Hide this promo?')) {
        await api(`/api/admin/storefront/promos/${btn.dataset.id}`, { method: 'DELETE' });
        refresh();
      }
    });
  });

  document.querySelectorAll('.location-insights').forEach((btn) => {
    btn.addEventListener('click', () => goInsights(btn.dataset.id));
  });
  document.querySelectorAll('.manage-location-products').forEach((btn) => {
    btn.addEventListener('click', () => goManageProducts(btn.dataset.id));
  });
  document.getElementById('close-manage-products')?.addEventListener('click', () => {
    navState.manageLocationId = null;
    refresh();
  });
  document.getElementById('location-products-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const locationId = navState.manageLocationId;
    if (!locationId) return;
    const products = [];
    document.querySelectorAll('[data-product-id]').forEach((cb) => {
      const productId = cb.dataset.productId;
      const priceEl = document.querySelector(`[data-price-override="${productId}"]`);
      const stockEl = document.querySelector(`[data-stock-override="${productId}"]`);
      const sortEl = document.querySelector(`[data-sort-order="${productId}"]`);
      products.push({
        productId,
        assigned: cb.checked,
        priceOverride: priceEl?.value ? Number(priceEl.value) : null,
        stockOverride: stockEl?.value ? Number(stockEl.value) : null,
        sortOrder: Number(sortEl?.value) || 0,
      });
    });
    const btn = e.target.querySelector('button[type=submit]');
    setButtonLoading(btn, true, 'Saving…');
    try {
      await api(`/api/admin/locations/${locationId}/products`, {
        method: 'PUT',
        body: JSON.stringify({ products }),
      });
      showToast('Location catalog saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(btn, false);
    }
  });

  document.getElementById('add-location')?.addEventListener('click', () => {
    document.getElementById('location-form-panel').classList.toggle('hidden');
  });
  document.getElementById('location-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      slug: fd.get('slug'), label: fd.get('label'),
      deliveryMins: Number(fd.get('deliveryMins')), sortOrder: Number(fd.get('sortOrder')),
      active: fd.get('active') === 'on',
    };
    const id = fd.get('id');
    if (id) await api(`/api/admin/storefront/locations/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/admin/storefront/locations', { method: 'POST', body: JSON.stringify(payload) });
    refresh();
  });
  document.querySelectorAll('.edit-location').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { locations } = await api('/api/admin/storefront');
      const l = locations.find((x) => x.id === btn.dataset.id);
      if (!l) return;
      document.getElementById('location-form-panel').classList.remove('hidden');
      const f = document.getElementById('location-form');
      f.querySelector('[name=id]').value = l.id;
      f.querySelector('[name=slug]').value = l.slug;
      f.querySelector('[name=label]').value = l.label;
      f.querySelector('[name=deliveryMins]').value = l.deliveryMins;
      f.querySelector('[name=sortOrder]').value = l.sortOrder;
      f.querySelector('[name=active]').checked = l.active;
    });
  });
  document.querySelectorAll('.del-location').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('Hide this location?')) {
        await api(`/api/admin/storefront/locations/${btn.dataset.id}`, { method: 'DELETE' });
        refresh();
      }
    });
  });

  document.getElementById('add-chip')?.addEventListener('click', () => {
    document.getElementById('chip-form-panel').classList.toggle('hidden');
  });
  document.getElementById('chip-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      slug: fd.get('slug'), label: fd.get('label'),
      sortOrder: Number(fd.get('sortOrder')), active: fd.get('active') === 'on',
    };
    const id = fd.get('id');
    if (id) await api(`/api/admin/storefront/filter-chips/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/admin/storefront/filter-chips', { method: 'POST', body: JSON.stringify(payload) });
    refresh();
  });
  document.querySelectorAll('.edit-chip').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { filterChips } = await api('/api/admin/storefront');
      const c = filterChips.find((x) => x.id === btn.dataset.id);
      if (!c) return;
      document.getElementById('chip-form-panel').classList.remove('hidden');
      const f = document.getElementById('chip-form');
      f.querySelector('[name=id]').value = c.id;
      f.querySelector('[name=slug]').value = c.slug;
      f.querySelector('[name=label]').value = c.label;
      f.querySelector('[name=sortOrder]').value = c.sortOrder;
      f.querySelector('[name=active]').checked = c.active;
    });
  });
  document.querySelectorAll('.del-chip').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('Hide this filter?')) {
        await api(`/api/admin/storefront/filter-chips/${btn.dataset.id}`, { method: 'DELETE' });
        refresh();
      }
    });
  });

  document.getElementById('add-badge')?.addEventListener('click', () => {
    document.getElementById('badge-form-panel').classList.toggle('hidden');
  });
  document.getElementById('badge-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      icon: fd.get('icon'), title: fd.get('title'), subtitle: fd.get('subtitle'),
      sortOrder: Number(fd.get('sortOrder')), active: fd.get('active') === 'on',
    };
    const id = fd.get('id');
    if (id) await api(`/api/admin/storefront/trust-badges/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/admin/storefront/trust-badges', { method: 'POST', body: JSON.stringify(payload) });
    refresh();
  });
  document.querySelectorAll('.edit-badge').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { trustBadges } = await api('/api/admin/storefront');
      const b = trustBadges.find((x) => x.id === btn.dataset.id);
      if (!b) return;
      document.getElementById('badge-form-panel').classList.remove('hidden');
      const f = document.getElementById('badge-form');
      f.querySelector('[name=id]').value = b.id;
      f.querySelector('[name=icon]').value = b.icon;
      f.querySelector('[name=title]').value = b.title;
      f.querySelector('[name=subtitle]').value = b.subtitle || '';
      f.querySelector('[name=sortOrder]').value = b.sortOrder;
      f.querySelector('[name=active]').checked = b.active;
    });
  });
  document.querySelectorAll('.del-badge').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('Hide this badge?')) {
        await api(`/api/admin/storefront/trust-badges/${btn.dataset.id}`, { method: 'DELETE' });
        refresh();
      }
    });
  });
}
