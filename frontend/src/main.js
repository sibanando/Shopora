import {
  detectCurrentLocation,
  geolocationErrorMessage,
  saveDeliveryLocation,
  loadDeliveryLocation,
  getLocationDisplayText,
  getLocationOptionTitle,
} from './geolocation.js';
import {
  getToken, getUser, clearAuth, fetchProducts, fetchProductSearch, fetchCategories, fetchStorefront, createOrder,
} from './api.js';
import { productImageAttrs, bindProductImageFallback } from './product-image.js';

import {
  buildOrderWhatsAppMessage,
  buildWhatsAppUrl,
  isWhatsAppEnabled,
} from './whatsapp.js';

const state = {
  cart: {},
  category: 'all',
  chip: 'all',
  search: '',
  paymentMethod: 'cod',
  location: null,
  promoIndex: 0,
  products: [],
  categories: [],
  promos: [],
  locations: [],
  filterChips: [],
  trustBadges: [],
  settings: {},
};

const formatRupee = (n) => `₹${Math.round(n)}`;

function updateAuthUI() {
  const user = getUser();
  const loginLink = document.getElementById('login-link');
  const profileLink = document.getElementById('profile-link');
  const logoutBtn = document.getElementById('logout-btn');
  if (!loginLink) return;

  if (user) {
    loginLink.classList.add('hidden');
    profileLink.classList.remove('hidden');
    profileLink.textContent = user.name?.split(' ')[0] || 'Profile';
    logoutBtn?.classList.remove('hidden');
    if (user.address && !state.location?.isCurrent) {
      state.location = { ...state.location, label: `Home — ${user.address}`, mins: state.location.mins };
      setDeliveryUI();
    }
  } else {
    loginLink.classList.remove('hidden');
    profileLink.classList.add('hidden');
    logoutBtn?.classList.add('hidden');
  }
}

function getCartQty(id) {
  return state.cart[id] || 0;
}

function getCartItems() {
  return Object.entries(state.cart)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ product: state.products.find((p) => p.id === id), qty }))
    .filter((x) => x.product);
}

function getCartTotals() {
  const items = getCartItems();
  const itemsTotal = items.reduce((sum, { product, qty }) => sum + product.price * qty, 0);
  const itemCount = items.reduce((sum, { qty }) => sum + qty, 0);
  const freeMin = Number(state.settings.free_delivery_threshold) || 199;
  const deliveryFeeAmt = Number(state.settings.delivery_fee) || 25;
  const bulkMin = Number(state.settings.bulk_discount_min_items) || 3;
  const bulkMax = Number(state.settings.bulk_discount_max) || 40;
  const deliveryFee = itemCount > 0 ? (itemsTotal >= freeMin ? 0 : deliveryFeeAmt) : 0;
  const discount = itemCount >= bulkMin ? Math.min(bulkMax, Math.floor(itemsTotal * 0.05)) : 0;
  const total = Math.max(0, itemsTotal + deliveryFee - discount);
  return { itemsTotal, itemCount, deliveryFee, discount, total };
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add('hidden'), 2200);
}

function setDeliveryUI() {
  if (!state.location) return;
  const { mins } = state.location;
  const displayAddress = getLocationDisplayText(state.location);
  document.getElementById('delivery-mins').textContent = mins;
  document.getElementById('delivery-address').textContent = displayAddress;
  document.getElementById('drawer-delivery-mins').textContent = mins;
  document.getElementById('drawer-address').textContent = displayAddress;
}

function applySiteSettings() {
  const s = state.settings;
  applySearchPlaceholder(s.search_placeholder);
  const catHeading = document.getElementById('categories-heading');
  if (catHeading && s.categories_heading) catHeading.textContent = s.categories_heading;
  const footerTag = document.getElementById('footer-tagline');
  if (footerTag && s.footer_tagline) footerTag.textContent = s.footer_tagline;
  renderWhatsAppButton();
  renderPaymentOptions();
}

