import { api, getAdminUser } from './api.js';
import { pageHeader, dataTableWrap, statusBadge } from './nav-state.js';

let userTab = 'customer';

function roleLabel(role) {
  return role === 'admin' ? 'Admin' : 'Customer';
}

function userRows(users) {
  const me = getAdminUser();
  return users.map((u) => `
    <tr>
      <td>
        <strong>${u.name}</strong>
        ${me?.id === u.id ? '<span class="pill pill-muted">You</span>' : ''}
      </td>
      <td>${u.email}</td>
      <td><span class="pill ${u.role === 'admin' ? 'pill-admin' : ''}">${roleLabel(u.role)}</span></td>
      <td class="cell-muted">${u.phone || '—'}</td>
      <td class="cell-muted">${u.city || '—'}</td>
      <td class="cell-muted">${new Date(u.createdAt).toLocaleDateString()}</td>
      <td class="action-col actions-cell">
        <span class="action-group">
          <button type="button" class="link edit-user" data-id="${u.id}">Edit</button>
          <button type="button" class="link reset-user-pw" data-id="${u.id}">Reset password</button>
          ${me?.id !== u.id ? `<button type="button" class="link del-user" data-id="${u.id}" data-role="${u.role}">Delete</button>` : ''}
        </span>
      </td>
    </tr>`).join('');
}

export async function usersView(activeTab = userTab) {
  userTab = activeTab;
  const { users } = await api('/api/admin/users');
  const customers = users.filter((u) => u.role === 'customer');
  const admins = users.filter((u) => u.role === 'admin');
  const visible = activeTab === 'admin' ? admins : customers;

  return `
    ${pageHeader(
      'Users',
      'Manage customer accounts and admin access for the Shopora panel.',
      `<button type="button" class="btn primary" id="add-user">+ Add ${activeTab === 'admin' ? 'admin' : 'customer'}</button>`
    )}

    <div class="tab-row">
      <button type="button" class="tab-btn ${activeTab === 'customer' ? 'active' : ''}" data-user-tab="customer">
        Customers <span class="tab-count">${customers.length}</span>
      </button>
      <button type="button" class="tab-btn ${activeTab === 'admin' ? 'active' : ''}" data-user-tab="admin">
        Admins <span class="tab-count">${admins.length}</span>
      </button>
    </div>

    <div class="form-panel hidden" id="user-form-panel">
      <div class="form-panel-head"><h3 class="form-panel-title" id="user-form-title">Add user</h3></div>
      <form id="user-form" class="form-grid form-grid--3">
        <input type="hidden" name="id" />
        <label>Full name<input name="name" required /></label>
        <label>Email<input name="email" type="email" required /></label>
        <label>Role
          <select name="role">
            <option value="customer">Customer</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <label>Phone<input name="phone" placeholder="9123456780" /></label>
        <label>City<input name="city" value="Bengaluru" /></label>
        <label class="full-width">Address<textarea name="address" rows="2" placeholder="Delivery address"></textarea></label>
        <label id="password-field" class="full-width">
          Password
          <input name="password" type="password" minlength="6" placeholder="Min 6 characters" />
        </label>
        <div class="form-actions">
          <button type="submit" class="btn primary">Save user</button>
          <button type="button" class="btn" id="cancel-user">Cancel</button>
        </div>
      </form>
    </div>

    ${dataTableWrap(`
    <table class="table">
      <thead>
        <tr>
          <th>Name</th><th>Email</th><th>Role</th><th>Phone</th><th>City</th><th>Joined</th><th class="action-col">Actions</th>
        </tr>
      </thead>
      <tbody>${visible.length ? userRows(visible) : `<tr><td colspan="7" class="empty-cell">No ${activeTab === 'admin' ? 'admins' : 'customers'} yet.</td></tr>`}</tbody>
    </table>`)}`;
}

export function bindUsersEvents(onRefresh) {
  document.querySelectorAll('[data-user-tab]').forEach((btn) => {
    btn.addEventListener('click', () => onRefresh(btn.dataset.userTab));
  });

  document.getElementById('add-user')?.addEventListener('click', () => {
    const panel = document.getElementById('user-form-panel');
    const form = document.getElementById('user-form');
    panel.classList.remove('hidden');
    document.getElementById('user-form-title').textContent =
      userTab === 'admin' ? 'Add admin' : 'Add customer';
    form.reset();
    form.querySelector('[name=id]').value = '';
    form.querySelector('[name=role]').value = userTab;
    form.querySelector('[name=city]').value = 'Bengaluru';
    form.querySelector('[name=password]').required = true;
    document.getElementById('password-field').classList.remove('hidden');
  });

  document.getElementById('cancel-user')?.addEventListener('click', () => {
    document.getElementById('user-form-panel').classList.add('hidden');
  });

  document.getElementById('user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const id = fd.get('id');
    const payload = {
      name: fd.get('name'),
      email: fd.get('email'),
      role: fd.get('role'),
      phone: fd.get('phone') || null,
      address: fd.get('address') || null,
      city: fd.get('city') || null,
    };
    if (!id) payload.password = fd.get('password');
    if (id) {
      await api(`/api/admin/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await api('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) });
    }
    onRefresh(userTab);
  });

  document.querySelectorAll('.edit-user').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const { users } = await api('/api/admin/users');
      const u = users.find((x) => x.id === btn.dataset.id);
      if (!u) return;
      document.getElementById('user-form-panel').classList.remove('hidden');
      document.getElementById('user-form-title').textContent = 'Edit user';
      const f = document.getElementById('user-form');
      f.querySelector('[name=id]').value = u.id;
      f.querySelector('[name=name]').value = u.name;
      f.querySelector('[name=email]').value = u.email;
      f.querySelector('[name=role]').value = u.role;
      f.querySelector('[name=phone]').value = u.phone || '';
      f.querySelector('[name=city]').value = u.city || '';
      f.querySelector('[name=address]').value = u.address || '';
      f.querySelector('[name=password]').required = false;
      document.getElementById('password-field').classList.add('hidden');
    });
  });

  document.querySelectorAll('.reset-user-pw').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pw = prompt('Enter new password (min 6 characters):');
      if (!pw || pw.length < 6) return;
      await api(`/api/admin/users/${btn.dataset.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: pw }),
      });
      alert('Password updated.');
    });
  });

  document.querySelectorAll('.del-user').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const role = btn.dataset.role;
      if (!confirm(`Delete this ${role}? This cannot be undone.`)) return;
      await api(`/api/admin/users/${btn.dataset.id}`, { method: 'DELETE' });
      onRefresh(userTab);
    });
  });
}
