import { getRootPath } from './utils.js';

export const TAB_ORDER = ['index.html', 'about-us.html', 'products.html', 'news.html', 'support.html'];
const DETAIL_PAGES = ['product-detail.html', 'news-detail.html', 'checkout.html'];

const pageCache = new Map();
const fetchInFlight = new Map();
const loadedCss = new Set();

let isTransitioning = false;
let onRouteChangeCb = null;
let currentRoutePath = window.location.pathname;
let currentRouteSearch = window.location.search;

export function normalizeFile(pathname) {
  const file = String(pathname || '').split('/').pop();
  return (!file || file === '/') ? 'index.html' : file;
}

export function getTabIndex(pathname) {
  return TAB_ORDER.indexOf(normalizeFile(pathname));
}

function computeNavDirection(fromPath, toPath) {
  const from = normalizeFile(fromPath);
  const to = normalizeFile(toPath);
  if (from === to) return 'forward';
  const fromIdx = TAB_ORDER.indexOf(from);
  const toIdx = TAB_ORDER.indexOf(to);
  if (fromIdx >= 0 && toIdx >= 0) {
    return toIdx > fromIdx ? 'forward' : 'back';
  }
  if (DETAIL_PAGES.includes(to) && !DETAIL_PAGES.includes(from)) return 'forward';
  if (DETAIL_PAGES.includes(from) && TAB_ORDER.includes(to)) return 'back';
  return 'forward';
}

function getTabUrl(idx) {
  const base = getRootPath();
  return idx === 0 ? `${base}index.html` : `${base}pages/${TAB_ORDER[idx]}`;
}

function ensureStage() {
  let stage = document.querySelector('.pn-stage');
  const mainEl = document.querySelector('main');
  if (!stage && mainEl && mainEl.parentElement) {
    stage = document.createElement('div');
    stage.className = 'pn-stage';
    mainEl.parentElement.insertBefore(stage, mainEl);
    stage.appendChild(mainEl);
  }
  return stage;
}

function resolveDocUrls(rootEl, baseHref) {
  rootEl.querySelectorAll('a[href]').forEach(a => {
    const raw = a.getAttribute('href');
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) return;
    try {
      const u = new URL(raw, baseHref);
      if (u.origin === window.location.origin) {
        a.setAttribute('href', u.pathname + u.search + u.hash);
      }
    } catch {}
  });
  rootEl.querySelectorAll('img[src], source[src]').forEach(el => {
    const raw = el.getAttribute('src');
    if (!raw || raw.startsWith('data:')) return;
    try {
      const u = new URL(raw, baseHref);
      if (u.origin === window.location.origin) {
        el.setAttribute('src', u.pathname);
      }
    } catch {}
  });
  rootEl.querySelectorAll('source[srcset]').forEach(el => {
    const raw = el.getAttribute('srcset');
    if (!raw || raw.startsWith('data:')) return;
    try {
      const u = new URL(raw, baseHref);
      if (u.origin === window.location.origin) {
        el.setAttribute('srcset', u.pathname);
      }
    } catch {}
  });
}

function seedCurrentPageCache() {
  const curPath = window.location.pathname;
  if (pageCache.has(curPath)) return;
  const mainEl = document.querySelector('main');
  if (!mainEl) return;

  resolveDocUrls(mainEl, window.location.href);

  const cssHrefs = [];
  document.head.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('http')) return;
    const abs = new URL(href, window.location.href).pathname;
    loadedCss.add(abs);
    if (!abs.endsWith('/styles.css')) cssHrefs.push(abs);
  });

  pageCache.set(curPath, {
    title: document.title,
    mainId: mainEl.id,
    mainClass: mainEl.className,
    mainHtml: mainEl.innerHTML,
    cssHrefs,
    preparedEl: null
  });
}

