import {
  isNestedPage as checkNestedPage,
  getRootPath,
  escapeHtml,
  fetchProducts,
  searchProducts,
  formatPrice,
  parsePrice
} from './utils.js';
import { PRODUCT_VISUALS, getProductBg } from './visuals.js';
import { getCartCount } from '../features/cart/cart.js';
import { TAB_ORDER, normalizeFile, initPageRouter, navigateTo } from './page-router.js';

// ================= SERVICE WORKER =================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(`${getRootPath()}sw.js`).catch(() => {});
}

// ================= SHARED HEADER, FOOTER & BOTTOM NAV =================
const rootPath = getRootPath();
const productsPath = `${rootPath}pages/products.html`;
const checkoutPath = `${rootPath}pages/checkout.html`;

const siteHeaderMarkup = `
<header class="site">
  <div class="header-row">
    <a href="${rootPath}index.html" class="brand" aria-label="Premier Nuts — Trang chủ">
      <picture>
        <source srcset="${rootPath}assets/images/premier-nuts-logo-2.webp" type="image/webp">
        <img src="${rootPath}assets/images/premier-nuts-logo-2.png" alt="Premier Nuts" width="92" height="44" fetchpriority="high" decoding="async">
      </picture>
    </a>
    <nav class="main-nav" aria-label="Điều hướng chính">
      <a href="${rootPath}index.html" data-page="index.html">Trang chủ</a>
      <a href="${rootPath}pages/about-us.html" data-page="about-us.html">Về chúng tôi</a>
      <a href="${rootPath}pages/news.html" data-page="news.html">Bản tin</a>
      <a href="${rootPath}pages/support.html" data-page="support.html">Hỗ trợ</a>
      <a href="${productsPath}" class="products-link" data-page="products.html">Sản phẩm</a>
    </nav>
    <div class="search-box" role="search">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="M21 21l-4.3-4.3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <input
        type="search"
        placeholder="Tìm hạt chia, sản phẩm..."
        aria-label="Tìm kiếm sản phẩm"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded="false"
        aria-controls="search-suggestions-list"
      >
      <div class="search-suggestions" id="search-suggestions-list" role="listbox" hidden></div>
    </div>
    <div class="header-actions">
      <button type="button" class="mobile-search-btn" aria-label="Mở thanh tìm kiếm" aria-expanded="false">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="M21 21l-4.3-4.3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
      <a href="${checkoutPath}" class="cart-icon-btn" aria-label="Giỏ hàng">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" stroke="currentColor" stroke-width="1.8"/><line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="1.8"/><path d="M16 10a4 4 0 0 1-8 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        <span class="cart-badge" hidden>0</span>
      </a>
    </div>
  </div>
</header>
`;

const siteFooterMarkup = `
<footer>
  <div class="foot-grid">
    <div>
      <div class="foot-brand">
        <picture>
          <source srcset="${rootPath}assets/images/premier-nuts-logo-2.webp" type="image/webp">
          <img src="${rootPath}assets/images/premier-nuts-logo-2.png" alt="Premier Nuts" width="66" height="32" loading="lazy" decoding="async">
        </picture>
        <span>Premier Nuts</span>
      </div>
      <p class="desc">Hạt dinh dưỡng và ngũ cốc sạch, tuyển chọn kỹ càng để mỗi bữa ăn của bạn đều trọn vẹn năng lượng.</p>
    </div>
    <div class="foot-col">
      <h5>Mua sắm</h5>
      <a href="${productsPath}">Tất cả sản phẩm</a>
      <a href="${productsPath}?category=${encodeURIComponent('Hạt chia')}">Hạt chia Premier Nuts</a>
      <a href="${rootPath}pages/news.html?category=recipe">Công thức &amp; cách dùng</a>
      <a href="${rootPath}pages/support.html?topic=${encodeURIComponent('Đặt số lượng lớn')}#lien-he">Đặt combo &amp; số lượng lớn</a>
    </div>
    <div class="foot-col">
      <h5>Về Premier Nuts</h5>
      <a href="${rootPath}pages/about-us.html">Về chúng tôi</a>
      <a href="${rootPath}pages/news.html">Bản tin</a>
      <a href="${rootPath}pages/support.html">Hỗ trợ &amp; FAQ</a>
      <a href="${rootPath}pages/support.html#chinh-sach">Chính sách đổi trả</a>
      <a href="${rootPath}pages/support.html#chinh-sach">Chính sách vận chuyển</a>
    </div>
    <div class="foot-col">
      <h5>Liên hệ</h5>
      <a href="tel:0949382374">0949 382 374</a>
      <a href="mailto:premiernutshcm@gmail.com">premiernutshcm@gmail.com</a>
      <a href="${rootPath}pages/support.html#lien-he">131/53/3 đường số 6, khu phố 1, p. Linh Xuân, Thủ Đức, TP HCM</a>
    </div>
  </div>
  <div class="foot-bottom">
    <span>© 2026 Premier Nuts. Bảo lưu mọi quyền.</span>
    <div class="social">
      <a href="https://www.facebook.com/share/19Z9yyJetr/?mibextid=wwXIfr" target="_blank" rel="noopener noreferrer" aria-label="Facebook Premier Nuts"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 8h2V4h-2a5 5 0 0 0-5 5v2H8v4h2v7h4v-7h3l1-4h-4V9a1 1 0 0 1 1-1Z" fill="var(--green-dark)"/></svg></a>
      <a href="https://www.tiktok.com/@premirenutsvn" target="_blank" rel="noopener noreferrer" aria-label="TikTok Premier Nuts"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5v3a3 3 0 0 1-3-3v8a8 8 0 1 1-8-8v3a5 5 0 0 0 1 5z" fill="var(--green-dark)"/></svg></a>
      <a href="https://zalo.me/0949382374" target="_blank" rel="noopener noreferrer" aria-label="Zalo Premier Nuts"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" stroke="var(--green-dark)" stroke-width="1.8"/><path d="M8 9h6l-6 6h6" stroke="var(--green-dark)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
    </div>
  </div>
</footer>`;

