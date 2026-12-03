import {
  escapeHtml,
  fetchProducts,
  formatPrice,
  parsePrice,
  getRootPath,
  withDeferredSkeleton
} from '../../shared/utils.js';
import { PRODUCT_VISUALS, getProductBg } from '../../shared/visuals.js';
import { addToCart } from '../cart/cart.js';

const LEGACY_ID_ALIAS = {
  'hat-chia-uc-nguyen-chat': 'hat-chia-premier-nuts'
};

function renderSkeleton(detailRoot) {
  if (!detailRoot) return;
  detailRoot.innerHTML = `<div class="detail-shell">
    <div class="skeleton-box" style="width:180px;height:18px;margin-bottom:22px;"></div>
    <section class="detail-hero">
      <div class="detail-visual skeleton-box" style="min-height:340px;"></div>
      <div class="detail-copy">
        <div class="skeleton-box" style="width:36%;height:14px;margin-bottom:14px;"></div>
        <div class="skeleton-box" style="width:85%;height:42px;margin-bottom:16px;"></div>
        <div class="skeleton-box" style="width:95%;height:68px;margin-bottom:22px;"></div>
        <div class="skeleton-box" style="width:32%;height:34px;margin-bottom:20px;"></div>
        <div class="skeleton-box" style="width:240px;height:46px;border-radius:999px;"></div>
      </div>
    </section>
  </div>`;
}

function renderNotFound(detailRoot, rootPath) {
  if (!detailRoot) return;
  document.title = 'Không tìm thấy sản phẩm | Premier Nuts';
  detailRoot.innerHTML = `<div class="detail-shell detail-not-found">
    <span class="detail-kicker">PREMIER NUTS</span>
    <h1>Không tìm thấy sản phẩm này</h1>
    <p>Liên kết sản phẩm có thể đã thay đổi hoặc tạm ngừng kinh doanh. Bạn có thể xem toàn bộ sản phẩm hiện có bên dưới.</p>
    <a class="cta-btn" href="${rootPath}pages/products.html">Xem tất cả sản phẩm →</a>
  </div>`;
}

function injectProductSchema(product, activePrice) {
  const existing = document.getElementById('ld-product');
  if (existing) existing.remove();
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.id = 'ld-product';
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    brand: { '@type': 'Brand', name: 'Premier Nuts' },
    offers: {
      '@type': 'Offer',
      priceCurrency: 'VND',
      price: activePrice,
      availability: 'https://schema.org/InStock',
      url: window.location.href
    }
  });
  document.head.appendChild(script);
}

