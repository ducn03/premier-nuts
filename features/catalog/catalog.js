import {
  escapeHtml,
  removeAccents,
  fetchProducts,
  searchProducts,
  getRootPath,
  withDeferredSkeleton,
  getExpectedProductCount
} from '../../shared/utils.js';
import { PRODUCT_VISUALS, getProductBg } from '../../shared/visuals.js';
import { addToCart } from '../cart/cart.js';

const cartIconSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" stroke="currentColor" stroke-width="1.8"/><line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="1.8"/><path d="M16 10a4 4 0 0 1-8 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const checkSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><polyline points="20 6 9 17 4 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function productCard(product, rootPath) {
  const tag = product.tag
    ? `<span class="p-tag ${escapeHtml(product.tagClass)}">${escapeHtml(product.tag)}</span>`
    : '';
  const oldPrice = product.oldPrice
    ? `<small>${escapeHtml(product.oldPrice)}</small>`
    : '';
  const mediaBackground = getProductBg(product.mediaClass);
  const defaultVariantId = Array.isArray(product.variants) && product.variants.length
    ? product.variants[0].id
    : '';

  return `<article class="p-card" data-product-id="${escapeHtml(product.id)}">
    <a class="p-card-link" href="${rootPath}pages/product-detail.html?id=${encodeURIComponent(product.id)}">
      <div class="p-media" style="background:${mediaBackground}">
        ${tag}
        <svg width="86" height="86" viewBox="0 0 64 64" aria-hidden="true">${PRODUCT_VISUALS[product.mediaClass] || ''}</svg>
      </div>
      <div class="p-body">
        <div class="p-cat">${escapeHtml(product.category)}</div>
        <div class="p-name">${escapeHtml(product.name)}</div>
        <div class="p-bottom">
          <div class="p-price">${escapeHtml(product.price)} ${oldPrice}</div>
        </div>
      </div>
    </a>
    <button
      type="button"
      class="p-add-cart"
      data-id="${escapeHtml(product.id)}"
      data-variant="${escapeHtml(defaultVariantId)}"
      data-name="${escapeHtml(product.name)}"
      aria-label="Thêm ${escapeHtml(product.name)} vào giỏ"
    >
      ${cartIconSvg}
    </button>
  </article>`;
}

function renderSkeletons(productList, count = 1) {
  if (!productList) return;
  productList.innerHTML = Array.from({ length: count }, () => `
    <div class="p-card p-card--skeleton" aria-hidden="true">
      <div class="p-card-link">
        <div class="p-media skeleton-box"></div>
        <div class="p-body">
          <div class="skeleton-box" style="width:45%;height:12px;margin-bottom:8px;"></div>
          <div class="skeleton-box" style="width:85%;height:16px;margin-bottom:12px;"></div>
          <div class="skeleton-box" style="width:40%;height:18px;"></div>
        </div>
      </div>
    </div>
  `).join('');
}