async function fetchPage(rawUrl) {
  const urlObj = new URL(rawUrl, window.location.href);
  const key = urlObj.pathname;
  if (pageCache.has(key)) return pageCache.get(key);
  if (fetchInFlight.has(key)) return fetchInFlight.get(key);

  const p = fetch(urlObj.pathname).then(async res => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const docMain = doc.querySelector('main');
    if (!docMain) throw new Error('Missing <main>');

    resolveDocUrls(docMain, urlObj.href);

    const cssHrefs = [];
    doc.head.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
      const href = link.getAttribute('href');
      if (!href || href.startsWith('http')) return;
      const abs = new URL(href, urlObj.href).pathname;
      if (!abs.endsWith('/styles.css')) cssHrefs.push(abs);
    });

    const entry = {
      title: doc.title || 'Premier Nuts',
      mainId: docMain.id || '',
      mainClass: docMain.className || '',
      mainHtml: docMain.innerHTML,
      cssHrefs,
      preparedEl: null
    };
    pageCache.set(key, entry);
    return entry;
  }).finally(() => {
    fetchInFlight.delete(key);
  });

  fetchInFlight.set(key, p);
  return p;
}

function areStylesLoaded(cssHrefs) {
  return cssHrefs.every(href => loadedCss.has(href));
}

function nextFrame() {
  return new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });
}

function waitTransitionEnd(el, fallbackMs = 340) {
  return new Promise(resolve => {
    if (!el) { resolve(); return; }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      el.removeEventListener('transitionend', onEnd);
      resolve();
    };
    const onEnd = (e) => {
      if (e.target === el && e.propertyName === 'transform') finish();
    };
    el.addEventListener('transitionend', onEnd);
    setTimeout(finish, fallbackMs);
  });
}

function ensureStyles(cssHrefs) {
  const waits = [];
  for (const href of cssHrefs) {
    if (loadedCss.has(href)) continue;
    const existing = Array.from(document.head.querySelectorAll('link[rel="stylesheet"]'))
      .find(l => {
        try { return new URL(l.href, window.location.href).pathname === href; } catch { return false; }
      });
    if (existing) {
      loadedCss.add(href);
      continue;
    }
    waits.push(new Promise(resolve => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      const done = () => { loadedCss.add(href); resolve(); };
      link.addEventListener('load', done, { once: true });
      link.addEventListener('error', done, { once: true });
      setTimeout(done, 1200);
      document.head.appendChild(link);
    }));
  }
  return Promise.all(waits);
}

function createMainElement(entry) {
  const el = document.createElement('main');
  if (entry.mainId) el.id = entry.mainId;
  if (entry.mainClass) el.className = entry.mainClass;
  el.innerHTML = entry.mainHtml;
  // Clear static data-mounted flags so cloned markup mounts fresh
  el.removeAttribute('data-mounted');
  el.querySelectorAll('[data-mounted]').forEach(node => node.removeAttribute('data-mounted'));
  return el;
}

function takePreparedMain(urlObj, entry) {
  if (!urlObj.search && entry.preparedEl) {
    const el = entry.preparedEl;
    entry.preparedEl = null;
    return { mainEl: el, alreadyMounted: true };
  }
  return { mainEl: createMainElement(entry), alreadyMounted: false };
}

async function prepareTabEntry(rawUrl) {
  try {
    const urlObj = new URL(rawUrl, window.location.href);
    const entry = await fetchPage(urlObj.href);
    await ensureStyles(entry.cssHrefs);
    if (!entry.preparedEl && urlObj.pathname !== currentRoutePath) {
      const el = createMainElement(entry);
      await mountFeaturesForUrl(urlObj, el);
      entry.preparedEl = el;
    }
  } catch {}
}

function afterTransitionRefresh(oldPath) {
  if (TAB_ORDER.includes(normalizeFile(oldPath))) {
    setTimeout(() => prepareTabEntry(oldPath), 120);
  }
}

