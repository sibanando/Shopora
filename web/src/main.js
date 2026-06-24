import { categories, promos, locations, products, filterChips } from './data.js';

const state = {
  cart: {},
  category: 'all',
  chip: 'all',
  search: '',
  location: locations[0],
  promoIndex: 0,
};

const ₹ = (n) => `₹${n}`;

function getCartQty(id) {
  return state.cart[id] || 0;
}

function getCartItems() {
  return Object.entries(state.cart)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ product: products.find((p) => p.id === id), qty }));
}

function getCartTotals() {
  const items = getCartItems();
  const itemsTotal = items.reduce((sum, { product, qty }) => sum + product.price * qty, 0);
  const itemCount = items.reduce((sum, { qty }) => sum + qty, 0);
  const deliveryFee = itemCount > 0 ? (itemsTotal >= 199 ? 0 : 25) : 0;
  const discount = itemCount >= 3 ? Math.min(40, Math.floor(itemsTotal * 0.05)) : 0;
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
  const { mins, label } = state.location;
  document.getElementById('delivery-mins').textContent = mins;
  document.getElementById('delivery-address').textContent = label;
  document.getElementById('drawer-delivery-mins').textContent = mins;
  document.getElementById('drawer-address').textContent = label.split('—').pop()?.trim() || label;
}

function renderPromos() {
  const track = document.getElementById('promo-track');
  const dots = document.getElementById('promo-dots');

  track.innerHTML = promos
    .map(
      (p, i) => `
    <article class="promo-card ${i === state.promoIndex ? 'active' : ''}" style="background:${p.gradient}">
      <div class="promo-content">
        <h3>${p.title}</h3>
        <p>${p.subtitle}</p>
      </div>
      <span class="promo-deco" aria-hidden="true">⚡</span>
    </article>
  `
    )
    .join('');

  dots.innerHTML = promos
    .map(
      (_, i) =>
        `<button type="button" class="promo-dot ${i === state.promoIndex ? 'active' : ''}" data-promo="${i}" aria-label="Slide ${i + 1}"></button>`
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
  grid.innerHTML = categories
    .filter((c) => c.id !== 'all')
    .map(
      (c) => `
    <button type="button" class="category-card ${state.category === c.id ? 'active' : ''}"
      data-category="${c.id}" style="--cat-bg:${c.color}">
      <span class="category-icon">${c.icon}</span>
      <span class="category-name">${c.name}</span>
    </button>
  `
    )
    .join('');

  grid.querySelectorAll('.category-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.category;
      renderCategories();
      renderChips();
      renderProducts();
    });
  });

  const footer = document.getElementById('footer-categories');
  footer.innerHTML = categories
    .filter((c) => c.id !== 'all')
    .map((c) => `<li><a href="#" data-footer-cat="${c.id}">${c.name}</a></li>`)
    .join('');

  footer.querySelectorAll('[data-footer-cat]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      state.category = a.dataset.footerCat;
      renderCategories();
      renderProducts();
      document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function renderChips() {
  const row = document.getElementById('filter-chips');
  row.innerHTML = filterChips
    .map(
      (c) => `
    <button type="button" class="chip ${state.chip === c.id ? 'active' : ''}" data-chip="${c.id}">${c.label}</button>
  `
    )
    .join('');

  row.querySelectorAll('.chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.chip = btn.dataset.chip;
      renderChips();
      renderProducts();
    });
  });
}

