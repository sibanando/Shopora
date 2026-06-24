import { getToken, getUser, clearAuth, updateProfile, fetchMyOrders } from './api.js';

if (!getToken()) {
  window.location.href = '/login.html?redirect=/profile.html';
}

const user = getUser();
document.getElementById('f-name').value = user?.name || '';
document.getElementById('f-email').value = user?.email || '';
document.getElementById('f-phone').value = user?.phone || '';
document.getElementById('f-address').value = user?.address || '';
document.getElementById('f-city').value = user?.city || 'Bengaluru';

document.getElementById('logout-btn')?.addEventListener('click', () => {
  clearAuth();
  window.location.href = '/login.html';
});

document.getElementById('profile-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const errEl = document.getElementById('form-error');
  const okEl = document.getElementById('form-success');
  errEl.classList.add('hidden');
  try {
    await updateProfile({
      name: fd.get('name'),
      phone: fd.get('phone'),
      address: fd.get('address'),
      city: fd.get('city'),
    });
    okEl.classList.remove('hidden');
  } catch (ex) {
    errEl.textContent = ex.message;
    errEl.classList.remove('hidden');
  }
});

const fmt = (n) => `₹${Math.round(n)}`;

async function loadOrders() {
  const el = document.getElementById('orders-list');
  try {
    const { orders } = await fetchMyOrders();
    if (!orders.length) {
      el.innerHTML = '<p class="muted">No orders yet. <a href="/">Start shopping</a></p>';
      return;
    }
    el.innerHTML = orders.map((o) => `
      <article class="order-card">
        <div class="order-head">
          <strong>#${o.id.slice(0, 8)}</strong>
          <span class="order-status ${o.status}">${o.status.replace(/_/g, ' ')}</span>
        </div>
        <p class="muted">${new Date(o.createdAt).toLocaleString()} · ${fmt(o.total)} · ${o.paymentMethod === 'online' ? 'Online' : 'COD'}</p>
        <ul>${o.items.map((i) => `<li>${i.productName} × ${i.quantity}</li>`).join('')}</ul>
      </article>`).join('');
  } catch {
    el.innerHTML = '<p class="muted">Could not load orders</p>';
  }
}

loadOrders();