async function mountFeaturesForUrl(urlObj, scopeEl) {
  const file = normalizeFile(urlObj.pathname);
  const search = urlObj.search || '';
  try {
    if (file === 'index.html') {
      const [{ mountCatalog }, { mountHomeNews }] = await Promise.all([
        import('../features/catalog/catalog.js'),
        import('../features/news/home-news.js')
      ]);
      await Promise.all([mountCatalog(scopeEl, search), mountHomeNews(scopeEl)]);
    } else if (file === 'products.html') {
      const { mountCatalog } = await import('../features/catalog/catalog.js');
      await mountCatalog(scopeEl, search);
    } else if (file === 'product-detail.html') {
      const { mountProductDetail } = await import('../features/product-detail/product-detail.js');
      await mountProductDetail(scopeEl, search);
    } else if (file === 'news.html') {
      const { mountNews } = await import('../features/news/news.js');
      await mountNews(scopeEl, search);
    } else if (file === 'news-detail.html') {
      const { mountNewsDetail } = await import('../features/news/news-detail.js');
      await mountNewsDetail(scopeEl, search);
    } else if (file === 'checkout.html') {
      const { mountCheckout } = await import('../features/checkout/checkout.js');
      await mountCheckout(scopeEl);
    } else if (file === 'support.html') {
      const { mountContactForm } = await import('../features/contact/contact-form.js');
      mountContactForm(scopeEl, search);
    }
  } catch (err) {
    console.error('Feature mount error:', err);
  }
}

function syncHeaderSearchInput(urlObj) {
  const searchInput = document.querySelector('.search-box input');
  if (!searchInput) return;
  const q = new URLSearchParams(urlObj.search).get('q');
  searchInput.value = q ? q : '';
}

function commitLocation(urlObj, title, pushState) {
  document.title = title;
  currentRoutePath = urlObj.pathname;
  currentRouteSearch = urlObj.search;
  if (pushState) {
    window.history.pushState({ pnUrl: urlObj.href }, '', urlObj.pathname + urlObj.search + urlObj.hash);
  }
  syncHeaderSearchInput(urlObj);
  if (onRouteChangeCb) onRouteChangeCb(urlObj.pathname, true);
}

