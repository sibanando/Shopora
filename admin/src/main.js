import { getToken, login, clearAuth, api, uploadProductImage, setUnauthorizedHandler } from './api.js';
import { storefrontView, bindStorefrontEvents } from './storefront-view.js';
import { usersView, bindUsersEvents } from './users-view.js';
import { analyticsView, bindAnalyticsEvents } from './analytics-view.js';
import { crmView, bindCrmEvents } from './crm-view.js';
import { locationInsightsView, bindLocationInsightsEvents } from './location-insights-view.js';
import { navState, pageHeader, dataTableWrap, statusBadge } from './nav-state.js';
import { showToast, setButtonLoading } from './toast.js';

const app = document.getElementById('app');
let view = getToken() ? 'dashboard' : 'login';
let userTab = 'customer';

function navigate(target, opts = {}) {
  view = target;
  if (opts.manageLocationId != null) navState.manageLocationId = opts.manageLocationId;
  if (opts.locationInsightsId != null) navState.locationInsightsId = opts.locationInsightsId;
  render();
}

setUnauthorizedHandler(() => {
  view = 'login';
  render();
});

function render() {
  if (!getToken()) {
    app.innerHTML = loginHTML();
    bindLogin();
    return;
  }
  app.innerHTML = shellHTML();
  bindShell();
  renderView();
}

function loginHTML() {
  return `
    <div class="login-wrap">
      <div class="login-card">
        <div class="brand"><span class="logo-mark">S</span> shopora <span class="badge">Admin</span></div>
        <h1>Admin panel</h1>
        <p>Manage products, orders, categories, storefront, customers & admins</p>
        <form id="admin-login">
          <label>Email<input type="email" name="email" value="admin@shopora.com" required /></label>
          <label>Password<input type="password" name="password" value="admin123" required /></label>
          <p class="err hidden" id="login-err"></p>
          <button type="submit" class="btn primary">Login</button>
        </form>
        <p class="hint">Arohi Nayak: admin@shopora.com / admin123</p>
        <a href="/" class="store-link" id="store-link">← Back to storefront</a>
      </div>
    </div>`;
}

function shellHTML() {
  return `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand"><span class="logo-mark">S</span> shopora <span class="badge">Admin</span></div>
        <nav>
          <button data-view="dashboard" class="${view === 'dashboard' ? 'active' : ''}">📊 Dashboard</button>
          <button data-view="products" class="${view === 'products' ? 'active' : ''}">📦 Products</button>
          <button data-view="orders" class="${view === 'orders' ? 'active' : ''}">🛒 Orders</button>
          <button data-view="analytics" class="${view === 'analytics' ? 'active' : ''}">📈 Analytics</button>
          <button data-view="crm" class="${view === 'crm' ? 'active' : ''}">🤝 CRM</button>
          <button data-view="categories" class="${view === 'categories' ? 'active' : ''}">🏷️ Categories</button>
          <button data-view="storefront" class="${view === 'storefront' ? 'active' : ''}">🎨 Storefront</button>
          <button data-view="users" class="${view === 'users' ? 'active' : ''}">👥 Users</button>
        </nav>
        <button class="logout" id="admin-logout">Logout</button>
      </aside>
      <main class="content" id="main-content"><p>Loading…</p></main>
    </div>`;
}

function bindLogin() {
  const storeLink = document.getElementById('store-link');
  if (storeLink) storeLink.href = import.meta.env.VITE_STORE_URL || '/';

  document.getElementById('admin-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const err = document.getElementById('login-err');
    try {
      await login(fd.get('email'), fd.get('password'));
      view = 'dashboard';
      render();
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
    }
  });
}

function bindShell() {
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      view = btn.dataset.view;
      render();
    });
  });
  document.getElementById('admin-logout')?.addEventListener('click', () => {
    clearAuth();
    view = 'login';
    render();
  });
}