function getAvailablePaymentMethods() {
  const s = state.settings;
  const methods = [];
  if (s.cod_enabled !== 'false') {
    methods.push({ id: 'cod', label: s.cod_label || 'Cash on Delivery' });
  }
  if (s.online_payment_enabled === 'true') {
    methods.push({ id: 'online', label: s.online_payment_label || 'Pay Online (UPI/Card)' });
  }
  return methods;
}

function renderPaymentOptions() {
  const section = document.getElementById('payment-section');
  const container = document.getElementById('payment-options');
  if (!section || !container) return;

  const methods = getAvailablePaymentMethods();
  if (!methods.length) {
    section.classList.add('hidden');
    return;
  }

  if (!methods.some((method) => method.id === state.paymentMethod)) {
    state.paymentMethod = methods[0].id;
  }

  section.classList.remove('hidden');
  container.innerHTML = methods.map((method) => `
    <label class="payment-option ${state.paymentMethod === method.id ? 'active' : ''}">
      <input type="radio" name="payment-method" value="${method.id}" ${state.paymentMethod === method.id ? 'checked' : ''} />
      <span>${method.label}</span>
    </label>`).join('');

  container.querySelectorAll('input[name="payment-method"]').forEach((input) => {
    input.addEventListener('change', () => {
      state.paymentMethod = input.value;
      renderPaymentOptions();
    });
  });

  const note = document.getElementById('checkout-note');
  if (note) {
    note.textContent = state.paymentMethod === 'cod'
      ? 'Pay with cash when your order is delivered'
      : 'Online payment coming soon — COD recommended';
  }
}

function renderWhatsAppButton() {
  const btn = document.getElementById('whatsapp-float');
  const label = document.getElementById('whatsapp-float-label');
  if (!btn) return;

  const s = state.settings;
  if (!isWhatsAppEnabled(s) || s.whatsapp_show_floating === 'false') {
    btn.classList.add('hidden');
    return;
  }

  const message = s.whatsapp_help_message || 'Hi Shopora, I need help with my order.';
  btn.href = buildWhatsAppUrl(s.whatsapp_number, message);
  if (label) label.textContent = s.whatsapp_button_label || 'Chat on WhatsApp';
  btn.classList.remove('hidden');
}

function applySearchPlaceholder(fullPlaceholder) {
  const search = document.getElementById('search-input');
  if (!search) return;
  const full = fullPlaceholder || 'Search for products, brands and more';
  const short = 'Search products…';
  const apply = () => {
    search.placeholder = window.matchMedia('(max-width: 768px)').matches ? short : full;
  };
  apply();
  if (!search.dataset.placeholderBound) {
    search.dataset.placeholderBound = '1';
    window.matchMedia('(max-width: 768px)').addEventListener('change', apply);
  }
}

function renderTrustBadges() {
  const grid = document.getElementById('trust-grid');
  if (!grid) return;
  grid.innerHTML = state.trustBadges.map((b) => `
    <div class="trust-item">
      <div class="trust-icon trust-icon-emoji">${b.icon}</div>
      <div><strong>${b.title}</strong><p>${b.subtitle || ''}</p></div>
    </div>`).join('');
}

function renderPromos() {
  const track = document.getElementById('promo-track');
  const dots = document.getElementById('promo-dots');
  if (!state.promos.length) {
    track.innerHTML = '';
    dots.innerHTML = '';
    return;
  }
  track.innerHTML = state.promos
    .map(
      (p, i) => `
    <article class="promo-card ${i === state.promoIndex ? 'active' : ''}" style="background:${p.gradient}">
      <div class="promo-content">
        <div class="promo-tag">${p.tag || 'Limited offer'}</div>
        <h3>${p.title}</h3>
        <p>${p.subtitle}</p>
        <a href="#products" class="promo-cta">Shop offer →</a>
      </div>
    </article>`
    )
    .join('');
  dots.innerHTML = state.promos
    .map(
      (_, i) =>
        `<button type="button" class="promo-dot ${i === state.promoIndex ? 'active' : ''}" data-promo="${i}"></button>`
    )
    .join('');
  dots.querySelectorAll('.promo-dot').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.promoIndex = Number(btn.dataset.promo);
      renderPromos();
    });
  });
}