function finishScroll(urlObj) {
  if (urlObj.hash) {
    const target = document.getElementById(urlObj.hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
      return;
    }
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function createSlideLayer(mainEl, scrollY) {
  const layer = document.createElement('div');
  layer.className = 'pn-slide-layer';
  layer.style.top = `${scrollY}px`;
  layer.appendChild(mainEl);
  return layer;
}

export async function navigateTo(rawUrl, options = {}) {
  const urlObj = new URL(rawUrl, window.location.href);
  if (urlObj.origin !== window.location.origin) {
    window.location.assign(urlObj.href);
    return;
  }

  const { pushState = true } = options;

  // Same URL + same query (e.g. hash-only change) -> scroll without re-sliding
  if (urlObj.pathname === currentRoutePath && urlObj.search === currentRouteSearch) {
    if (urlObj.hash) {
      const target = document.getElementById(urlObj.hash.slice(1));
      if (target) target.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (pushState) window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (isTransitioning) return;
  isTransitioning = true;

  const dir = options.dir || computeNavDirection(currentRoutePath, urlObj.pathname);

  try {
    const entry = await fetchPage(urlObj.href);
    await ensureStyles(entry.cssHrefs);

    const stage = ensureStage();
    const oldMain = stage?.querySelector(':scope > main');
    if (!stage || !oldMain) {
      window.location.assign(urlObj.href);
      return;
    }

    const prevPath = currentRoutePath;
    const scrollY = window.scrollY;
    const vw = stage.clientWidth || window.innerWidth;
    const { mainEl: newMain, alreadyMounted } = takePreparedMain(urlObj, entry);
    const newLayer = createSlideLayer(newMain, scrollY);
    newLayer.style.transform = `translate3d(${dir === 'forward' ? vw : -vw}px, 0, 0)`;

    stage.classList.add('pn-stage--sliding');
    stage.style.minHeight = `${Math.max(oldMain.offsetHeight, scrollY + window.innerHeight - 73)}px`;
    oldMain.style.willChange = 'transform';
    stage.appendChild(newLayer);

    if (!alreadyMounted) {
      await mountFeaturesForUrl(urlObj, newMain);
    }

    void newLayer.offsetWidth;
    await nextFrame();

    const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
    oldMain.style.transition = `transform 250ms ${ease}`;
    oldMain.style.transform = `translate3d(${dir === 'forward' ? -vw : vw}px, 0, 0)`;
    newLayer.style.transition = `transform 250ms ${ease}`;
    newLayer.style.transform = 'translate3d(0, 0, 0)';

    commitLocation(urlObj, entry.title, pushState);

    await waitTransitionEnd(newLayer, 310);

    stage.insertBefore(newMain, oldMain);
    oldMain.remove();
    newLayer.remove();
    stage.classList.remove('pn-stage--sliding');
    stage.style.minHeight = '';

    finishScroll(urlObj);
    afterTransitionRefresh(prevPath);
  } catch (err) {
    console.warn('Router navigation fallback:', err);
    window.location.assign(urlObj.href);
  } finally {
    isTransitioning = false;
  }
}

function prefetchTabs() {
  const run = () => {
    // Warm the tab feature chunks in module cache, then pre-build live tab DOM nodes
    Promise.all([
      import('../features/catalog/catalog.js').catch(() => {}),
      import('../features/news/home-news.js').catch(() => {}),
      import('../features/news/news.js').catch(() => {}),
      import('../features/contact/contact-form.js').catch(() => {})
    ]).then(() => {
      TAB_ORDER.forEach((_, idx) => {
        prepareTabEntry(getTabUrl(idx));
      });
    });
  };

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(run, { timeout: 600 });
  } else {
    setTimeout(run, 250);
  }
}

function initLiveTabSwipe() {
  let activePointerId = null;
  let startX = 0;
  let startY = 0;
  let lockStartX = 0;
  let swipeScrollY = 0;
  let startTime = 0;
  let currentIdx = -1;
  let locked = null; // 'h' | 'v' | null
  let effectiveDx = 0;
  let vw = 390;

  let stage = null;
  let currentMain = null;
  let previewLayer = null;
  let previewMain = null;
  let previewEntry = null;
  let previewUrlObj = null;
  let previewIdx = -1;
  let previewDir = 0; // +1 = swiping left (to next tab), -1 = swiping right (to prev tab)
  let previewReady = false;
  let previewRequested = false;

  const cleanupSwipeDom = (reclaimPreview = false) => {
    if (previewMain && reclaimPreview && previewEntry && previewUrlObj && !previewUrlObj.search && !previewEntry.preparedEl) {
      previewMain.remove();
      previewEntry.preparedEl = previewMain;
    }
    if (previewLayer && previewLayer.isConnected) {
      previewLayer.remove();
    }
    if (currentMain) {
      currentMain.style.transition = '';
      currentMain.style.transform = '';
      currentMain.style.willChange = '';
    }
    if (stage) {
      stage.classList.remove('pn-stage--sliding');
      stage.style.minHeight = '';
    }
    const indicator = document.querySelector('.bn-indicator');
    if (indicator) {
      indicator.style.transition = '';
      if (currentIdx >= 0) indicator.style.transform = `translate3d(${currentIdx * 100}%, 0, 0)`;
    }
    activePointerId = null;
    previewLayer = null;
    previewMain = null;
    previewEntry = null;
    previewUrlObj = null;
    previewReady = false;
    previewRequested = false;
  };

  const mountPreviewNode = (entry, urlObj, dirStep) => {
    previewEntry = entry;
    previewUrlObj = urlObj;
    const { mainEl, alreadyMounted } = takePreparedMain(urlObj, entry);
    previewMain = mainEl;
    previewLayer = createSlideLayer(previewMain, swipeScrollY);
    previewLayer.style.transition = 'none';
    previewLayer.style.transform = `translate3d(${(dirStep > 0 ? vw : -vw) + effectiveDx}px, 0, 0)`;

    stage.classList.add('pn-stage--sliding');
    stage.style.minHeight = `${Math.max(currentMain.offsetHeight, swipeScrollY + window.innerHeight - 73)}px`;
    currentMain.style.willChange = 'transform';
    stage.appendChild(previewLayer);
    previewReady = true;

    if (!alreadyMounted) {
      mountFeaturesForUrl(urlObj, previewMain);
    }
  };

  const attachPreviewSync = (dirStep) => {
    const nextIdx = currentIdx + dirStep;
    if (nextIdx < 0 || nextIdx >= TAB_ORDER.length) return false;
    const urlStr = getTabUrl(nextIdx);
    const urlObj = new URL(urlStr, window.location.href);
    const cached = pageCache.get(urlObj.pathname);
    if (cached && areStylesLoaded(cached.cssHrefs)) {
      previewRequested = true;
      mountPreviewNode(cached, urlObj, dirStep);
      return true;
    }
    return false;
  };

  const attachPreviewAsync = async (dirStep) => {
    const nextIdx = currentIdx + dirStep;
    if (nextIdx < 0 || nextIdx >= TAB_ORDER.length) return;
    previewRequested = true;
    const urlStr = getTabUrl(nextIdx);
    const urlObj = new URL(urlStr, window.location.href);

    try {
      const entry = pageCache.get(urlObj.pathname) || await fetchPage(urlStr);
      await ensureStyles(entry.cssHrefs);
      if (locked !== 'h' || !stage || !currentMain) return;
      mountPreviewNode(entry, urlObj, dirStep);
    } catch {}
  };

  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || window.innerWidth >= 840 || isTransitioning) return;
    if (activePointerId !== null) {
      if (locked === 'h') cleanupSwipeDom();
      locked = 'v';
      return;
    }
    if (e.target.closest('.cat-strip, .news-filters, .search-suggestions, .autocomplete-list, input, textarea, select')) {
      locked = 'v';
      return;
    }
    currentIdx = getTabIndex(window.location.pathname);
    if (currentIdx < 0) {
      locked = 'v';
      return;
    }

    stage = ensureStage();
    currentMain = stage?.querySelector(':scope > main');
    if (!stage || !currentMain) {
      locked = 'v';
      return;
    }

    activePointerId = e.pointerId;
    vw = stage.clientWidth || window.innerWidth || 390;
    startX = e.clientX;
    startY = e.clientY;
    lockStartX = e.clientX;
    swipeScrollY = window.scrollY;
    startTime = Date.now();
    effectiveDx = 0;
    locked = null;
    previewLayer = null;
    previewMain = null;
    previewEntry = null;
    previewUrlObj = null;
    previewIdx = -1;
    previewDir = 0;
    previewReady = false;
    previewRequested = false;
  }, { passive: true });

  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch' || e.pointerId !== activePointerId || window.innerWidth >= 840 || locked === 'v' || isTransitioning) {
      return;
    }

    if (!locked) {
      const preDx = e.clientX - startX;
      const preDy = e.clientY - startY;
      if (Math.abs(preDy) > 8 && Math.abs(preDy) >= Math.abs(preDx)) {
        locked = 'v';
        return;
      }
      if (Math.abs(preDx) > 12 && Math.abs(preDx) > Math.abs(preDy) * 1.35) {
        locked = 'h';
        lockStartX = e.clientX; // Re-baseline at lock -> starts smoothly from 0px!
        swipeScrollY = window.scrollY;
        previewDir = preDx < 0 ? 1 : -1;
        previewIdx = currentIdx + previewDir;
        if (previewIdx >= 0 && previewIdx < TAB_ORDER.length && !previewRequested) {
          if (!attachPreviewSync(previewDir)) {
            attachPreviewAsync(previewDir);
          }
        }
      } else {
        return;
      }
    }

    const curDx = e.clientX - lockStartX;
    const hasTarget = previewIdx >= 0 && previewIdx < TAB_ORDER.length;
    if (hasTarget) {
      effectiveDx = previewDir > 0 ? Math.min(0, curDx) : Math.max(0, curDx);
    } else {
      effectiveDx = curDx * 0.2;
    }

    currentMain.style.transition = 'none';
    currentMain.style.transform = `translate3d(${effectiveDx}px, 0, 0)`;

    if (previewReady && previewLayer) {
      previewLayer.style.transition = 'none';
      previewLayer.style.transform = `translate3d(${(previewDir > 0 ? vw : -vw) + effectiveDx}px, 0, 0)`;
    }

    if (hasTarget) {
      const indicator = document.querySelector('.bn-indicator');
      if (indicator) {
        const progress = Math.max(-1, Math.min(1, -effectiveDx / vw));
        indicator.style.transition = 'none';
        indicator.style.transform = `translate3d(${(currentIdx + progress) * 100}%, 0, 0)`;
      }
    }
  }, { passive: true });

  const handleEnd = async (e) => {
    if (e.pointerType !== 'touch' || e.pointerId !== activePointerId) return;
    activePointerId = null;

    if (locked !== 'h') {
      locked = null;
      return;
    }
    locked = null;

    const elapsed = Date.now() - startTime;
    const isCancel = e.type === 'pointercancel';
    const hasTarget = previewIdx >= 0 && previewIdx < TAB_ORDER.length;
    const shouldCommit = !isCancel && hasTarget && (Math.abs(effectiveDx) >= vw * 0.22 || (Math.abs(effectiveDx) >= 40 && elapsed < 260));
    const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';

    const indicator = document.querySelector('.bn-indicator');
    if (indicator) indicator.style.transition = '';

    if (shouldCommit && previewReady && previewLayer && previewMain && previewEntry && previewUrlObj) {
      isTransitioning = true;
      const prevPath = currentRoutePath;
      currentMain.style.transition = `transform 230ms ${ease}`;
      currentMain.style.transform = `translate3d(${previewDir > 0 ? -vw : vw}px, 0, 0)`;
      previewLayer.style.transition = `transform 230ms ${ease}`;
      previewLayer.style.transform = 'translate3d(0, 0, 0)';

      commitLocation(previewUrlObj, previewEntry.title, true);

      await waitTransitionEnd(previewLayer, 300);

      stage.insertBefore(previewMain, currentMain);
      currentMain.remove();
      previewLayer.remove();
      stage.classList.remove('pn-stage--sliding');
      stage.style.minHeight = '';

      finishScroll(previewUrlObj);
      afterTransitionRefresh(prevPath);

      previewLayer = null;
      previewMain = null;
      currentMain = null;
      isTransitioning = false;
      return;
    }

    if (shouldCommit && !previewReady) {
      cleanupSwipeDom(false);
      navigateTo(getTabUrl(previewIdx), { dir: previewDir > 0 ? 'forward' : 'back' });
      return;
    }

    // Spring back cleanly on cancel or edge rubber-band
    isTransitioning = true;
    currentMain.style.transition = `transform 210ms ${ease}`;
    currentMain.style.transform = 'translate3d(0, 0, 0)';
    if (previewReady && previewLayer) {
      previewLayer.style.transition = `transform 210ms ${ease}`;
      previewLayer.style.transform = `translate3d(${previewDir > 0 ? vw : -vw}px, 0, 0)`;
    }
    if (indicator && currentIdx >= 0) {
      indicator.style.transform = `translate3d(${currentIdx * 100}%, 0, 0)`;
    }

    await waitTransitionEnd(currentMain, 260);
    cleanupSwipeDom(true);
    isTransitioning = false;
  };

  document.addEventListener('pointerup', handleEnd, { passive: true });
  document.addEventListener('pointercancel', handleEnd, { passive: true });
}

export function initPageRouter({ onRouteChange } = {}) {
  onRouteChangeCb = onRouteChange || null;
  ensureStage();
  seedCurrentPageCache();

  // Intercept internal link clicks (replaces harsh page reload with smooth horizontal slide)
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const link = e.target.closest('a');
    if (!link || !link.href) return;
    const rawHref = link.getAttribute('href') || '';
    if (link.target === '_blank' || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || link.href.startsWith('javascript:')) return;
    if (link.origin !== window.location.origin) return;

    const urlObj = new URL(link.href);
    // Close open search suggestions or mobile search drawer cleanly
    const suggestions = document.querySelector('.search-suggestions');
    const searchBox = document.querySelector('.search-box');
    const mobileSearchBtn = document.querySelector('.mobile-search-btn');
    if (suggestions) suggestions.hidden = true;
    if (searchBox) searchBox.classList.remove('is-open');
    mobileSearchBtn?.setAttribute('aria-expanded', 'false');

    e.preventDefault();
    navigateTo(urlObj.href, { pushState: true });
  });

  window.addEventListener('popstate', () => {
    navigateTo(window.location.href, { pushState: false });
  });

  initLiveTabSwipe();
  prefetchTabs();
}