async function renderView() {
  const main = document.getElementById('main-content');
  try {
    if (view === 'dashboard') main.innerHTML = await dashboardView();
    else if (view === 'products') main.innerHTML = await productsView();
    else if (view === 'orders') main.innerHTML = await ordersView();
    else if (view === 'analytics') main.innerHTML = await analyticsView();
    else if (view === 'crm') main.innerHTML = await crmView();
    else if (view === 'location-insights') main.innerHTML = await locationInsightsView();
    else if (view === 'categories') main.innerHTML = await categoriesView();
    else if (view === 'storefront') main.innerHTML = await storefrontView();
    else if (view === 'users') main.innerHTML = await usersView(userTab);
    bindViewEvents();
    if (view === 'storefront') {
      bindStorefrontEvents({
        refresh: () => navigate('storefront'),
        goLocationInsights: (id) => {
          navState.locationInsightsId = id;
          navigate('location-insights');
        },
        goManageProducts: (id) => navigate('storefront', { manageLocationId: id }),
      });
    }
    if (view === 'analytics') bindAnalyticsEvents(navigate);
    if (view === 'crm') bindCrmEvents(navigate);
    if (view === 'location-insights') bindLocationInsightsEvents(navigate);
    if (view === 'users') bindUsersEvents((tab) => { userTab = tab; view = 'users'; render(); });
  } catch (err) {
    if (/invalid or expired token|session expired|authentication required/i.test(err.message)) {
      clearAuth();
      view = 'login';
      render();
      return;
    }
    main.innerHTML = `<p class="err">${err.message}</p>`;
  }
}

async function dashboardView() {
  const [{ stats, recentOrders }, health, searchStatus] = await Promise.all([
    api('/api/admin/dashboard/stats'),
    fetch('/health.json').then((r) => r.json()).catch(() => null),
    api('/api/admin/storefront/search/status').catch(() => null),
  ]);
  const apiOk = health?.status === 'ok';
  const dbOk = health?.checks?.database === 'connected';
  const checkedAt = health?.timestamp ? new Date(health.timestamp).toLocaleString() : '—';
  return `
    <h1>Dashboard</h1>
    <div class="panel system-status">
      <h3>System status</h3>
      <div class="stats-grid">
        <div class="stat"><span>API</span><strong class="${apiOk ? 'ok' : 'bad'}">${apiOk ? 'Healthy' : 'Degraded'}</strong></div>
        <div class="stat"><span>Database</span><strong class="${dbOk ? 'ok' : 'bad'}">${dbOk ? 'Connected' : 'Down'}</strong></div>
        <div class="stat"><span>Search index</span><strong>${searchStatus ? `${searchStatus.indexedProducts}/${searchStatus.activeProducts}` : '—'}</strong></div>
        <div class="stat"><span>Last check</span><strong style="font-size:0.95rem">${checkedAt}</strong></div>
      </div>
    </div>
    <div class="stats-grid">
      <div class="stat"><span>Customers</span><strong>${stats.customers}</strong></div>
      <div class="stat"><span>Products</span><strong>${stats.products}</strong></div>
      <div class="stat"><span>Orders</span><strong>${stats.orders}</strong></div>
      <div class="stat"><span>Revenue</span><strong>₹${Math.round(stats.revenue)}</strong></div>
    </div>
    <h2>Recent orders</h2>
    <table class="table">
      <thead><tr><th>Order</th><th>Customer</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
      <tbody>${recentOrders.map((o) => `
        <tr>
          <td>#${o.id.slice(0, 8)}</td>
          <td>${o.customer_name}</td>
          <td>₹${Math.round(o.total)}</td>
          <td><span class="pill">${o.status}</span></td>
          <td>${new Date(o.created_at).toLocaleString()}</td>
        </tr>`).join('')}</tbody>
    </table>`;
}