export async function mountCatalog(scope = document, urlSearch = window.location.search) {
  const productList = scope.querySelector('#product-list');
  if (!productList || productList.dataset.mounted === '1') return;
  productList.dataset.mounted = '1';

  const rootPath = getRootPath();
  const categoryFilters = scope.querySelectorAll('[data-category]');
  const isCatalogPage = Boolean(scope.classList?.contains('catalog-page') || scope.querySelector('.catalog-page'));

  const renderSearchStatus = (query, count) => {
    let statusBar = productList.parentElement?.querySelector('#search-status-bar');
    if (!isCatalogPage || !productList) return;

    if (!query) {
      if (statusBar) statusBar.remove();
      return;
    }

    if (!statusBar) {
      statusBar = document.createElement('div');
      statusBar.id = 'search-status-bar';
      statusBar.className = 'search-status-bar';
      productList.parentElement.insertBefore(statusBar, productList);
    }

    statusBar.innerHTML = `
      <span>Kết quả tìm kiếm cho <strong>“${escapeHtml(query)}”</strong> (${count} sản phẩm)</span>
      <button type="button" class="search-clear-btn">Xóa tìm kiếm ✕</button>
    `;

    statusBar.querySelector('.search-clear-btn')?.addEventListener('click', () => {
      const searchInput = document.querySelector('.search-box input');
      if (searchInput) searchInput.value = '';
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      window.history.replaceState({}, '', url);
      scope.querySelector('[data-category="all"]')?.click();
    });
  };

  const renderProducts = (products) => {
    productList.innerHTML = products.length
      ? products.map(p => productCard(p, rootPath)).join('')
      : `<div class="catalog-empty">
          <p>Chưa có sản phẩm phù hợp với tìm kiếm hoặc danh mục này.</p>
          <button type="button" class="cta-btn reset-catalog-btn">Xem tất cả sản phẩm →</button>
        </div>`;

    productList.querySelector('.reset-catalog-btn')?.addEventListener('click', () => {
      const searchInput = document.querySelector('.search-box input');
      if (searchInput) searchInput.value = '';
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      url.searchParams.delete('category');
      window.history.replaceState({}, '', url);
      scope.querySelector('[data-category="all"]')?.click();
    });
  };

  const expectedCount = isCatalogPage ? getExpectedProductCount() : Math.min(4, getExpectedProductCount());

  try {
    const { result: products } = await withDeferredSkeleton(
      [productList],
      () => renderSkeletons(productList, expectedCount),
      () => fetchProducts()
    );
    let filteredProducts = products;

    if (isCatalogPage) {
      const urlParams = new URLSearchParams(urlSearch);
      const q = (urlParams.get('q') || '').trim();
      const catParam = (urlParams.get('category') || '').trim();

      if (q) {
        filteredProducts = searchProducts(products, q);
        renderSearchStatus(q, filteredProducts.length);

        const normQ = removeAccents(q.toLowerCase());
        let matchedChip = false;
        categoryFilters.forEach(item => {
          const catVal = item.dataset.category;
          const isMatch = catVal && catVal !== 'all' && normQ.includes(removeAccents(catVal.toLowerCase()));
          item.classList.toggle('active', Boolean(isMatch));
          if (isMatch) matchedChip = true;
        });
        if (!matchedChip) {
          scope.querySelector('[data-category="all"]')?.classList.add('active');
        }
      } else if (catParam && catParam !== 'all') {
        const normCatParam = removeAccents(catParam.toLowerCase());
        filteredProducts = products.filter(p => removeAccents(p.catalogGroup.toLowerCase()) === normCatParam);
        categoryFilters.forEach(item => {
          const catVal = item.dataset.category || '';
          item.classList.toggle('active', removeAccents(catVal.toLowerCase()) === normCatParam);
        });
      }
    }

    renderProducts(isCatalogPage ? filteredProducts : products.slice(0, 4));

    categoryFilters.forEach(filter => {
      filter.addEventListener('click', () => {
        const category = filter.dataset.category;
        const filtered = category === 'all'
          ? products
          : products.filter(p => p.catalogGroup === category);

        categoryFilters.forEach(item => item.classList.toggle('active', item === filter));

        const url = new URL(window.location.href);
        url.searchParams.delete('q');
        if (category === 'all') url.searchParams.delete('category');
        else url.searchParams.set('category', category);
        window.history.replaceState({}, '', url);

        const searchInput = document.querySelector('.search-box input');
        if (searchInput) searchInput.value = '';
        renderSearchStatus('', 0);
        renderProducts(filtered);
      });
    });

    if (!productList.dataset.bound) {
      productList.dataset.bound = '1';
      productList.addEventListener('click', e => {
        const btn = e.target.closest('.p-add-cart');
        if (!btn) return;
        e.preventDefault();
        addToCart(btn.dataset.id, 1, btn.dataset.variant || '');
        btn.classList.add('p-add-cart--added');
        btn.innerHTML = checkSvg;
        setTimeout(() => {
          btn.classList.remove('p-add-cart--added');
          btn.innerHTML = cartIconSvg;
        }, 1200);
      });
    }
  } catch (error) {
    productList.innerHTML = '<p role="alert">Không thể tải danh sách sản phẩm. Vui lòng thử lại sau.</p>';
    console.error('Product loading failed:', error);
  }
}

if (document.querySelector('#product-list')) {
  mountCatalog(document);
}
