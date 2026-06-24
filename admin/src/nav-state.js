/** Shared filter state for Analytics, CRM, and location drill-down */
export const navState = {
  days: 30,
  locationId: '',
  crmSegment: 'all',
  locationInsightsId: null,
  manageLocationId: null,
};

export function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatRupee(n) {
  return `₹${Math.round(Number(n) || 0)}`;
}

export function statusBadge(active, yesLabel = 'Active', noLabel = 'Inactive') {
  return active
    ? `<span class="status-badge status-badge--yes">${yesLabel}</span>`
    : `<span class="status-badge status-badge--no">${noLabel}</span>`;
}

export function pageHeader(title, subtitle, actionHtml = '') {
  return `
    <header class="page-header">
      <div class="page-header-text">
        <h1>${title}</h1>
        ${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ''}
      </div>
      ${actionHtml ? `<div class="page-header-actions">${actionHtml}</div>` : ''}
    </header>`;
}

export function dataTableWrap(tableHtml) {
  return `<div class="data-card"><div class="table-wrap">${tableHtml}</div></div>`;
}

export function formPanel(title, formHtml, extraClass = '') {
  return `
    <div class="form-panel hidden ${extraClass}" aria-live="polite">
      <div class="form-panel-head">
        <h3 class="form-panel-title">${title}</h3>
      </div>
      ${formHtml}
    </div>`;
}

export function daysSelectHTML(id, selected) {
  const opts = [7, 30, 90].map(
    (d) => `<option value="${d}" ${Number(selected) === d ? 'selected' : ''}>Last ${d} days</option>`
  );
  return `<label class="filter-label">${id ? '' : 'Period '}
    <select id="${id || 'days-filter'}" class="days-filter">${opts.join('')}</select>
  </label>`;
}
