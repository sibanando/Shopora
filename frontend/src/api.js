const API_BASE = import.meta.env.VITE_API_URL || '';

export function getToken() {
  return localStorage.getItem('shopora_token');
}

export function setAuth(token, user) {
  localStorage.setItem('shopora_token', token);
  localStorage.setItem('shopora_user', JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem('shopora_token');
  localStorage.removeItem('shopora_user');
}

export function getUser() {
  try {
    return JSON.parse(localStorage.getItem('shopora_user') || 'null');
  } catch {
    return null;
  }
}

export async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export async function login(email, password) {
  const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  setAuth(data.token, data.user);
  return data.user;
}

export async function register(payload) {
  const data = await api('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
  setAuth(data.token, data.user);
  return data.user;
}

export async function fetchProducts(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return api(`/api/products${qs ? `?${qs}` : ''}`);
}

export async function fetchProductSearch(params = {}) {
  const qs = new URLSearchParams(params).toString();
  return api(`/api/products/search${qs ? `?${qs}` : ''}`);
}

export async function fetchCategories() {
  return api('/api/categories');
}

export async function createOrder(items, deliveryAddress, deliveryCity, paymentMethod = 'cod', locationMeta = {}) {
  return api('/api/orders', {
    method: 'POST',
    body: JSON.stringify({
      items,
      deliveryAddress,
      deliveryCity,
      paymentMethod,
      deliveryLocationId: locationMeta.deliveryLocationId || null,
      deliveryLocationLabel: locationMeta.deliveryLocationLabel || null,
    }),
  });
}

export async function updateProfile(payload) {
  const data = await api('/api/profile', { method: 'PUT', body: JSON.stringify(payload) });
  setAuth(getToken(), data.user);
  return data.user;
}

export async function fetchMyOrders() {
  return api('/api/profile/orders');
}

export async function fetchStorefront() {
  return api('/api/storefront');
}