function renderCategories() {
  const grid = document.getElementById('category-grid');
  const cats = state.categories.filter((c) => c.slug !== 'all');
  const allBtn = `
    <button type="button" class="category-card ${state.category === 'all' ? 'active' : ''}" data-category="all">
      <span class="category-icon" style="background:var(--color-primary-soft)">🛍️</span>
      <span class="category-name">All</span>
    </button>`;
  grid.innerHTML = allBtn + cats
    .map(
      (c) => `
    <button type="button" class="category-card ${state.category === c.slug ? 'active' : ''}"
      data-category="${c.slug}" style="--cat-bg:${c.color}">
      <span class="category-icon">${c.icon}</span>
      <span class="category-name">${c.name}</span>
    </button>`
    )
    .join('');

  grid.querySelectorAll('.category-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.category;
      renderCategories();
      loadProducts();
    });
  });

  const footer = document.getElementById('footer-categories');
  if (footer) {
    footer.innerHTML = cats.map((c) => `<li><a href="#" data-footer-cat="${c.slug}">${c.name}</a></li>`).join('');
    footer.querySelectorAll('[data-footer-cat]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        state.category = a.dataset.footerCat;
        renderCategories();
        loadProducts();
        document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
      });
    });
  }
}

function renderChips() {
  const row = document.getElementById('filter-chips');
  row.innerHTML = state.filterChips
    .map((c) => `<button type="button" class="chip ${state.chip === c.slug ? 'active' : ''}" data-chip="${c.slug}">${c.label}</button>`)
    .join('');
  row.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chip = btn.dataset.chip;
      renderChips();
      loadProducts();
    });
  });
}

function renderDealStrip() {
  const deals = state.products.filter((p) => p.deal).slice(0, 6);
  if (!deals.length) {
    document.getElementById('deal-strip').innerHTML = '';
    return;
  }
  document.getElementById('deal-strip').innerHTML = `
    <div class="deals-panel">
      <div class="deals-header">
        <h3>Top deals today</h3>
        <button type="button" class="deals-view-all" id="deals-view-all">View all</button>
      </div>
      <div class="deals-row">${deals
        .map((p) => {
          const discount = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
          return `
        <button type="button" class="deal-card" data-deal-id="${p.id}">
          <div class="deal-card-media">
            <img ${productImageAttrs(p)} />
            ${discount ? `<span class="deal-discount">${discount}% off</span>` : ''}
          </div>
          <span class="deal-card-name">${p.name}</span>
          <div class="deal-card-pricing">
            <strong>${formatRupee(p.price)}</strong>
            ${p.mrp > p.price ? `<s class="deal-card-mrp">${formatRupee(p.mrp)}</s>` : ''}
          </div>
        </button>`;
        })
        .join('')}</div>
    </div>`;
  document.getElementById('deals-view-all')?.addEventListener('click', () => {
    state.chip = 'deal';
    renderChips();
    loadProducts();
    document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
  });
  document.querySelectorAll('.deal-card').forEach((btn) => {
    btn.addEventListener('click', () => addToCart(btn.dataset.dealId));
  });
  attachProductImages(document.getElementById('deal-strip'));
}

function buildProductQuery() {
  const params = {};
  if (state.category !== 'all') params.category = state.category;
  if (state.search.trim()) params.search = state.search.trim();
  if (state.chip === 'deal') params.deal = 'true';
  if (state.chip === 'bestseller') params.bestseller = 'true';
  if (state.chip === 'under50') params.under50 = 'true';
  if (state.chip === 'fresh') params.fresh = 'true';
  if (state.location?.id && state.location.id !== 'current') {
    params.locationId = state.location.id;
  }
  return params;
}

async function loadProducts() {
  try {
    const params = buildProductQuery();
    const useSemantic = state.settings.search_semantic_enabled !== 'false' && state.search.trim();
    let data;
    if (useSemantic) {
      const searchParams = { ...params };
      if (state.search.trim()) {
        searchParams.q = state.search.trim();
        delete searchParams.search;
      }
      try {
        data = await fetchProductSearch(searchParams);
      } catch {
        data = await fetchProducts(params);
      }
    } else {
      data = await fetchProducts(params);
    }
    state.products = data.products;
    renderProducts();
    renderDealStrip();
  } catch (err) {
    showToast(err.message || 'Failed to load products');
  }
}