function renderDetail(detailRoot, product, rootPath) {
  const tag = product.tag ? `<span class="detail-tag">${escapeHtml(product.tag)}</span>` : '';
  const oldPrice = product.oldPrice ? `<del>${escapeHtml(product.oldPrice)}</del>` : '';
  const background = getProductBg(product.mediaClass);
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const defaultVariant = variants[0] || null;
  const initialPrice = defaultVariant
    ? formatPrice(defaultVariant.price)
    : product.price;
  const initialPriceNum = defaultVariant ? defaultVariant.price : parsePrice(product.price);

  const variantPickerHtml = variants.length > 1
    ? `<div class="variant-picker" role="group" aria-label="Chọn khối lượng">
        <span class="variant-label">Phân loại:</span>
        <div class="variant-chips">
          ${variants.map((v, i) => `
            <button type="button" class="variant-chip${i === 0 ? ' active' : ''}" data-variant-id="${escapeHtml(v.id)}" data-variant-price="${escapeHtml(v.price)}" data-variant-label="${escapeHtml(v.label)}">
              ${escapeHtml(v.label)}
            </button>
          `).join('')}
        </div>
      </div>`
    : (product.weight ? `<div class="detail-weight-pill">Quy cách: <strong>${escapeHtml(product.weight)}</strong></div>` : '');

  const specList = [];
  if (product.ingredients) specList.push(`<div><dt>Thành phần</dt><dd>${escapeHtml(product.ingredients)}</dd></div>`);
  if (product.weight) specList.push(`<div><dt>Khối lượng tịnh</dt><dd>${escapeHtml(product.weight)}</dd></div>`);
  if (product.origin) specList.push(`<div><dt>Xuất xứ</dt><dd>${escapeHtml(product.origin)}</dd></div>`);
  if (product.expiry) specList.push(`<div><dt>Hạn sử dụng</dt><dd>${escapeHtml(product.expiry)}</dd></div>`);
  if (product.serving) specList.push(`<div><dt>Cách dùng</dt><dd>${escapeHtml(product.serving)}</dd></div>`);
  if (product.storage) specList.push(`<div><dt>Bảo quản</dt><dd>${escapeHtml(product.storage)}</dd></div>`);
  const specsHtml = specList.join('');

  const specsAccordion = specList.length ? `
    <details class="detail-accordion" open>
      <summary>
        <div class="accordion-text">
          <span class="accordion-kicker">THÔNG SỐ</span>
          <h3 class="accordion-title">Thông tin chi tiết</h3>
          <span class="accordion-sub">Thành phần, quy cách &amp; xuất xứ</span>
        </div>
        <div class="accordion-chevron-box" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
      </summary>
      <div class="accordion-content">
        <dl class="detail-specs">${specsHtml}</dl>
      </div>
    </details>
  ` : '';

  let nutritionAccordion = '';
  if (product.nutrition && product.nutrition.length) {
    const glutenBadge = product.glutenFree
      ? `<span class="nutrition-badge"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><polyline points="20 6 9 17 4 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg> KHÔNG GLUTEN</span>`
      : '';
    const nutritionRows = product.nutrition.map(item => `
      <div class="nutrition-item">
        <span class="nutrition-name">${escapeHtml(item.label)}</span>
        <strong class="nutrition-val">${escapeHtml(item.value)}</strong>
      </div>
    `).join('');

    nutritionAccordion = `
      <details class="detail-accordion" open>
        <summary>
          <div class="accordion-text">
            <span class="accordion-kicker">DINH DƯỠNG</span>
            <h3 class="accordion-title">Giá trị dinh dưỡng</h3>
            <span class="accordion-sub">${escapeHtml(product.nutritionServing || 'Khẩu phần 15g')}${product.glutenFree ? ' · Không Gluten' : ''}</span>
          </div>
          <div class="accordion-chevron-box" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </summary>
        <div class="accordion-content">
          <div class="nutrition-inner-head">
            <span class="nutrition-serving-pill">Khẩu phần tham khảo: <strong>${escapeHtml(product.nutritionServing || '15g')}</strong></span>
            ${glutenBadge}
          </div>
          <div class="nutrition-grid">
            ${nutritionRows}
          </div>
        </div>
      </details>
    `;
  }

  let usageAccordion = '';
  if (product.usageTips && product.usageTips.length) {
    const usageItems = product.usageTips.map(tip => `
      <div class="usage-item">
        <span class="usage-badge">${escapeHtml(tip.title)}</span>
        <p class="usage-desc">${escapeHtml(tip.desc)}</p>
      </div>
    `).join('');

    usageAccordion = `
      <details class="detail-accordion">
        <summary>
          <div class="accordion-text">
            <span class="accordion-kicker">THƯỞNG THỨC</span>
            <h3 class="accordion-title">Gợi ý cách sử dụng</h3>
            <span class="accordion-sub">Dễ dàng kết hợp vào thực đơn mỗi ngày</span>
          </div>
          <div class="accordion-chevron-box" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </summary>
        <div class="accordion-content">
          <div class="usage-list">
            ${usageItems}
          </div>
        </div>
      </details>
    `;
  }

  let noticeAccordion = '';
  if (product.note || product.commitment) {
    const noteHtml = product.note ? `
      <div class="notice-box notice-warning">
        <div class="notice-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/><line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/></svg>
        </div>
        <div>
          <strong>LƯU Ý SỨC KHỎE:</strong>
          <span>${escapeHtml(product.note)}</span>
        </div>
      </div>
    ` : '';

    const commitmentHtml = product.commitment ? `
      <div class="notice-box notice-commitment">
        <div class="notice-icon" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </div>
        <div>
          <strong>CAM KẾT PREMIER NUTS:</strong>
          <span>${escapeHtml(product.commitment)}</span>
        </div>
      </div>
    ` : '';

    noticeAccordion = `
      <details class="detail-accordion">
        <summary>
          <div class="accordion-text">
            <span class="accordion-kicker">CHÍNH SÁCH</span>
            <h3 class="accordion-title">Lưu ý &amp; Cam kết chất lượng</h3>
            <span class="accordion-sub">Khuyến cáo sử dụng &amp; cam kết nguồn gốc</span>
          </div>
          <div class="accordion-chevron-box" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </div>
        </summary>
        <div class="accordion-content">
          <div class="detail-notices">
            ${noteHtml}
            ${commitmentHtml}
          </div>
        </div>
      </details>
    `;
  }

  document.title = `${product.name} | Premier Nuts`;
  injectProductSchema(product, initialPriceNum);

  detailRoot.innerHTML = `<div class="detail-shell">
    <a class="detail-back" href="${rootPath}pages/products.html">← Quay lại danh sách sản phẩm</a>
    <section class="detail-hero">
      <div class="detail-visual" style="background:${background}">
        ${tag}
        <svg width="240" height="240" viewBox="0 0 64 64" role="img" aria-label="Hình minh họa ${escapeHtml(product.name)}">${PRODUCT_VISUALS[product.mediaClass] || ''}</svg>
      </div>
      <div class="detail-copy">
        <span class="detail-kicker">${escapeHtml(product.category)} / PREMIER NUTS</span>
        <h1>${escapeHtml(product.name)}</h1>
        <p class="detail-lead">${escapeHtml(product.description)}</p>
        <div class="detail-price"><strong id="detail-price-display">${escapeHtml(initialPrice)}</strong>${oldPrice}<span> / túi</span></div>
        ${variantPickerHtml}
        <div class="detail-atc" id="detail-atc-main">
          <div class="detail-qty-wrap">
            <button type="button" class="qty-btn detail-dec" aria-label="Giảm số lượng">−</button>
            <span class="qty-val" id="detail-qty" aria-live="polite">1</span>
            <button type="button" class="qty-btn detail-inc" aria-label="Tăng số lượng">+</button>
          </div>
          <button type="button" class="cta-btn detail-add-cart-btn" id="detail-add-cart" data-id="${escapeHtml(product.id)}" data-variant="${escapeHtml(defaultVariant?.id || '')}" data-name="${escapeHtml(product.name)}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" stroke="currentColor" stroke-width="1.8"/><line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="1.8"/><path d="M16 10a4 4 0 0 1-8 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            Thêm vào giỏ
          </button>
        </div>
      </div>
      <div class="detail-order-note">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/><line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/></svg>
        <span>Thêm vào giỏ rồi gửi thông tin đặt hàng — không cần tạo tài khoản. Đội ngũ Premier Nuts sẽ liên hệ xác nhận nhanh chóng.</span>
      </div>
      <div class="detail-accordion-group">
        ${specsAccordion}
        ${nutritionAccordion}
        ${usageAccordion}
        ${noticeAccordion}
      </div>
    </section>
    <section class="detail-benefits"><div><b>01</b><h2>Thông tin dễ hiểu</h2><p>Biết rõ xuất xứ, cách dùng và cách bảo quản trước khi chọn sản phẩm.</p></div><div><b>02</b><h2>Ăn ngon, dễ kết hợp</h2><p>Từ bữa sáng nhanh đến món ăn nhẹ tại văn phòng, sản phẩm không cần chuẩn bị cầu kỳ.</p></div><div><b>03</b><h2>Đặt hàng đơn giản</h2><p>Thêm vào giỏ và để lại thông tin, đội ngũ Premier Nuts sẽ liên hệ xác nhận và hướng dẫn thanh toán.</p></div></section>
    <section class="detail-story"><div><span class="detail-kicker">Gợi ý thưởng thức</span><h2>Một lựa chọn nhỏ cho nhịp sống lành mạnh hơn.</h2></div><p>Dùng trực tiếp, thêm vào sữa chua, granola hoặc salad. Liên hệ với Premier Nuts để được tư vấn khẩu phần và đặt hàng theo nhu cầu.</p></section>
  </div>`;
}

