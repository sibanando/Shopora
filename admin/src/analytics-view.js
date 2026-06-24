import { api } from './api.js';
import { navState, esc, formatRupee, daysSelectHTML } from './nav-state.js';

export async function analyticsView() {
  const days = navState.days;
  const [overview, byLocation, byProduct, storefront] = await Promise.all([
    api(`/api/admin/analytics/overview?days=${days}`),
    api(`/api/admin/analytics/by-location?days=${days}`),
    api(
      `/api/admin/analytics/by-product?days=${days}${navState.locationId ? `&locationId=${navState.locationId}` : ''}`
    ),
    api('/api/admin/storefront'),
  ]);

  const maxRevenue = Math.max(...byLocation.locations.map((l) => l.revenue), 1);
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
      <h1>Analytics</h1>
      ${daysSelectHTML('analytics-days', days)}
    </div>

    <div class="stats-grid">
      <div class="stat"><span>Orders</span><strong>${overview.totals.orders}</strong></div>
      <div class="stat"><span>Revenue</span><strong>${formatRupee(overview.totals.revenue)}</strong></div>
      <div class="stat"><span>Avg order value</span><strong>${formatRupee(overview.totals.aov)}</strong></div>
      <div class="stat"><span>Period</span><strong>${days} days</strong></div>
    </div>

    <div class="panel">
      <h3>Revenue by location</h3>
      <table class="table">
        <thead><tr><th>Location</th><th>Orders</th><th>Revenue</th><th>Share</th><th></th></tr></thead>
        <tbody>${byLocation.locations
          .map(
            (l) => `
          <tr>
            <td>${esc(l.locationLabel)}</td>
            <td>${l.orders}</td>
            <td>${formatRupee(l.revenue)}</td>
            <td class="bar-cell">
              <div class="bar-chart-row"><div class="bar-fill" style="width:${Math.round((l.revenue / maxRevenue) * 100)}%"></div></div>
            </td>
            <td>${
              l.locationId !== 'unassigned'
                ? `<button type="button" class="link view-location-insights" data-id="${l.locationId}">View</button>`
                : '—'
            }</td>
          </tr>`
          )
          .join('')}</tbody>
      </table>
    </div>

    <div class="panel">
      <div class="head-row">
        <h3>Top products</h3>
        <label class="filter-label">Location
          <select id="analytics-location-filter">${locationOptions}</select>
        </label>
      </div>
      <table class="table">
        <thead><tr><th>Product</th><th>Qty sold</th><th>Revenue</th></tr></thead>
        <tbody>${byProduct.products
          .map(
            (p) => `
          <tr>
            <td>${esc(p.productName)}</td>
            <td>${p.quantity}</td>
            <td>${formatRupee(p.revenue)}</td>
          </tr>`
          )
          .join('') || '<tr><td colspan="3">No product data for this period</td></tr>'}</tbody>
      </table>
    </div>`;
}

export function bindAnalyticsEvents(navigate) {
  document.getElementById('analytics-days')?.addEventListener('change', (e) => {
    navState.days = Number(e.target.value);
    navigate('analytics');
  });
  document.getElementById('analytics-location-filter')?.addEventListener('change', (e) => {
    navState.locationId = e.target.value;
    navigate('analytics');
  });
  document.querySelectorAll('.view-location-insights').forEach((btn) => {
    btn.addEventListener('click', () => {
      navState.locationInsightsId = btn.dataset.id;
      navigate('location-insights');
    });
  });
}