function renderDealStrip() {
  const deals = products.filter((p) => p.deal).slice(0, 4);
  document.getElementById('deal-strip').innerHTML = `
    <div class="deal-strip-inner">
      <div class="deal-strip-head">
        <h3>🔥 Deals you can't miss</h3>
        <span>See all deals →</span>
      </div>
      <div class="deal-scroll">
        ${deals
          .map(
            (p) => `
          <button type="button" class="deal-mini" data-deal-id="${p.id}">
            <img src="${p.image}" alt="" />
            <span>${p.name}</span>
            <strong>${₹(p.price)}</strong>
          </button>
        `
          )
          .join('')}
      </div>
    </div>
  `;

  document.querySelectorAll('.deal-mini').forEach((btn) => {
    btn.addEventListener('click', () => {
      addToCart(btn.dataset.dealId);
      document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function filterProducts() {
  let list = [...products];

  if (state.category !== 'all') {
    list = list.filter((p) => p.category === state.category);
  }

  if (state.search.trim()) {
    const q = state.search.toLowerCase();
    list = list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }

  switch (state.chip) {
    case 'deal':
      list = list.filter((p) => p.deal);
      break;
    case 'bestseller':
      list = list.filter((p) => p.badge === 'Bestseller');
      break;
    case 'under50':
      list = list.filter((p) => p.price < 50);
      break;
    case 'fresh':
      list = list.filter((p) => p.badge === 'Fresh');
      break;
  }

  return list;
}

function productCardHTML(p) {
  const qty = getCartQty(p.id);
  const discount = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;

  return `
    <article class="product-card" data-id="${p.id}">
      <div class="product-img-wrap">
        <img src="${p.image}" alt="${p.name}" loading="lazy" />
        ${p.badge ? `<span class="product-badge">${p.badge}</span>` : ''}
        ${discount ? `<span class="product-discount">${discount}% OFF</span>` : ''}
      </div>
      <div class="product-info">
        <p class="product-weight">${p.weight}</p>
        <h3 class="product-name">${p.name}</h3>
        <div class="product-price-row">
          <span class="price">${₹(p.price)}</span>
          ${p.mrp > p.price ? `<span class="mrp">${₹(p.mrp)}</span>` : ''}
        </div>
        ${
          qty === 0
            ? `<button type="button" class="add-btn" data-add="${p.id}">ADD</button>`
            : `<div class="qty-stepper">
                <button type="button" class="qty-btn" data-dec="${p.id}" aria-label="Decrease">−</button>
                <span>${qty}</span>
                <button type="button" class="qty-btn" data-inc="${p.id}" aria-label="Increase">+</button>
              </div>`
        }
      </div>
    </article>
  `;
}

function renderProducts() {
  const list = filterProducts();
  const grid = document.getElementById('product-grid');
  const empty = document.getElementById('empty-state');
  const heading = document.getElementById('products-heading');
  const count = document.getElementById('product-count');

  const catName = categories.find((c) => c.id === state.category)?.name;
  heading.textContent =
    state.search.trim()
      ? `Results for "${state.search}"`
      : state.category === 'all'
        ? 'Popular near you'
        : catName || 'Products';

  count.textContent = `${list.length} items`;
  grid.innerHTML = list.map(productCardHTML).join('');
  empty.classList.toggle('hidden', list.length > 0);

  grid.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => addToCart(btn.dataset.add));
  });
  grid.querySelectorAll('[data-inc]').forEach((btn) => {
    btn.addEventListener('click', () => changeQty(btn.dataset.inc, 1));
  });
  grid.querySelectorAll('[data-dec]').forEach((btn) => {
    btn.addEventListener('click', () => changeQty(btn.dataset.dec, -1));
  });
}

function addToCart(id) {
  state.cart[id] = (state.cart[id] || 0) + 1;
  const product = products.find((p) => p.id === id);
  showToast(`${product.name} added to cart`);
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

  const mobileBar = document.getElementById('mobile-cart-bar');
  mobileBar.classList.toggle('hidden', itemCount === 0);

  document.getElementById('bill-items').textContent = ₹(itemsTotal);
  document.getElementById('bill-delivery').textContent = deliveryFee === 0 ? 'FREE' : ₹(deliveryFee);
  document.getElementById('bill-discount').textContent = discount > 0 ? `−${₹(discount)}` : '−₹0';
  document.getElementById('bill-total').textContent = ₹(total);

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

  itemsEl.innerHTML = items
    .map(
      ({ product, qty }) => `
    <div class="cart-line">
      <img src="${product.image}" alt="" />
      <div class="cart-line-info">
        <strong>${product.name}</strong>
        <span>${product.weight}</span>
        <span class="cart-line-price">${₹(product.price * qty)}</span>
      </div>
      <div class="qty-stepper sm">
        <button type="button" class="qty-btn" data-cart-dec="${product.id}">−</button>
        <span>${qty}</span>
        <button type="button" class="qty-btn" data-cart-inc="${product.id}">+</button>
      </div>
    </div>
  `
    )
    .join('');

  itemsEl.querySelectorAll('[data-cart-inc]').forEach((btn) => {
    btn.addEventListener('click', () => changeQty(btn.dataset.cartInc, 1));
  });
  itemsEl.querySelectorAll('[data-cart-dec]').forEach((btn) => {
    btn.addEventListener('click', () => changeQty(btn.dataset.cartDec, -1));
  });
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

function openLocationModal() {
  const list = document.getElementById('location-list');
  list.innerHTML = locations
    .map(
      (loc) => `
    <li>
      <button type="button" class="location-option ${loc.id === state.location.id ? 'active' : ''}" data-loc="${loc.id}">
        <strong>${loc.label}</strong>
        <span>Delivery in ${loc.mins} min</span>
      </button>
    </li>
  `
    )
    .join('');

  list.querySelectorAll('.location-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.location = locations.find((l) => l.id === btn.dataset.loc);
      setDeliveryUI();
      closeLocationModal();
      showToast(`Delivery location updated`);
    });
  });

  document.getElementById('location-modal').classList.remove('hidden');
  document.getElementById('location-overlay').classList.remove('hidden');
}

