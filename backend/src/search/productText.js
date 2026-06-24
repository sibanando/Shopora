export function buildProductSearchText(product) {
  return [
    product.name,
    product.weight,
    product.badge,
    product.category_name || product.categoryName,
    product.category_slug || product.categorySlug,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
}