const bottomNavMarkup = `
<nav class="bottom-nav" aria-label="Menu di động">
  <span class="bn-indicator" aria-hidden="true"></span>
  <a href="${rootPath}index.html" class="bn-item" data-page="index.html">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 11 12 4l8 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
    Trang chủ
  </a>
  <a href="${rootPath}pages/about-us.html" class="bn-item" data-page="about-us.html">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="1.8"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    Về chúng tôi
  </a>
  <a href="${productsPath}" class="bn-item" data-page="products.html">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="4" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="1.8"/><rect x="13" y="4" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="1.8"/><rect x="4" y="13" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="1.8"/><rect x="13" y="13" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="1.8"/></svg>
    Sản phẩm
  </a>
  <a href="${rootPath}pages/news.html" class="bn-item" data-page="news.html">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 4h14v16H5z" stroke="currentColor" stroke-width="1.8"/><path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    Bản tin
  </a>
  <a href="${rootPath}pages/support.html" class="bn-item" data-page="support.html">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8"/><path d="M9.5 9.5a2.5 2.5 0 1 1 4.2 1.8c-1.1.8-1.7 1.2-1.7 2.7M12 17h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    Hỗ trợ
  </a>
</nav>`;

function resolveActiveNavKey(pathname = window.location.pathname) {
  const file = normalizeFile(pathname);
  if (file === 'product-detail.html') return 'products.html';
  if (file === 'news-detail.html') return 'news.html';
  return file;
}

function collectMatchingElements(rootEl, selector) {
  const list = Array.from(rootEl.querySelectorAll(selector));
  if (typeof rootEl.matches === 'function' && rootEl.matches(selector)) {
    list.unshift(rootEl);
  }
  return list;
}

function normalizeChromeUrls(containers) {
  const baseHref = window.location.href;
  const hrefSelector = 'a[href], link[rel="icon"][href], link[rel="apple-touch-icon"][href], link[rel="manifest"][href], link[rel="stylesheet"][href]';
  containers.forEach(rootEl => {
    if (!rootEl) return;
    collectMatchingElements(rootEl, hrefSelector).forEach(el => {
      const raw = el.getAttribute('href');
      if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) return;
      try {
        const u = new URL(raw, baseHref);
        if (u.origin === window.location.origin) {
          el.setAttribute('href', u.pathname + u.search + u.hash);
        }
      } catch {}
    });
    collectMatchingElements(rootEl, 'img[src], source[src]').forEach(el => {
      const raw = el.getAttribute('src');
      if (!raw || raw.startsWith('data:')) return;
      try {
        const u = new URL(raw, baseHref);
        if (u.origin === window.location.origin) {
          el.setAttribute('src', u.pathname);
        }
      } catch {}
    });
    collectMatchingElements(rootEl, 'source[srcset]').forEach(el => {
      const raw = el.getAttribute('srcset');
      if (!raw || raw.startsWith('data:')) return;
      try {
        const u = new URL(raw, baseHref);
        if (u.origin === window.location.origin) {
          el.setAttribute('srcset', u.pathname);
        }
      } catch {}
    });
  });
}