async function productsView() {
  const { products } = await api('/api/admin/products');
  const { categories } = await api('/api/admin/categories');
  return `
    ${pageHeader('Products', 'Manage catalog, pricing, stock, and product images.', '<button class="btn primary" id="add-product">+ Add product</button>')}
    <div class="form-panel hidden" id="product-form-panel">
      <div class="form-panel-head"><h3 class="form-panel-title" id="form-title">Add product</h3></div>
      <form id="product-form" class="form-grid form-grid--3">
        <input type="hidden" name="id" />
        <label>Name<input name="name" required /></label>
        <label>Category<select name="categoryId"><option value="">—</option>
          ${categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}
        </select></label>
        <label>Weight<input name="weight" placeholder="500 ml" /></label>
        <label>Price (₹)<input name="price" type="number" step="0.01" required /></label>
        <label>MRP (₹)<input name="mrp" type="number" step="0.01" /></label>
        <label>Stock<input name="stock" type="number" value="100" /></label>
        <label>Badge<input name="badge" placeholder="Bestseller" /></label>
        <label class="check"><input name="deal" type="checkbox" /> Mark as deal</label>
        <label class="check"><input name="active" type="checkbox" checked /> Active on storefront</label>
        <div class="full-width image-upload-block">
          <span class="field-label">Product image</span>
          <div class="image-upload-row">
            <div class="image-preview-wrap">
              <img id="product-image-preview" class="image-preview hidden" alt="" />
              <div id="product-image-placeholder" class="image-preview-empty">No image</div>
            </div>
            <div class="image-upload-actions">
              <input type="hidden" name="imageUrl" id="product-image-url" />
              <input type="file" id="product-image-file" accept="image/jpeg,image/png,image/webp,image/svg+xml" class="hidden" />
              <button type="button" class="btn" id="upload-product-image">Upload image</button>
              <button type="button" class="btn hidden" id="replace-product-image">Replace image</button>
              <p class="hint image-upload-hint">JPEG, PNG, WebP or SVG · max 2 MB</p>
            </div>
          </div>
          <details class="image-url-advanced">
            <summary>Or paste image URL</summary>
            <label class="full-width">Image URL
              <input name="imageUrlManual" id="product-image-url-manual" placeholder="/images/products/… or https://…" />
            </label>
          </details>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn primary">Save product</button>
          <button type="button" class="btn" id="cancel-product">Cancel</button>
        </div>
      </form>
    </div>
    ${dataTableWrap(`
    <table class="table">
      <thead><tr>
        <th>Product</th><th class="text-right">Price</th><th class="text-center">Stock</th>
        <th class="text-center">Deal</th><th class="text-center">Status</th><th class="action-col">Actions</th>
      </tr></thead>
      <tbody>${products.length ? products.map((p) => `
        <tr>
          <td><div class="cell-product"><img src="${p.imageUrl}" class="thumb" alt="" /><strong>${p.name}</strong></div></td>
          <td class="text-right cell-numeric">₹${p.price}</td>
          <td class="text-center cell-numeric">${p.stock}</td>
          <td class="text-center">${p.deal ? statusBadge(true, 'Yes', 'No') : statusBadge(false, 'Yes', 'No')}</td>
          <td class="text-center">${statusBadge(p.active)}</td>
          <td class="action-col"><span class="action-group">
            <button class="link edit-product" data-id="${p.id}">Edit</button>
            <button class="link del-product" data-id="${p.id}">Deactivate</button>
          </span></td>
        </tr>`).join('') : '<tr><td colspan="6" class="empty-cell">No products yet. Add your first product above.</td></tr>'}
      </tbody>
    </table>`)}`;
}

