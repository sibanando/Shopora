import { query } from '../db.js';

const INTEGRATION_SETTINGS = [
  ['cod_enabled', 'true'],
  ['cod_label', 'Cash on Delivery'],
  ['online_payment_enabled', 'false'],
  ['online_payment_label', 'Pay Online (UPI/Card)'],
  ['whatsapp_enabled', 'true'],
  ['whatsapp_number', '919876543210'],
  ['whatsapp_button_label', 'Chat on WhatsApp'],
  ['whatsapp_help_message', 'Hi Shopora, I need help with my order.'],
  ['whatsapp_order_template', 'Hi Shopora, I placed order {order_id} for ₹{total}. Payment: {payment_method}. Please confirm.'],
  ['whatsapp_show_floating', 'true'],
];

export async function migrateIntegrations() {
  await query(`
    ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(32) NOT NULL DEFAULT 'cod'
  `);

  for (const [key, value] of INTEGRATION_SETTINGS) {
    await query(
      `INSERT INTO site_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO NOTHING`,
      [key, value]
    );
  }
}

export async function getIntegrationSettings() {
  const keys = INTEGRATION_SETTINGS.map(([key]) => key);
  const result = await query(
    `SELECT key, value FROM site_settings WHERE key = ANY($1)`,
    [keys]
  );
  const settings = {};
  for (const row of result.rows) settings[row.key] = row.value;
  return settings;
}

export function isPaymentMethodAllowed(method, settings) {
  if (method === 'cod') return settings.cod_enabled !== 'false';
  if (method === 'online') return settings.online_payment_enabled === 'true';
  return false;
}
