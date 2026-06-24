export function normalizeWhatsAppNumber(number) {
  return String(number || '').replace(/\D/g, '');
}

export function buildWhatsAppUrl(number, message) {
  const digits = normalizeWhatsAppNumber(number);
  if (!digits) return '';
  const text = encodeURIComponent(message || '');
  return `https://wa.me/${digits}${text ? `?text=${text}` : ''}`;
}

export function fillWhatsAppTemplate(template, vars) {
  return String(template || '').replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? '');
}

export function isWhatsAppEnabled(settings) {
  return settings?.whatsapp_enabled !== 'false' && normalizeWhatsAppNumber(settings?.whatsapp_number);
}

export function buildOrderWhatsAppMessage(settings, order) {
  const template = settings.whatsapp_order_template
    || 'Hi Shopora, I placed order {order_id} for ₹{total}. Payment: {payment_method}. Please confirm.';
  return fillWhatsAppTemplate(template, {
    order_id: order.id?.slice(0, 8) || '',
    total: Math.round(order.total || 0),
    payment_method: order.paymentLabel || order.paymentMethod || 'COD',
  });
}
