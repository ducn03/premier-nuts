const CACHE_NAME = 'pn-v13';

const CORE_ASSETS = [
  '/',
  '/index.html',
  '/pages/products.html',
  '/pages/product-detail.html',
  '/pages/checkout.html',
  '/pages/news.html',
  '/pages/news-detail.html',
  '/pages/about-us.html',
  '/pages/support.html',
  '/shared/styles.css',
  '/shared/product-detail.css',
  '/shared/checkout.css',
  '/shared/news.css',
  '/shared/about-us.css',
  '/shared/support.css',
  '/shared/utils.js',
  '/shared/visuals.js',
  '/shared/site-shell.js',
  '/shared/page-router.js',
  '/features/cart/cart.js',
  '/features/catalog/catalog.js',
  '/features/product-detail/product-detail.js',
  '/features/news/home-news.js',
  '/features/news/news.js',
  '/features/news/news-detail.js',
  '/features/checkout/checkout.js',
  '/features/contact/contact-form.js',
  '/features/catalog/products.json',
  '/features/news/articles-summary.json',
  '/features/news/articles.json',
  '/assets/images/premier-nuts-logo-2.webp',
  '/assets/images/premier-nuts-logo-2.png',
  '/assets/images/app-icon-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isHtml = request.mode === 'navigate'
    || request.headers.get('accept')?.includes('text/html');

  if (isHtml) {
    // Network-first for HTML documents so page markup updates appear immediately
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => caches.match(request, { ignoreSearch: request.mode === 'navigate' }))
    );
    return;
  }

  // Stale-while-revalidate for JSON, CSS, JS, and images (0-latency repeat navigations)
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      }).catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