async function ordersView() {
  const { orders } = await api('/api/admin/orders');
  const statuses = ['pending', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'];
  return `
    <h1>Orders</h1>
    <table class="table">
      <thead><tr><th>Order</th><th>Customer</th><th>Location</th><th>Total</th><th>Payment</th><th>Status</th><th>Update</th><th>Date</th></tr></thead>
      <tbody>${orders.map((o) => `
        <tr>
          <td>#${o.id.slice(0, 8)}</td>
          <td>${o.customerName}<br/><small>${o.customerEmail}</small></td>
          <td><small>${o.deliveryLocationLabel || 'Unassigned'}</small></td>
          <td>₹${Math.round(o.total)}</td>
          <td><span class="pill">${o.paymentMethod === 'online' ? 'Online' : 'COD'}</span></td>
          <td><span class="pill">${o.status}</span></td>
          <td>
            <select class="status-select" data-id="${o.id}">
              ${statuses.map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </td>
          <td>${new Date(o.createdAt).toLocaleString()}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
}

async function categoriesView() {
  const { categories } = await api('/api/admin/categories');
  return `
    ${pageHeader('Categories', 'Organize products into browsable groups on the storefront.', '<button class="btn primary" id="add-category">+ Add category</button>')}
    <div class="form-panel hidden" id="category-form-panel">
      <div class="form-panel-head"><h3 class="form-panel-title">New category</h3></div>
      <form id="category-form" class="form-grid form-grid--3">
        <label>Slug<input name="slug" required placeholder="snacks" /></label>
        <label>Display name<input name="name" required /></label>
        <label>Icon<input name="icon" value="🛍️" /></label>
        <label>Color<input name="color" value="#E8F5F0" type="color" /></label>
        <label>Sort order<input name="sortOrder" type="number" value="0" /></label>
        <div class="form-actions">
          <button type="submit" class="btn primary">Create category</button>
        </div>
      </form>
    </div>
    ${dataTableWrap(`
    <table class="table">
      <thead><tr>
        <th class="text-center">Icon</th><th>Name</th><th>Slug</th>
        <th class="text-center">Order</th><th class="text-center">Status</th>
      </tr></thead>
      <tbody>${categories.length ? categories.map((c) => `
        <tr>
          <td class="text-center"><span class="cell-icon">${c.icon}</span></td>
          <td><strong>${c.name}</strong></td>
          <td class="cell-muted">${c.slug}</td>
          <td class="text-center cell-numeric">${c.sort_order}</td>
          <td class="text-center">${statusBadge(c.active)}</td>
        </tr>`).join('') : '<tr><td colspan="5" class="empty-cell">No categories yet.</td></tr>'}
      </tbody>
    </table>`)}`;
}

function setProductImagePreview(url) {
  const preview = document.getElementById('product-image-preview');
  const placeholder = document.getElementById('product-image-placeholder');
  const hidden = document.getElementById('product-image-url');
  const manual = document.getElementById('product-image-url-manual');
  const uploadBtn = document.getElementById('upload-product-image');
  const replaceBtn = document.getElementById('replace-product-image');
  const value = (url || '').trim();
  if (hidden) hidden.value = value;
  if (manual && manual !== document.activeElement) manual.value = value;
  if (value) {
    preview?.classList.remove('hidden');
    placeholder?.classList.add('hidden');
    if (preview) {
      preview.src = value;
      preview.onerror = () => {
        preview.classList.add('hidden');
        placeholder?.classList.remove('hidden');
        if (placeholder) placeholder.textContent = 'Invalid image';
      };
    }
    uploadBtn?.classList.add('hidden');
    replaceBtn?.classList.remove('hidden');
  } else {
    preview?.classList.add('hidden');
    placeholder?.classList.remove('hidden');
    if (placeholder) placeholder.textContent = 'No image';
    if (preview) preview.removeAttribute('src');
    uploadBtn?.classList.remove('hidden');
    replaceBtn?.classList.add('hidden');
  }
}

function bindProductImageUpload() {
  const fileInput = document.getElementById('product-image-file');
  const uploadBtn = document.getElementById('upload-product-image');
  const replaceBtn = document.getElementById('replace-product-image');
  const manual = document.getElementById('product-image-url-manual');

  const pickFile = () => fileInput?.click();

  uploadBtn?.addEventListener('click', pickFile);
  replaceBtn?.addEventListener('click', pickFile);

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const activeBtn = replaceBtn?.classList.contains('hidden') ? uploadBtn : replaceBtn;
    setButtonLoading(activeBtn, true, 'Uploading…');
    try {
      const { url } = await uploadProductImage(file);
      setProductImagePreview(url);
      showToast('Image uploaded', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setButtonLoading(uploadBtn, false);
      setButtonLoading(replaceBtn, false);
      if (uploadBtn) uploadBtn.textContent = 'Upload image';
      if (replaceBtn) replaceBtn.textContent = 'Replace image';
      fileInput.value = '';
    }
  });

  manual?.addEventListener('input', () => {
    setProductImagePreview(manual.value);
  });
}

function bindViewEvents() {
  bindProductImageUpload();

  document.getElementById('add-product')?.addEventListener('click', () => {
    document.getElementById('product-form-panel').classList.remove('hidden');
    document.getElementById('form-title').textContent = 'Add product';
    document.getElementById('product-form').reset();
    document.querySelector('[name=id]').value = '';
    document.querySelector('[name=active]').checked = true;
    setProductImagePreview('');
  });

  document.getElementById('cancel-product')?.addEventListener('click', () => {
    document.getElementById('product-form-panel').classList.add('hidden');
  });

  document.getElementById('product-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      categoryId: fd.get('categoryId') || null,
      name: fd.get('name'), weight: fd.get('weight'),
      price: Number(fd.get('price')), mrp: Number(fd.get('mrp') || fd.get('price')),
      stock: Number(fd.get('stock')),
      imageUrl: fd.get('imageUrl') || fd.get('imageUrlManual') || null,
      badge: fd.get('badge') || null, deal: fd.get('deal') === 'on',
      active: fd.get('active') === 'on',
    };
    const id = fd.get('id');
    if (id) await api(`/api/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    else await api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
    view = 'products';
    render();
  });

  document.querySelectorAll('.edit-product').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { products } = await api('/api/admin/products');
      const p = products.find((x) => x.id === btn.dataset.id);
      if (!p) return;
      document.getElementById('product-form-panel').classList.remove('hidden');
      document.getElementById('form-title').textContent = 'Edit product';
      const f = document.getElementById('product-form');
      f.querySelector('[name=id]').value = p.id;
      f.querySelector('[name=name]').value = p.name;
      f.querySelector('[name=categoryId]').value = p.categoryId || '';
      f.querySelector('[name=weight]').value = p.weight || '';
      f.querySelector('[name=price]').value = p.price;
      f.querySelector('[name=mrp]').value = p.mrp;
      f.querySelector('[name=stock]').value = p.stock;
      setProductImagePreview(p.imageUrl || '');
      f.querySelector('[name=badge]').value = p.badge || '';
      f.querySelector('[name=deal]').checked = p.deal;
      f.querySelector('[name=active]').checked = p.active;
    });
  });

  document.querySelectorAll('.del-product').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (confirm('Deactivate this product?')) {
        await api(`/api/admin/products/${btn.dataset.id}`, { method: 'DELETE' });
        render();
      }
    });
  });

  document.querySelectorAll('.status-select').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await api(`/api/admin/orders/${sel.dataset.id}/status`, {
        method: 'PATCH', body: JSON.stringify({ status: sel.value }),
      });
    });
  });

  document.getElementById('add-category')?.addEventListener('click', () => {
    document.getElementById('category-form-panel').classList.toggle('hidden');
  });

  document.getElementById('category-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    await api('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        slug: fd.get('slug'), name: fd.get('name'), icon: fd.get('icon'),
        color: fd.get('color'), sortOrder: Number(fd.get('sortOrder')),
      }),
    });
    view = 'categories';
    render();
  });
}

render();