async function loadCategories() {
  try {
    const data = await fetchCategories();
    state.categories = data.categories;
    renderCategories();
  } catch (err) {
    console.error(err);
  }
}

function productCardHTML(p) {
  const qty = getCartQty(p.id);
  const discount = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
  return `
    <article class="product-card" data-id="${p.id}">
      <div class="product-media">
        <img ${productImageAttrs(p)} />
        ${p.badge ? `<span class="product-badge">${p.badge}</span>` : ''}
        ${discount ? `<span class="product-discount">${discount}% off</span>` : ''}
      </div>
      <div class="product-body">
        <p class="product-weight">${p.weight || ''}</p>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-pricing">
          <span class="product-price">${formatRupee(p.price)}</span>
          ${p.mrp > p.price ? `<span class="product-mrp">${formatRupee(p.mrp)}</span>` : ''}
        </div>
        <div class="product-action">
        ${
          qty === 0
            ? `<button type="button" class="add-btn" data-add="${p.id}">Add</button>`
            : `<div class="qty-stepper">
                <button type="button" class="qty-btn" data-dec="${p.id}" aria-label="Decrease">−</button>
                <span>${qty}</span>
                <button type="button" class="qty-btn" data-inc="${p.id}" aria-label="Increase">+</button>
              </div>`
        }
        </div>
      </div>
        </article>`;
}

function attachProductImages(root = document) {
  root.querySelectorAll('.product-media img, .deal-card-media img, .cart-line img').forEach(bindProductImageFallback);
}

function renderProducts() {
  const list = state.products;
  const grid = document.getElementById('product-grid');
  const empty = document.getElementById('empty-state');
  const heading = document.getElementById('products-heading');
  const count = document.getElementById('product-count');

  const catName = state.categories.find((c) => c.slug === state.category)?.name;
  heading.textContent = state.search.trim()
    ? `Results for "${state.search}"`
    : state.category === 'all'
      ? (state.settings.products_heading || 'Popular near you')
      : catName || 'Products';

  count.textContent = `${list.length} products`;
  grid.innerHTML = list.map(productCardHTML).join('');
  empty.classList.toggle('hidden', list.length > 0);

  grid.querySelectorAll('[data-add]').forEach((btn) => btn.addEventListener('click', () => addToCart(btn.dataset.add)));
  grid.querySelectorAll('[data-inc]').forEach((btn) => btn.addEventListener('click', () => changeQty(btn.dataset.inc, 1)));
  grid.querySelectorAll('[data-dec]').forEach((btn) => btn.addEventListener('click', () => changeQty(btn.dataset.dec, -1)));
  attachProductImages(grid);
}

function addToCart(id) {
  state.cart[id] = (state.cart[id] || 0) + 1;
  showToast(`${state.products.find((p) => p.id === id)?.name || 'Item'} added`);
  updateCartUI();
  renderProducts();
}

function changeQty(id, delta) {
  state.cart[id] = Math.max(0, (state.cart[id] || 0) + delta);
  if (state.cart[id] === 0) delete state.cart[id];
  updateCartUI();
  renderProducts();
}