function closeLocationModal() {
  document.getElementById('location-modal').classList.add('hidden');
  document.getElementById('location-overlay').classList.add('hidden');
}

async function checkHealth() {
  const healthApi = document.getElementById('health-api');
  const healthTime = document.getElementById('health-time');
  const storeStatus = document.getElementById('store-status');

  try {
    const res = await fetch('/health.json');
    const data = await res.json();
    healthApi.textContent = data.status.toUpperCase();
    healthApi.className = 'ops-value ok';
    healthTime.textContent = new Date().toLocaleTimeString();
    storeStatus.textContent = 'Store online';
    storeStatus.className = 'live-badge ok';
  } catch {
    healthApi.textContent = 'ERROR';
    healthApi.className = 'ops-value error';
    healthTime.textContent = new Date().toLocaleTimeString();
    storeStatus.textContent = 'Store offline';
    storeStatus.className = 'live-badge error';
  }
}

function bindEvents() {
  document.getElementById('cart-open-btn').addEventListener('click', openCart);
  document.getElementById('mobile-cart-bar').addEventListener('click', openCart);
  document.getElementById('cart-close-btn').addEventListener('click', closeCart);
  document.getElementById('cart-overlay').addEventListener('click', closeCart);
  document.getElementById('cart-shop-btn').addEventListener('click', closeCart);

  document.getElementById('checkout-btn').addEventListener('click', () => {
    showToast('Demo checkout — order placed successfully!');
    state.cart = {};
    updateCartUI();
    renderProducts();
    closeCart();
  });

  document.getElementById('location-btn').addEventListener('click', openLocationModal);
  document.getElementById('location-close').addEventListener('click', closeLocationModal);
  document.getElementById('location-overlay').addEventListener('click', closeLocationModal);

  document.getElementById('account-btn').addEventListener('click', () => {
    showToast('Account login — demo only');
  });

  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('search-clear');

  searchInput.addEventListener('input', () => {
    state.search = searchInput.value;
    searchClear.classList.toggle('hidden', !state.search);
    renderProducts();
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    state.search = '';
    searchClear.classList.add('hidden');
    renderProducts();
    searchInput.focus();
  });
}

function init() {
  setDeliveryUI();
  renderPromos();
  renderCategories();
  renderChips();
  renderDealStrip();
  renderProducts();
  updateCartUI();
  bindEvents();
  checkHealth();
  setInterval(checkHealth, 30000);
  setInterval(() => {
    state.promoIndex = (state.promoIndex + 1) % promos.length;
    renderPromos();
  }, 5000);
}

init();
