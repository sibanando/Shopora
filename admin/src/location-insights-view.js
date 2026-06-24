import { api } from './api.js';
import { navState, esc, formatRupee, daysSelectHTML } from './nav-state.js';

export async function locationInsightsView() {
  const locationId = navState.locationInsightsId;
  if (!locationId) return '<p class="err">No location selected</p>';

  const days = navState.days;
  const data = await api(`/api/admin/locations/${locationId}/insights?days=${days}`);

  return `
    <div class="head-row">
      <div>
        <button type="button" class="link back-btn" id="insights-back">← Back to Storefront</button>
        <h1>${esc(data.location.label)}</h1>
        <p class="hint">${esc(data.location.slug)} · ${data.location.deliveryMins} min delivery</p>
      </div>
      ${daysSelectHTML('insights-days', days)}
    </div>

    <div class="insights-grid stats-grid">
      <div class="stat"><span>Orders</span><strong>${data.summary.orders}</strong></div>
      <div class="stat"><span>Revenue</span><strong>${formatRupee(data.summary.revenue)}</strong></div>
      <div class="stat"><span>Customers</span><strong>${data.summary.customers}</strong></div>
      <div class="stat"><span>Catalog products</span><strong>${data.summary.catalogProducts}</strong></div>
      <div class="stat"><span>AOV</span><strong>${formatRupee(data.summary.aov)}</strong></div>
    </div>

    <div class="panel">
      <h3>CRM segments</h3>
      <div class="segment-row">
        <span class="segment-pill">New <span class="segment-count">${data.segments.new}</span></span>
        <span class="segment-pill">Repeat <span class="segment-count">${data.segments.repeat}</span></span>
        <span class="segment-pill">High value <span class="segment-count">${data.segments.highValue}</span></span>
      </div>
      <div class="insights-actions">
        <button type="button" class="btn" id="open-analytics-location">Open in Analytics</button>
        <button type="button" class="btn" id="open-crm-location">Open in CRM</button>
        <button type="button" class="btn primary" id="manage-products-location">Manage products</button>
      </div>
    </div>

    <div class="panel">
      <h3>Top products</h3>
      <table class="table">
        <thead><tr><th>Product</th><th>Qty</th><th>Revenue</th></tr></thead>
        <tbody>${data.topProducts
          .map(
            (p) => `
          <tr><td>${esc(p.productName)}</td><td>${p.quantity}</td><td>${formatRupee(p.revenue)}</td></tr>`
          )
          .join('') || '<tr><td colspan="3">No purchases yet</td></tr>'}</tbody>
      </table>
    </div>

    <div class="panel">
      <h3>Recent customers</h3>
      <table class="table">
        <thead><tr><th>Name</th><th>Email</th><th>Orders</th><th>Spent</th><th>Last order</th></tr></thead>
        <tbody>${data.recentCustomers
          .map(
            (c) => `
          <tr>
            <td>${esc(c.name)}</td>
            <td>${esc(c.email)}</td>
            <td>${c.orderCount}</td>
            <td>${formatRupee(c.totalSpent)}</td>
            <td>${c.lastOrderAt ? new Date(c.lastOrderAt).toLocaleDateString() : '—'}</td>
          </tr>`
          )
          .join('') || '<tr><td colspan="5">No customers yet</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function bindLocationInsightsEvents(navigate) {
  document.getElementById('insights-days')?.addEventListener('change', (e) => {
    navState.days = Number(e.target.value);
    navigate('location-insights');
  });
  document.getElementById('insights-back')?.addEventListener('click', () => navigate('storefront'));
  document.getElementById('open-analytics-location')?.addEventListener('click', () => {
    navState.locationId = navState.locationInsightsId;
    navigate('analytics');
  });
  document.getElementById('open-crm-location')?.addEventListener('click', () => {
    navState.locationId = navState.locationInsightsId;
    navigate('crm');
  });
  document.getElementById('manage-products-location')?.addEventListener('click', () => {
    navigate('storefront', { manageLocationId: navState.locationInsightsId });
  });
}
