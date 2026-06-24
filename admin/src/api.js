const API = import.meta.env.VITE_API_URL || '';

export function getToken() {
  return localStorage.getItem('shopora_admin_token');
}

export function setAuth(token, user) {
  localStorage.setItem('shopora_admin_token', token);
  localStorage.setItem('shopora_admin_user', JSON.stringify(user));
}

export function getAdminUser() {
  try {
    return JSON.parse(localStorage.getItem('shopora_admin_user') || 'null');
  } catch {
    return null;
  }
}

export function clearAuth() {
  localStorage.removeItem('shopora_admin_token');
  localStorage.removeItem('shopora_admin_user');
}

let onUnauthorized = () => {};

/** Register handler to redirect UI when an authenticated request gets 401 */
export function setUnauthorizedHandler(fn) {
  onUnauthorized = typeof fn === 'function' ? fn : () => {};
}

function handleUnauthorized(hadToken) {
  if (!hadToken) return;
  clearAuth();
  onUnauthorized();
}

export async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    handleUnauthorized(true);
    throw new Error(data.error || 'Session expired. Please sign in again.');
  }
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

export async function login(email, password) {
  const data = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (data.user.role !== 'admin') throw new Error('Admin access only');
  setAuth(data.token, data.user);
  return data.user;
}

export async function uploadProductImage(file) {
  const form = new FormData();
  form.append('image', file);
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API}/api/admin/upload/product-image`, {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) {
    handleUnauthorized(true);
    throw new Error(data.error || 'Session expired. Please sign in again.');
  }
  if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);
  return data;
}
