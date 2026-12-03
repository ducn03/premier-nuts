import { escapeHtml, toIsoDate, fetchArticles, getRootPath, withDeferredSkeleton } from '../../shared/utils.js';

const topicNotes = {
  nutrition: {
    heading: 'Một lựa chọn tốt nên bắt đầu bằng sự hiểu rõ.',
    body: 'Khi tìm hiểu về một loại hạt, hãy bắt đầu từ cách dùng, khẩu phần phù hợp và nguồn thông tin rõ ràng. Không cần gắn cho một món ăn quá nhiều lời hứa; điều quan trọng là nó có thể đi cùng thói quen thật của bạn.'
  },
  recipe: {
    heading: 'Càng đơn giản, càng dễ duy trì.',
    body: 'Một công thức tốt không cần nhiều bước. Hãy thử kết hợp hạt với những món bạn vốn đã dùng như sữa chua, smoothie hoặc cốc nước buổi sáng để việc chuẩn bị trở nên tự nhiên hơn.'
  },
  lifestyle: {
    heading: 'Chăm mình theo cách vừa vặn với ngày hôm nay.',
    body: 'Sống khỏe không phải một cuộc thi. Một thay đổi nhỏ nhưng có thể lặp lại thường đáng giá hơn một kế hoạch hoàn hảo chỉ kéo dài vài ngày.'
  },
  brand: {
    heading: 'Premier Nuts chọn bắt đầu từ điều gần gũi.',
    body: 'Tụi mình muốn đưa những lựa chọn lành mạnh đến gần hơn với nhịp sống của người trẻ: dễ hiểu, dễ dùng và đủ thoải mái để trở thành một phần của ngày thường.'
  },
  promotion: {
    heading: 'Chọn ưu đãi phù hợp với nhu cầu của bạn.',
    body: 'Thông tin chương trình có thể thay đổi theo từng thời điểm. Bạn có thể để lại thông tin để Premier Nuts xác nhận sản phẩm, thời gian áp dụng và cách đặt hàng cụ thể.'
  }
};

function renderSkeleton(detailRoot) {
  if (!detailRoot) return;
  detailRoot.innerHTML = `<div class="news-detail-article">
    <div class="skeleton-box" style="width:150px;height:18px;margin-bottom:34px;"></div>
    <div class="skeleton-box" style="width:30%;height:14px;margin-bottom:16px;"></div>
    <div class="skeleton-box" style="width:90%;height:48px;margin-bottom:18px;"></div>
    <div class="skeleton-box" style="width:75%;height:26px;margin-bottom:36px;"></div>
    <div class="skeleton-box" style="width:100%;height:220px;border-radius:24px;margin-bottom:32px;"></div>
    <div class="skeleton-box" style="width:100%;height:120px;"></div>
  </div>`;
}

function renderNotFound(detailRoot, rootPath) {
  if (!detailRoot) return;
  document.title = 'Không tìm thấy bài viết | Premier Nuts';
  detailRoot.innerHTML = `<div class="news-detail-article detail-not-found">
    <a class="news-detail-back" href="${rootPath}pages/news.html">← Quay lại Bản tin</a>
    <h1>Không tìm thấy bài viết này</h1>
    <p>Bài viết bạn tìm không tồn tại hoặc đường dẫn đã thay đổi. Mời bạn xem các bài viết khác trong Góc kiến thức Premier Nuts.</p>
    <a class="cta-btn" href="${rootPath}pages/news.html">Xem tất cả bài viết →</a>
  </div>`;
}

function injectArticleSchema(article) {
  const existing = document.getElementById('ld-article');
  if (existing) existing.remove();
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.id = 'ld-article';
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.excerpt,
    datePublished: toIsoDate(article.date) || undefined,
    publisher: { '@type': 'Organization', name: 'Premier Nuts' }
  });
  document.head.appendChild(script);
}

function renderArticle(detailRoot, article, related, rootPath) {
  const note = topicNotes[article.categoryKey] || topicNotes.lifestyle;
  const paragraphs = article.body || [article.excerpt];
  const iso = toIsoDate(article.date);

  const relatedHtml = related.length ? `
    <section class="news-related">
      <h3>Bài viết cùng chuyên mục</h3>
      <div class="news-related-grid">
        ${related.map(r => `
          <a class="news-related-card" href="${rootPath}pages/news-detail.html?id=${encodeURIComponent(r.id)}">
            <span>${escapeHtml(r.category)}</span>
            <strong>${escapeHtml(r.title)}</strong>
            <small>${escapeHtml(r.readTime)} →</small>
          </a>
        `).join('')}
      </div>
    </section>
  ` : '';

  detailRoot.innerHTML = `<article class="news-detail-article">
    <a class="news-detail-back" href="${rootPath}pages/news.html">← Quay lại Bản tin</a>
    <header class="news-detail-header">
      <div class="news-meta"><span>${escapeHtml(article.category)}</span><time datetime="${escapeHtml(iso)}">${escapeHtml(article.date)}</time><span>${escapeHtml(article.readTime)}</span></div>
      <h1>${escapeHtml(article.title)}</h1>
      <p class="news-detail-excerpt">${escapeHtml(article.excerpt)}</p>
    </header>
    <div class="news-detail-layout">
      <div class="news-detail-art news-detail-${escapeHtml(article.tone)}" aria-hidden="true"><span>${escapeHtml(article.categoryKey.slice(0, 2).toUpperCase())}</span></div>
      <div class="news-detail-content">
        ${paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('')}
        <h2>${escapeHtml(note.heading)}</h2>
        <p>${escapeHtml(note.body)}</p>
      </div>
    </div>
    ${relatedHtml}
    <footer class="news-detail-footer">
      <strong>Muốn bắt đầu từ một thìa hạt?</strong>
      <a class="cta-btn" href="${rootPath}pages/products.html">Xem sản phẩm</a>
    </footer>
  </article>`;
}

export async function mountNewsDetail(scope = document, urlSearch = window.location.search) {
  const detailRoot = scope.matches?.('#news-detail') ? scope : scope.querySelector('#news-detail');
  if (!detailRoot || detailRoot.dataset.mounted === '1') return;
  detailRoot.dataset.mounted = '1';

  const rootPath = getRootPath();
  try {
    const id = new URLSearchParams(urlSearch).get('id');
    const { result: articles } = await withDeferredSkeleton(
      [detailRoot],
      () => renderSkeleton(detailRoot),
      () => fetchArticles()
    );
    const article = id
      ? (articles.find(item => item.id === id) || null)
      : articles[0];

    if (!article) {
      renderNotFound(detailRoot, rootPath);
      return;
    }

    const related = articles
      .filter(item => item.id !== article.id && item.categoryKey === article.categoryKey)
      .slice(0, 2);
    const fallbackRelated = related.length
      ? related
      : articles.filter(item => item.id !== article.id).slice(0, 2);

    renderArticle(detailRoot, article, fallbackRelated, rootPath);
    document.title = `${article.title} | Premier Nuts`;
    injectArticleSchema(article);
  } catch (error) {
    detailRoot.innerHTML = '<p class="news-error" role="alert">Không thể tải nội dung bài viết.</p>';
    console.error('News detail loading failed:', error);
  }
}

if (document.querySelector('#news-detail')) {
  mountNewsDetail(document);
}
