import { escapeHtml, fetchArticlesSummary, getRootPath, withDeferredSkeleton } from '../../shared/utils.js';

export async function mountHomeNews(scope = document) {
  const grid = scope.querySelector('#home-news-grid');
  if (!grid || grid.dataset.mounted === '1') return;
  grid.dataset.mounted = '1';

  const rootPath = getRootPath();
  const showSkeletons = () => {
    grid.innerHTML = Array.from({ length: 3 }, () => `
      <div class="news-card news-card--skeleton" aria-hidden="true">
        <div class="skeleton-box" style="width:45%;height:12px;margin-bottom:14px;"></div>
        <div class="skeleton-box" style="width:90%;height:20px;margin-bottom:10px;"></div>
        <div class="skeleton-box" style="width:100%;height:48px;"></div>
      </div>
    `).join('');
  };

  try {
    const { result: articles } = await withDeferredSkeleton([grid], showSkeletons, () => fetchArticlesSummary());
    const top3 = articles.slice(0, 3);
    grid.innerHTML = top3.map(a => `
      <article class="news-card">
        <span>${escapeHtml(a.category.toUpperCase())}</span>
        <h3>${escapeHtml(a.title)}</h3>
        <p>${escapeHtml(a.excerpt)}</p>
        <a href="${rootPath}pages/news-detail.html?id=${encodeURIComponent(a.id)}">Đọc tiếp →</a>
      </article>
    `).join('');
  } catch (e) {
    grid.innerHTML = '<p style="color:var(--ink-soft);">Không thể tải bản tin lúc này.</p>';
    console.error('Failed to load home news', e);
  }
}

if (document.getElementById('home-news-grid')) {
  mountHomeNews(document);
}