function updateCartUI() {
  const { itemCount, itemsTotal, deliveryFee, discount, total } = getCartTotals();
  document.getElementById('cart-count').textContent = itemCount;
  document.getElementById('mobile-cart-items').textContent = itemCount;
  document.getElementById('mobile-cart-total').textContent = total;
  document.getElementById('mobile-cart-bar')?.classList.toggle('hidden', itemCount === 0);
  document.getElementById('bill-items').textContent = formatRupee(itemsTotal);
  document.getElementById('bill-delivery').textContent = deliveryFee === 0 ? 'FREE' : formatRupee(deliveryFee);
  document.getElementById('bill-discount').textContent = discount > 0 ? `−${formatRupee(discount)}` : '−₹0';
  document.getElementById('bill-total').textContent = formatRupee(total);

  const itemsEl = document.getElementById('cart-items');
  const emptyEl = document.getElementById('cart-empty');
  const billEl = document.getElementById('cart-bill');
  const items = getCartItems();

  if (items.length === 0) {
    itemsEl.innerHTML = '';
    emptyEl.classList.remove('hidden');
    billEl.classList.add('hidden');
    return;
  }
  emptyEl.classList.add('hidden');
  billEl.classList.remove('hidden');
  itemsEl.innerHTML = items.map(({ product, qty }) => `
    <div class="cart-line">
      <img ${productImageAttrs(product)} />
      <div class="cart-line-info">
        <strong>${product.name}</strong><span>${product.weight}</span>
        <span class="cart-line-price">${formatRupee(product.price * qty)}</span>
      </div>
      <div class="qty-stepper sm">
        <button type="button" class="qty-btn" data-cart-dec="${product.id}">−</button>
        <span>${qty}</span>
        <button type="button" class="qty-btn" data-cart-inc="${product.id}">+</button>
      </div>
    </div>`).join('');

  itemsEl.querySelectorAll('[data-cart-inc]').forEach((b) => b.addEventListener('click', () => changeQty(b.dataset.cartInc, 1)));
  itemsEl.querySelectorAll('[data-cart-dec]').forEach((b) => b.addEventListener('click', () => changeQty(b.dataset.cartDec, -1)));
  attachProductImages(itemsEl);
  renderPaymentOptions();
}

function openCart() {
  document.getElementById('cart-drawer').classList.add('open');
  document.getElementById('cart-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeCart() {
  document.getElementById('cart-drawer').classList.remove('open');
  document.getElementById('cart-overlay').classList.add('hidden');
  document.body.style.overflow = '';
}

async function handleCheckout() {
  if (!getToken()) {
    showToast('Please login to checkout');
    setTimeout(() => { window.location.href = '/login.html?redirect=/'; }, 800);
    return;
  }
  const items = getCartItems().map(({ product, qty }) => ({ productId: product.id, quantity: qty }));
  if (!items.length) return;

  const methods = getAvailablePaymentMethods();
  if (!methods.length) {
    showToast('No payment methods available');
    return;
  }

  const user = getUser();
  const deliveryAddress = getLocationDisplayText(state.location) || user?.address;
  const deliveryCity = state.location?.city || user?.city;
  const locationMeta = {
    deliveryLocationId:
      state.location?.id && state.location.id !== 'current' ? state.location.id : null,
    deliveryLocationLabel: getLocationDisplayText(state.location) || state.location?.label || null,
  };
  try {
    const { order } = await createOrder(
      items,
      deliveryAddress,
      deliveryCity,
      state.paymentMethod,
      locationMeta
    );
    showToast(`Order ${order.id.slice(0, 8)}… placed!`);

    if (isWhatsAppEnabled(state.settings)) {
      const waUrl = buildWhatsAppUrl(
        state.settings.whatsapp_number,
        buildOrderWhatsAppMessage(state.settings, order)
      );
      if (waUrl && state.paymentMethod === 'cod') {
        setTimeout(() => {
          if (confirm('Order placed! Send order details on WhatsApp to confirm delivery?')) {
            window.open(waUrl, '_blank', 'noopener');
          }
        }, 400);
      }
    }

    state.cart = {};
    updateCartUI();
    renderProducts();
    closeCart();
  } catch (err) {
    showToast(err.message || 'Checkout failed');
  }
}

function applyLocation(loc) {
  state.location = loc;
  saveDeliveryLocation(loc);
  setDeliveryUI();
  loadProducts();
}

function getLocationOptions() {
  const saved = loadDeliveryLocation();
  const opts = [...state.locations];
  if (saved?.isCurrent && !opts.some((l) => l.id === 'current')) {
    opts.unshift(saved);
  } else if (state.location?.isCurrent && !opts.some((l) => l.id === 'current')) {
    opts.unshift(state.location);
  }
  return opts;
}

async function handleDetectLocation() {
  const btn = document.getElementById('detect-location-btn');
  const label = document.getElementById('detect-location-label');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  if (label) label.textContent = 'Detecting location…';
  showToast('Detecting your location…');
  try {
    const loc = await detectCurrentLocation();
    applyLocation(loc);
    closeLocationModal();
    showToast('Location updated');
  } catch (err) {
    const msg = err.code != null ? geolocationErrorMessage(err) : (err.message || 'Could not detect location');
    showToast(msg);
  } finally {
    btn.disabled = false;
    if (label) label.textContent = 'Use my current location';
  }
}

function openLocationModal() {
  const list = document.getElementById('location-list');
  const opts = getLocationOptions();
  list.innerHTML = opts
    .map(
      (loc) => `
    <li>
      <button type="button" class="location-option ${loc.id === state.location.id ? 'active' : ''}" data-loc="${loc.id}">
        <strong>${getLocationOptionTitle(loc)}${loc.isCurrent ? ' 📍' : ''}</strong>
        <span>Delivery in ${loc.mins} min</span>
      </button>
    </li>`
    )
    .join('');
  list.querySelectorAll('.location-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      const loc = opts.find((l) => l.id === btn.dataset.loc);
      if (loc) {
        applyLocation(loc);
        closeLocationModal();
        showToast('Delivery location updated');
      }
    });
  });
  document.getElementById('location-modal').classList.remove('hidden');
  document.getElementById('location-overlay').classList.remove('hidden');
}