export function updateActiveNav(pathname = window.location.pathname, animateIndicator = true) {
  const activeKey = resolveActiveNavKey(pathname);
  document.querySelectorAll('.bn-item, nav.main-nav a').forEach(item => {
    const isActive = item.dataset.page === activeKey;
    item.classList.toggle('active', isActive);
    if (isActive) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  });

  const indicator = document.querySelector('.bottom-nav .bn-indicator');
  const bottomNav = document.querySelector('.bottom-nav');
  if (bottomNav) bottomNav.classList.remove('nav-hidden');

  if (indicator) {
    const tabIdx = TAB_ORDER.indexOf(activeKey);
    if (!animateIndicator) indicator.style.transition = 'none';
    if (tabIdx >= 0) {
      indicator.hidden = false;
      indicator.style.transform = `translate3d(${tabIdx * 100}%, 0, 0)`;
    } else {
      indicator.hidden = true;
    }
    if (!animateIndicator) {
      void indicator.offsetWidth;
      indicator.style.transition = '';
    }
  }
}

export function syncCartBadge() {
  try {
    const count = getCartCount();
    document.querySelectorAll('.cart-badge').forEach(b => {
      b.textContent = count;
      b.hidden = count === 0;
    });
    const fab = document.querySelector('.cart-fab');
    if (fab) {
      fab.hidden = count === 0;
    }
  } catch {}
}

function dismissAppSplash() {
  const splash = document.getElementById('app-splash');
  if (!splash || !document.documentElement.classList.contains('pn-launching')) {
    if (splash) splash.remove();
    return;
  }
  try { sessionStorage.setItem('pn_launched', '1'); } catch {}
  const elapsed = Date.now() - (window.__pnSplashStart || Date.now());
  const minHold = Math.max(0, 520 - elapsed);

  setTimeout(() => {
    if (!splash.isConnected) return;
    splash.classList.add('is-exiting');
    setTimeout(() => {
      document.documentElement.classList.remove('pn-launching');
      splash.remove();
    }, 290);
  }, minHold);
}

window.addEventListener('pageshow', () => {
  const splash = document.getElementById('app-splash');
  if (splash) splash.remove();
  document.documentElement.classList.remove('pn-launching');
});

