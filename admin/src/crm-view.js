import { api, getToken, clearAuth } from './api.js';
import { navState, esc, formatRupee, daysSelectHTML } from './nav-state.js';
import { showToast } from './toast.js';

const SEGMENTS = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'repeat', label: 'Repeat' },
  { id: 'high_value', label: 'High value' },
];

export async function crmView() {
  const days = navState.days;
  const segment = navState.crmSegment;
  const locParam = navState.locationId ? `&locationId=${navState.locationId}` : '';

  const [segments, customers, storefront] = await Promise.all([
    api(`/api/admin/crm/segments?days=${days}${locParam}`),
    api(`/api/admin/crm/customers?days=${days}${locParam}${segment !== 'all' ? `&segment=${segment}` : ''}`),
    api('/api/admin/storefront'),
  ]);

  const locationOptions = [
    '<option value="">All locations</option>',
    '<option value="unassigned">Unassigned</option>',
    ...(storefront.locations || []).map(
      (l) =>
        `<option value="${l.id}" ${navState.locationId === l.id ? 'selected' : ''}>${esc(l.label)}</option>`
    ),
  ].join('');

  return `
    <div class="head-row">
      <h1>CRM</h1>
      <div class="head-actions">
        ${daysSelectHTML('crm-days', days)}
        <button type="button" class="btn" id="crm-export">Export CSV</button>
      </div>
    </div>

    <div class="filter-row">
      <label class="filter-label">Location
        <select id="crm-location-filter">${locationOptions}</select>
      </label>
    </div>

    <div class="segment-row">
      ${SEGMENTS.map(
        (s) => `
        <button type="button" class="segment-pill ${segment === s.id ? 'active' : ''}" data-segment="${s.id}">
          ${s.label}
          <span class="segment-count">${segments.segments[s.id === 'high_value' ? 'highValue' : s.id] ?? segments.segments.all}</span>
        </button>`
      ).join('')}
    </div>

    <table class="table">
      <thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>City</th><th>Orders</th><th>Spent</th><th>Last order</th><th>Segment</th></tr></thead>
      <tbody>${customers.customers
        .map(
          (c) => `
        <tr>
          <td><strong>${esc(c.name)}</strong></td>
          <td>${esc(c.email)}</td>
          <td>${esc(c.phone || '—')}</td>
          <td>${esc(c.city || '—')}</td>
          <td>${c.orderCount}</td>
          <td>${formatRupee(c.totalSpent)}</td>
          <td>${c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString() : '—'}</td>
          <td><span class="pill">${c.segment}</span></td>
        </tr>`
        )
        .join('') || '<tr><td colspan="8">No customers in this period</td></tr>'}</tbody>
    </table>`;
}

export function bindCrmEvents(navigate) {
  document.getElementById('crm-days')?.addEventListener('change', (e) => {
    navState.days = Number(e.target.value);
    navigate('crm');
  });
  document.getElementById('crm-location-filter')?.addEventListener('change', (e) => {
    navState.locationId = e.target.value;
    navigate('crm');
  });
  document.querySelectorAll('.segment-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      navState.crmSegment = btn.dataset.segment;
      navigate('crm');
    });
  });
  document.getElementById('crm-export')?.addEventListener('click', async () => {
    const days = navState.days;
    const params = new URLSearchParams({ days });
    if (navState.locationId) params.set('locationId', navState.locationId);
    if (navState.crmSegment !== 'all') params.set('segment', navState.crmSegment);
    const token = getToken();
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/admin/crm/customers/export?${params}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.status === 401) {
        clearAuth();
        window.location.reload();
        return;
      }
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'crm-customers.csv';
      a.click();
      URL.revokeObjectURL(url);
      showToast('CSV exported', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}