function closeLocationModal() {
  document.getElementById('location-modal').classList.add('hidden');
  document.getElementById('location-overlay').classList.add('hidden');
}

function bindEvents() {
  document.getElementById('cart-open-btn')?.addEventListener('click', openCart);
  document.getElementById('mobile-cart-bar')?.addEventListener('click', openCart);
  document.getElementById('cart-close-btn')?.addEventListener('click', closeCart);
  document.getElementById('cart-overlay')?.addEventListener('click', closeCart);
  document.getElementById('cart-shop-btn')?.addEventListener('click', closeCart);
  document.getElementById('checkout-btn')?.addEventListener('click', handleCheckout);
  document.getElementById('logout-btn')?.addEventListener('click', () => {
    clearAuth();
    updateAuthUI();
    showToast('Signed out');
  });
  document.getElementById('location-btn')?.addEventListener('click', openLocationModal);
  document.getElementById('detect-location-btn')?.addEventListener('click', handleDetectLocation);
  document.getElementById('location-close')?.addEventListener('click', closeLocationModal);
  document.getElementById('location-overlay')?.addEventListener('click', closeLocationModal);

  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');
  let searchTimer;
  searchInput?.addEventListener('input', () => {
    state.search = searchInput.value;
    searchClear?.classList.toggle('hidden', !state.search);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadProducts, 300);
  });
  searchClear?.addEventListener('click', () => {
    searchInput.value = '';
    state.search = '';
    searchClear.classList.add('hidden');
    loadProducts();
  });
}

async function loadStorefront() {
  try {
    const data = await fetchStorefront();
    state.settings = data.settings || {};
    state.promos = data.promos || [];
    state.locations = data.locations || [];
    state.filterChips = data.filterChips || [];
    state.trustBadges = data.trustBadges || [];
    if (!state.location && state.locations.length) {
      const defaultMins = Number(state.settings.default_delivery_mins) || 11;
      state.location = { ...state.locations[0], mins: state.locations[0].mins ?? defaultMins };
    }
    applySiteSettings();
    renderTrustBadges();
    renderPromos();
    renderChips();
  } catch (err) {
    console.error(err);
  }
}

async function init() {
  const savedLoc = loadDeliveryLocation();
  applySearchPlaceholder();
  bindEvents();
  await loadStorefront();
  if (savedLoc?.label) {
    state.location = { ...state.location, ...savedLoc };
  }
  setDeliveryUI();
  updateAuthUI();
  await loadCategories();
  await loadProducts();
  updateCartUI();
  setInterval(() => {
    if (!state.promos.length) return;
    state.promoIndex = (state.promoIndex + 1) % state.promos.length;
    renderPromos();
  }, 5000);
}

init();
