import { login } from './api.js';

const params = new URLSearchParams(location.search);
const form = document.getElementById('login-form');
const errEl = document.getElementById('form-error');

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  errEl.classList.add('hidden');
  try {
    const user = await login(fd.get('email'), fd.get('password'));
    if (user.role === 'admin') {
      window.location.href = import.meta.env.VITE_ADMIN_URL || '/admin/';
      return;
    }
    window.location.href = params.get('redirect') || '/';
  } catch (ex) {
    errEl.textContent = ex.message;
    errEl.classList.remove('hidden');
  }
});
