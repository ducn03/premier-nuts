/**
 * shared/utils.js — Tiện ích dùng chung cho toàn site
 */

export function isNestedPage() {
  return window.location.pathname.split('/').includes('pages');
}

const SITE_BASE = new URL(isNestedPage() ? '../' : './', window.location.href).pathname;

export function getRootPath() {
  return SITE_BASE;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  }[ch]));
}

export function removeAccents(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim();
}

export function parsePrice(str) {
  return parseInt(String(str ?? '').replace(/[^\d]/g, ''), 10) || 0;
}

export function formatPrice(num) {
  return Number(num || 0).toLocaleString('vi-VN') + 'đ';
}

/** Chuyển "12.09.2026" -> "2026-09-12" cho thẻ <time datetime> */
export function toIsoDate(ddmmyyyy) {
  const parts = String(ddmmyyyy ?? '').trim().split('.');
  if (parts.length !== 3) return '';
  const [d, m, y] = parts;
  return `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

const PRODUCTS_CACHE_KEY = 'pn_cache_products_v1';
const PRODUCTS_COUNT_KEY = 'pn_products_count_v1';
const ARTICLES_CACHE_KEY = 'pn_cache_articles_v1';
const ARTICLES_SUMMARY_CACHE_KEY = 'pn_cache_articles_summary_v1';

function fetchJsonSWR(cacheKey, url, onData) {
  let cached = null;
  try {
    const raw = sessionStorage.getItem(cacheKey);
    if (raw) cached = JSON.parse(raw);
  } catch {}

  const networkPromise = fetch(url).then(res => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }).then(data => {
    try { sessionStorage.setItem(cacheKey, JSON.stringify(data)); } catch {}
    if (onData) onData(data);
    return data;
  });

  if (cached) {
    if (onData) onData(cached);
    networkPromise.catch(() => {});
    return Promise.resolve(cached);
  }
  return networkPromise;
}

export function getExpectedProductCount() {
  try {
    const n = parseInt(sessionStorage.getItem(PRODUCTS_COUNT_KEY) || '1', 10);
    return Number.isFinite(n) && n > 0 ? n : 1;
  } catch {
    return 1;
  }
}

export async function withDeferredSkeleton(containers, showSkeletonFn, taskFn, delayMs = 120) {
  const els = (Array.isArray(containers) ? containers : [containers]).filter(Boolean);
  let skeletonShown = false;
  const timer = setTimeout(() => {
    skeletonShown = true;
    showSkeletonFn();
  }, delayMs);

  try {
    const result = await taskFn();
    return { result, skeletonShown };
  } finally {
    clearTimeout(timer);
    if (skeletonShown) {
      els.forEach(el => {
        el.classList.remove('pn-fade-in');
        el.classList.add('pn-fade-in');
      });
    }
  }
}

let _productsPromise = null;
export function fetchProducts() {
  if (!_productsPromise) {
    const url = `${getRootPath()}features/catalog/products.json`;
    _productsPromise = fetchJsonSWR(PRODUCTS_CACHE_KEY, url, data => {
      if (Array.isArray(data)) {
        try { sessionStorage.setItem(PRODUCTS_COUNT_KEY, String(data.length)); } catch {}
      }
    }).catch(err => {
      _productsPromise = null;
      throw err;
    });
  }
  return _productsPromise;
}

let _articlesPromise = null;
export function fetchArticles() {
  if (!_articlesPromise) {
    const url = `${getRootPath()}features/news/articles.json`;
    _articlesPromise = fetchJsonSWR(ARTICLES_CACHE_KEY, url).catch(err => {
      _articlesPromise = null;
      throw err;
    });
  }
  return _articlesPromise;
}

let _articlesSummaryPromise = null;
export function fetchArticlesSummary() {
  if (!_articlesSummaryPromise) {
    const url = `${getRootPath()}features/news/articles-summary.json`;
    _articlesSummaryPromise = fetchJsonSWR(ARTICLES_SUMMARY_CACHE_KEY, url).catch(err => {
      _articlesSummaryPromise = null;
      throw err;
    });
  }
  return _articlesSummaryPromise;
}

/**
 * Tìm kiếm sản phẩm có trọng số (loại bỏ isSubsequence gây nhiễu).
 */
export function searchProducts(products, query) {
  const raw = String(query ?? '').trim();
  if (!raw) return products;

  const normQ = removeAccents(raw.toLowerCase());
  const tokens = normQ.split(/\s+/).filter(Boolean);

  const scored = [];
  for (const p of products) {
    const normName = removeAccents(p.name.toLowerCase());
    const normCat = removeAccents(p.category.toLowerCase());
    const normDesc = removeAccents((p.description || '').toLowerCase());
    const acronym = normName.split(/\s+/).map(w => w[0]).join('');

    let score = 0;
    if (normName === normQ) score = 100;
    else if (normName.startsWith(normQ)) score = 80;
    else if (normName.includes(normQ)) score = 60;
    else if (normCat.includes(normQ)) score = 45;
    else if (tokens.length > 1 && tokens.every(t => normName.includes(t) || normCat.includes(t))) score = 35;
    else if (normQ.length >= 2 && acronym.includes(normQ)) score = 25;
    else if (normQ.length >= 3 && normDesc.includes(normQ)) score = 15;

    if (score > 0) scored.push({ product: p, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map(s => s.product);
}
