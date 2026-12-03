/**
 * cart.js — Quản lý giỏ hàng
 * Lưu { cartKey: quantity } vào localStorage (cartKey = productId hoặc productId::variantId).
 * Giá luôn lấy từ products.json — không bao giờ từ DOM hay localStorage.
 */

import { fetchProducts, parsePrice } from '../../shared/utils.js';

const CART_KEY = 'pn_cart';
const LEGACY_PRODUCT_ID_ALIAS = {
  'hat-chia-uc-nguyen-chat': 'hat-chia-premier-nuts'
};

export function getCartKey(productId, variantId = '') {
  return variantId ? `${productId}::${variantId}` : productId;
}

export function parseCartKey(cartKey) {
  const [rawId, variantId = ''] = String(cartKey).split('::');
  const productId = LEGACY_PRODUCT_ID_ALIAS[rawId] || rawId;
  return { productId, variantId };
}

function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || {};
  } catch {
    return {};
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  window.dispatchEvent(new CustomEvent('cart-updated', { detail: cart }));
}

export function addToCart(productId, qty = 1, variantId = '') {
  const cart = getCart();
  const key = getCartKey(productId, variantId);
  cart[key] = (cart[key] || 0) + qty;
  saveCart(cart);
}

export function removeFromCart(cartKey) {
  const cart = getCart();
  delete cart[cartKey];
  saveCart(cart);
}

export function updateQty(cartKey, qty) {
  const cart = getCart();
  if (qty <= 0) {
    delete cart[cartKey];
  } else {
    cart[cartKey] = qty;
  }
  saveCart(cart);
}

export function clearCart() {
  localStorage.removeItem(CART_KEY);
  window.dispatchEvent(new CustomEvent('cart-updated', { detail: {} }));
}

export function getCartCount() {
  return Object.values(getCart()).reduce((a, b) => a + (Number(b) || 0), 0);
}

export function getCartDistinctCount() {
  return Object.values(getCart()).filter(qty => Number(qty) > 0).length;
}

/** Trả về mảng { cartKey, product, variant, qty, unitPrice, lineTotal } với giá từ JSON */
export async function getCartItems() {
  const cart = getCart();
  const products = await fetchProducts();
  return Object.entries(cart).map(([cartKey, qty]) => {
    const { productId, variantId } = parseCartKey(cartKey);
    const product = products.find(p => p.id === productId);
    if (!product || qty <= 0) return null;

    const variants = Array.isArray(product.variants) ? product.variants : [];
    const variant = variantId
      ? variants.find(v => v.id === variantId) || variants[0] || null
      : (variants[0] || null);

    const priceSource = variant ? variant.price : product.price;
    const unitPrice = typeof priceSource === 'number' ? priceSource : parsePrice(priceSource);
    return {
      cartKey,
      product,
      variant,
      qty: Number(qty),
      unitPrice,
      lineTotal: unitPrice * Number(qty)
    };
  }).filter(Boolean);
}

export async function getCartTotal() {
  const items = await getCartItems();
  return items.reduce((sum, i) => sum + i.lineTotal, 0);
}