function bindDetailInteractions(detailRoot) {
  const addBtn = detailRoot.querySelector('#detail-add-cart');
  const qtyEl = detailRoot.querySelector('#detail-qty');
  const decBtn = detailRoot.querySelector('.detail-dec');
  const incBtn = detailRoot.querySelector('.detail-inc');
  const priceDisplay = detailRoot.querySelector('#detail-price-display');
  if (!addBtn || !qtyEl) return;

  let qty = 1;
  let activeVariantId = addBtn.dataset.variant || '';

  // Variant selector (for multi-weight products)
  detailRoot.querySelectorAll('.variant-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      detailRoot.querySelectorAll('.variant-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeVariantId = chip.dataset.variantId || '';
      const vPrice = formatPrice(Number(chip.dataset.variantPrice));
      if (priceDisplay) priceDisplay.textContent = vPrice;
    });
  });

  decBtn?.addEventListener('click', () => {
    if (qty > 1) {
      qty--;
      qtyEl.textContent = qty;
    }
  });
  incBtn?.addEventListener('click', () => {
    qty++;
    qtyEl.textContent = qty;
  });

  addBtn.addEventListener('click', () => {
    const id = addBtn.dataset.id;
    addToCart(id, qty, activeVariantId);
    qty = 1;
    qtyEl.textContent = qty;

    addBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><polyline points="20 6 9 17 4 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg> Đã thêm vào giỏ`;
    addBtn.classList.add('is-added');

    setTimeout(() => {
      addBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" stroke="currentColor" stroke-width="1.8"/><line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="1.8"/><path d="M16 10a4 4 0 0 1-8 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg> Thêm vào giỏ`;
      addBtn.classList.remove('is-added');
    }, 1500);
  });
}

export async function mountProductDetail(scope = document, urlSearch = window.location.search) {
  const detailRoot = scope.matches?.('#product-detail') ? scope : scope.querySelector('#product-detail');
  if (!detailRoot || detailRoot.dataset.mounted === '1') return;
  detailRoot.dataset.mounted = '1';

  const rootPath = getRootPath();
  try {
    const rawId = new URLSearchParams(urlSearch).get('id');
    const { result: products } = await withDeferredSkeleton(
      [detailRoot],
      () => renderSkeleton(detailRoot),
      () => fetchProducts()
    );
    let product = null;

    if (!rawId) {
      product = products[0];
    } else {
      const normalizedId = LEGACY_ID_ALIAS[rawId] || rawId;
      product = products.find(item => item.id === normalizedId) || null;
    }

    if (!product) {
      renderNotFound(detailRoot, rootPath);
      return;
    }

    renderDetail(detailRoot, product, rootPath);
    bindDetailInteractions(detailRoot);
  } catch (error) {
    detailRoot.innerHTML = '<p role="alert">Không thể tải thông tin sản phẩm. Vui lòng thử lại.</p>';
    console.error('Product detail loading failed:', error);
  }
}

if (document.querySelector('#product-detail')) {
  mountProductDetail(document);
}
