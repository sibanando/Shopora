const CATEGORY_EMOJI = {
  fruits: '🥬',
  dairy: '🥛',
  snacks: '🍿',
  drinks: '🥤',
  instant: '🍜',
  bakery: '🥐',
  personal: '🧴',
  home: '🏠',
};

const CATEGORY_BG = {
  fruits: '#ecfdf3',
  dairy: '#eff6ff',
  snacks: '#fff7ed',
  drinks: '#ecfeff',
  instant: '#fef3c7',
  bakery: '#fffbeb',
  personal: '#fdf4ff',
  home: '#f0fdf4',
};

export function resolveProductImage(product) {
  const url = product?.imageUrl?.trim();
  if (!url) return placeholderImage(product);
  if (url.includes('unsplash.com')) return placeholderImage(product);
  return url;
}

export function placeholderImage(product) {
  const emoji = CATEGORY_EMOJI[product?.categorySlug] || '🛒';
  const bg = CATEGORY_BG[product?.categorySlug] || '#ecfdf3';
  const label = (product?.name || 'Product').slice(0, 24).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect fill="${bg}" width="400" height="400"/><text x="200" y="200" font-size="104" text-anchor="middle">${emoji}</text><text x="200" y="340" font-family="Plus Jakarta Sans,system-ui,sans-serif" font-size="15" font-weight="700" fill="#0f1412" text-anchor="middle">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function bindProductImageFallback(img) {
  if (!img || img.dataset.fallbackBound) return;
  img.dataset.fallbackBound = '1';
  img.addEventListener('error', () => {
    if (img.src.startsWith('data:')) return;
    img.src = placeholderImage({
      name: img.dataset.name,
      categorySlug: img.dataset.category,
    });
  });
}

export function productImageAttrs(product) {
  const name = escapeAttr(product?.name || '');
  const category = escapeAttr(product?.categorySlug || '');
  return `src="${resolveProductImage(product)}" alt="" loading="lazy" data-name="${name}" data-category="${category}"`;
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}
