import { register } from './api.js';

const form = document.getElementById('register-form');
const errEl = document.getElementById('form-error');

form?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  errEl.classList.add('hidden');
  try {
    await register({
      name: fd.get('name'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      address: fd.get('address'),
      password: fd.get('password'),
    });
    window.location.href = '/';
  } catch (ex) {
    errEl.textContent = ex.message;
    errEl.classList.remove('hidden');
  }
});