function renderShell() {
  const headerRoot = document.querySelector('#site-header');
  const footerRoot = document.querySelector('#site-footer');
  const bottomNavRoot = document.querySelector('#site-bottom-nav');

  // Hydrate pre-rendered chrome cleanly without overwriting static Frame-1 DOM
  if (headerRoot && !headerRoot.querySelector('header.site')) {
    headerRoot.innerHTML = siteHeaderMarkup;
  }
  if (footerRoot && !footerRoot.querySelector('footer')) {
    footerRoot.innerHTML = siteFooterMarkup;
  }
  if (bottomNavRoot && !bottomNavRoot.querySelector('nav.bottom-nav')) {
    bottomNavRoot.innerHTML = bottomNavMarkup;
  }

  const fab = document.querySelector('.cart-fab');
  if (headerRoot && fab && fab.parentElement === headerRoot) {
    document.body.appendChild(fab);
  }

  // Convert relative paths on shared chrome & head icons/manifest to root-relative paths so pushState never breaks links/logos
  normalizeChromeUrls([document.head, headerRoot, footerRoot, bottomNavRoot, fab]);

  syncCartBadge();
  dismissAppSplash();
  window.addEventListener('cart-updated', syncCartBadge);
  window.addEventListener('storage', e => {
    if (e.key === 'pn_cart') syncCartBadge();
  });

  updateActiveNav(window.location.pathname, false);

  // Handle Header Search & Autocomplete
  const searchInput = document.querySelector('.search-box input');
  const searchIcon = document.querySelector('.search-box > svg');
  const suggestionsBox = document.querySelector('.search-suggestions');
  const mobileSearchBtn = document.querySelector('.mobile-search-btn');
  const searchBox = document.querySelector('.search-box');

  function closeSuggestions() {
    if (!suggestionsBox || !searchInput) return;
    suggestionsBox.hidden = true;
    searchInput.setAttribute('aria-expanded', 'false');
  }

  if (mobileSearchBtn && searchBox && searchInput) {
    mobileSearchBtn.addEventListener('click', () => {
      const open = searchBox.classList.toggle('is-open');
      mobileSearchBtn.setAttribute('aria-expanded', String(open));
      if (open) searchInput.focus();
    });
  }

  if (searchInput && suggestionsBox) {
    const qParams = new URLSearchParams(window.location.search);
    if (qParams.has('q')) {
      searchInput.value = qParams.get('q');
    }

    const doSearch = () => {
      const query = searchInput.value.trim();
      if (query) {
        closeSuggestions();
        searchBox?.classList.remove('is-open');
        mobileSearchBtn?.setAttribute('aria-expanded', 'false');
        navigateTo(`${productsPath}?q=${encodeURIComponent(query)}`);
      }
    };

    if (searchIcon) {
      searchIcon.style.cursor = 'pointer';
      searchIcon.addEventListener('click', doSearch);
    }

    let searchTimeout;
    let activeIndex = -1;

    searchInput.addEventListener('input', () => {
      activeIndex = -1;
      clearTimeout(searchTimeout);
      const query = searchInput.value.trim();

      if (!query) {
        closeSuggestions();
        return;
      }

      searchTimeout = setTimeout(async () => {
        try {
          const allProducts = await fetchProducts();
          const matches = searchProducts(allProducts, query).slice(0, 5);

          if (matches.length === 0) {
            suggestionsBox.innerHTML = '<div class="sg-empty">Không tìm thấy sản phẩm phù hợp.</div>';
            suggestionsBox.hidden = false;
            searchInput.setAttribute('aria-expanded', 'true');
            return;
          }

          suggestionsBox.innerHTML = matches.map(m => {
            const mediaBackground = getProductBg(m.mediaClass);
            const detailUrl = `${rootPath}pages/product-detail.html?id=${encodeURIComponent(m.id)}`;
            const priceLabel = m.variants?.length ? formatPrice(m.variants[0].price || parsePrice(m.price)) : m.price;
            return `
              <a href="${detailUrl}" class="sg-item" role="option">
                <div class="sg-img" style="background:${mediaBackground}">
                  <svg viewBox="0 0 64 64" aria-hidden="true">${PRODUCT_VISUALS[m.mediaClass] || ''}</svg>
                </div>
                <div class="sg-info">
                  <span class="sg-name">${escapeHtml(m.name)}</span>
                  <span class="sg-price">${escapeHtml(priceLabel)}</span>
                </div>
              </a>
            `;
          }).join('');

          suggestionsBox.hidden = false;
          searchInput.setAttribute('aria-expanded', 'true');
        } catch (err) {
          console.error('Search failed', err);
        }
      }, 220);
    });

    searchInput.addEventListener('keydown', e => {
      const items = suggestionsBox.querySelectorAll('.sg-item');

      if (e.key === 'Escape') {
        closeSuggestions();
        if (searchBox?.classList.contains('is-open')) {
          searchBox.classList.remove('is-open');
          mobileSearchBtn?.setAttribute('aria-expanded', 'false');
        }
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!suggestionsBox.hidden && items.length > 0) {
          e.preventDefault();
          items.forEach(item => item.classList.remove('active'));
          activeIndex = e.key === 'ArrowDown'
            ? (activeIndex + 1) % items.length
            : (activeIndex - 1 + items.length) % items.length;
          items[activeIndex].classList.add('active');
          items[activeIndex].scrollIntoView({ block: 'nearest' });
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (activeIndex >= 0 && activeIndex < items.length && !suggestionsBox.hidden) {
          closeSuggestions();
          navigateTo(items[activeIndex].href);
        } else {
          doSearch();
        }
      }
    });

    document.addEventListener('click', e => {
      if (!searchInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
        closeSuggestions();
      }
      if (searchBox && mobileSearchBtn && !searchBox.contains(e.target) && !mobileSearchBtn.contains(e.target)) {
        searchBox.classList.remove('is-open');
        mobileSearchBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Mobile Bottom Nav hide on scroll down, show on scroll up (cart FAB stays stationary)
  if (bottomNavRoot && bottomNavRoot.firstElementChild) {
    const navElement = bottomNavRoot.firstElementChild;
    let lastScrollY = window.scrollY;

    window.addEventListener('scroll', () => {
      if (window.innerWidth < 840) {
        const currentScrollY = window.scrollY;
        const hideNav = currentScrollY > lastScrollY && currentScrollY > 70;
        navElement.classList.toggle('nav-hidden', hideNav);
        lastScrollY = Math.max(0, currentScrollY);
      }
    }, { passive: true });
  }

  initPageRouter({ onRouteChange: updateActiveNav });
}

if (document.querySelector('#site-header') || document.readyState !== 'loading') {
  renderShell();
} else {
  document.addEventListener('DOMContentLoaded', renderShell, { once: true });
}

// Disable pinch-zoom gestures on mobile browsers (iOS Safari ignores user-scalable=no)
(function preventMobilePinchZoom() {
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(evt => {
    document.addEventListener(evt, e => e.preventDefault(), { passive: false });
  });
  document.addEventListener('touchmove', e => {
    if (e.touches && e.touches.length > 1) {
      e.preventDefault();
    }
  }, { passive: false });
})();

// Note: legacy standalone link interception removed — page-router handles same-origin navigation cleanly in standalone PWA mode too!
void checkNestedPage;
