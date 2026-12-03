import { escapeHtml, toIsoDate, fetchArticlesSummary, getRootPath, withDeferredSkeleton } from '../../shared/utils.js';

function renderSkeletons(newsFeatured, newsList) {
  if (newsFeatured) {
    newsFeatured.innerHTML = '<div class="news-featured-card skeleton-box" style="min-height:320px;" aria-hidden="true"></div>';
  }
  if (newsList) {
    newsList.innerHTML = Array.from({ length: 3 }, () => `
      <div class="news-article news-card--skeleton" aria-hidden="true">
        <div class="news-article-art skeleton-box"></div>
        <div class="news-article-body">
          <div class="skeleton-box" style="width:55%;height:12px;margin-bottom:14px;"></div>
          <div class="skeleton-box" style="width:90%;height:20px;margin-bottom:10px;"></div>
          <div class="skeleton-box" style="width:100%;height:48px;"></div>
        </div>
      </div>
    `).join('');
  }
}

function articleCard(article, rootPath) {
  const iso = toIsoDate(article.date);
  return `<article class="news-article news-article-${escapeHtml(article.tone)}">
    <div class="news-article-art" aria-hidden="true"><span>${escapeHtml(article.categoryKey.slice(0, 2).toUpperCase())}</span></div>
    <div class="news-article-body">
      <div class="news-meta"><span>${escapeHtml(article.category)}</span><time datetime="${escapeHtml(iso)}">${escapeHtml(article.date)}</time></div>
      <h3>${escapeHtml(article.title)}</h3>
      <p>${escapeHtml(article.excerpt)}</p>
      <a class="news-read-button" href="${rootPath}pages/news-detail.html?id=${encodeURIComponent(article.id)}">Đọc bài <span aria-hidden="true">→</span></a>
    </div>
  </article>`;
}

export async function mountNews(scope = document, urlSearch = window.location.search) {
  const newsList = scope.querySelector('#news-list');
  const newsFeatured = scope.querySelector('#news-featured');
  if ((!newsList && !newsFeatured) || (newsList || newsFeatured).dataset.mounted === '1') return;
  (newsList || newsFeatured).dataset.mounted = '1';

  const rootPath = getRootPath();
  const newsFilters = scope.querySelectorAll('[data-news-category]');

  const renderFeatured = (article) => {
    if (!newsFeatured || !article) return;
    const iso = toIsoDate(article.date);
    newsFeatured.innerHTML = `<article class="news-featured-card news-featured-${escapeHtml(article.tone)}">
      <div class="news-featured-art" aria-hidden="true"><span>GÓC<br>KIẾN THỨC</span></div>
      <div class="news-featured-body">
        <div class="news-meta"><span>${escapeHtml(article.category)}</span><time datetime="${escapeHtml(iso)}">${escapeHtml(article.date)}</time></div>
        <h2>${escapeHtml(article.title)}</h2>
        <p>${escapeHtml(article.excerpt)}</p>
        <a class="cta-btn" href="${rootPath}pages/news-detail.html?id=${encodeURIComponent(article.id)}">Đọc bài nổi bật</a>
      </div>
    </article>`;
  };

  const renderArticles = (articles) => {
    if (!newsList) return;
    newsList.innerHTML = articles.length
      ? articles.map(a => articleCard(a, rootPath)).join('')
      : '<p class="news-empty" role="status">Chưa có bài viết trong chủ đề này.</p>';
  };

  try {
    const { result: articles } = await withDeferredSkeleton(
      [newsFeatured, newsList],
      () => renderSkeletons(newsFeatured, newsList),
      () => fetchArticlesSummary()
    );
    const featured = articles.find(article => article.featured) || articles[0];
    renderFeatured(featured);

    const urlCat = new URLSearchParams(urlSearch).get('category') || 'all';
    const applyCategory = (category) => {
      const filtered = category === 'all'
        ? articles.filter(article => article.id !== featured.id)
        : articles.filter(article => article.categoryKey === category);

      newsFilters.forEach(item => item.classList.toggle('active', item.dataset.newsCategory === category));
      renderArticles(filtered);
    };

    const validCat = Array.from(newsFilters).some(f => f.dataset.newsCategory === urlCat) ? urlCat : 'all';
    applyCategory(validCat);

    newsFilters.forEach(filter => {
      filter.addEventListener('click', () => {
        const category = filter.dataset.newsCategory;
        const url = new URL(window.location.href);
        if (category === 'all') url.searchParams.delete('category');
        else url.searchParams.set('category', category);
        window.history.replaceState({}, '', url);
        applyCategory(category);
      });
    });
  } catch (error) {
    if (newsFeatured) newsFeatured.innerHTML = '<p class="news-error" role="alert">Không thể tải bài viết nổi bật.</p>';
    if (newsList) newsList.innerHTML = '<p class="news-error" role="alert">Không thể tải danh sách bản tin.</p>';
    console.error('News loading failed:', error);
  }
}

if (document.querySelector('#news-list') || document.querySelector('#news-featured')) {
  mountNews(document);
}
