import {
  escapeHtml,
  removeAccents,
  formatPrice,
  getRootPath,
  withDeferredSkeleton
} from '../../shared/utils.js';
import {
  getCartItems,
  getCartTotal,
  getCartDistinctCount,
  clearCart,
  removeFromCart,
  updateQty
} from '../cart/cart.js';

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PROVINCES_CACHE_KEY = 'pn_vn_admin_units_v1';

function renderCartSkeletons(list, count = 1) {
  if (!list) return;
  list.innerHTML = Array.from({ length: Math.max(1, count) }, () => `
    <div class="cart-item--skeleton" aria-hidden="true">
      <div>
        <div class="skeleton-box" style="width:65%;height:15px;margin-bottom:7px;"></div>
        <div class="skeleton-box" style="width:35%;height:12px;"></div>
      </div>
      <div class="skeleton-box" style="width:84px;height:28px;border-radius:999px;"></div>
    </div>
  `).join('');
}

function clearFieldErrors(form) {
  form.querySelectorAll('.is-invalid').forEach(el => {
    el.classList.remove('is-invalid');
    el.removeAttribute('aria-invalid');
  });
}

function markInvalid(el) {
  if (!el) return;
  el.classList.add('is-invalid');
  el.setAttribute('aria-invalid', 'true');
  el.focus();
}

// ================= LAZY + PRE-NORMALIZED VN ADDRESS AUTOCOMPLETE =================
let adminUnitsIndex = [];
let unitsPromise = null;

function buildIndex(rawList) {
  return rawList.map(full => {
    const parts = full.split(', ');
    return {
      full,
      main: parts[0],
      sub: parts.slice(1).join(', '),
      norm: removeAccents(full.toLowerCase())
    };
  });
}

function loadAdminUnits() {
  if (adminUnitsIndex.length) return Promise.resolve(adminUnitsIndex);
  if (unitsPromise) return unitsPromise;

  unitsPromise = (async () => {
    try {
      const cached = sessionStorage.getItem(PROVINCES_CACHE_KEY);
      if (cached) {
        adminUnitsIndex = buildIndex(JSON.parse(cached));
        return adminUnitsIndex;
      }
    } catch {}

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch('https://provinces.open-api.vn/api/?depth=3', { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const rawList = [];
      for (const p of data) {
        for (const d of p.districts || []) {
          for (const w of d.wards || []) {
            rawList.push(`${w.name}, ${d.name}, ${p.name}`);
          }
        }
      }
      adminUnitsIndex = buildIndex(rawList);
      try {
        sessionStorage.setItem(PROVINCES_CACHE_KEY, JSON.stringify(rawList));
      } catch {}
    } catch (err) {
      unitsPromise = null;
      console.warn('Could not load VN provinces:', err.message);
    } finally {
      clearTimeout(timer);
    }
    return adminUnitsIndex;
  })();

  return unitsPromise;
}

let docAutocompleteBound = false;

function ensureCheckoutFrame() {
  let frame = document.querySelector('[name="checkout-submit-frame"]');
  if (!frame) {
    frame = document.createElement('iframe');
    frame.name = 'checkout-submit-frame';
    frame.className = 'form-test-frame';
    frame.title = 'Order submission';
    frame.setAttribute('aria-hidden', 'true');
    document.body.appendChild(frame);
  }
  return frame;
}

export async function mountCheckout(scope = document) {
  const list = scope.querySelector('#cart-items-list');
  if (!list || list.dataset.mounted === '1') return;
  list.dataset.mounted = '1';

  const rootPath = getRootPath();
  const productsHref = `${rootPath}pages/products.html`;
  const totalRow = scope.querySelector('#cart-total-row');
  const totalEl = scope.querySelector('#cart-total-display');
  const subEl = scope.querySelector('#cart-subtotal');
  const submitBtn = scope.querySelector('#checkout-submit-btn');
  const hiddenInput = scope.querySelector('#hidden-cart-summary');
  const form = scope.querySelector('#checkout-form');
  const status = scope.querySelector('#checkout-status');

  let cachedCartItems = [];

  async function renderCart(allowSkeleton = false) {
    const distinctCount = getCartDistinctCount();
    const emptyMarkup = `
      <div class="cart-empty">
        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" stroke="currentColor" stroke-width="1.5"/><line x1="3" y1="6" x2="21" y2="6" stroke="currentColor" stroke-width="1.5"/><path d="M16 10a4 4 0 0 1-8 0" stroke="currentColor" stroke-width="1.5"/></svg>
        <p>Giỏ hàng của bạn đang trống</p>
        <a href="${productsHref}" class="cta-btn">Xem sản phẩm</a>
      </div>`;

    if (distinctCount === 0) {
      cachedCartItems = [];
      list.innerHTML = emptyMarkup;
      if (totalRow) totalRow.hidden = true;
      if (submitBtn) submitBtn.disabled = true;
      return;
    }

    if (allowSkeleton) {
      const { result } = await withDeferredSkeleton(
        [list, totalRow],
        () => renderCartSkeletons(list, distinctCount),
        () => getCartItems()
      );
      cachedCartItems = result;
    } else {
      cachedCartItems = await getCartItems();
    }

    if (!cachedCartItems.length) {
      list.innerHTML = emptyMarkup;
      if (totalRow) totalRow.hidden = true;
      if (submitBtn) submitBtn.disabled = true;
      return;
    }

    if (submitBtn) submitBtn.disabled = false;

    list.innerHTML = cachedCartItems.map(({ cartKey, product, variant, qty, unitPrice, lineTotal }) => {
      const variantSuffix = variant ? ` <span class="cart-item-variant">(${escapeHtml(variant.label)})</span>` : '';
      return `
        <div class="cart-item" data-key="${escapeHtml(cartKey)}">
          <div class="cart-item-info">
            <div class="cart-item-name">${escapeHtml(product.name)}${variantSuffix}</div>
            <div class="cart-item-price">${formatPrice(unitPrice)} / túi</div>
          </div>
          <div class="cart-item-controls">
            <button type="button" class="qty-btn" data-action="dec" data-key="${escapeHtml(cartKey)}" aria-label="Giảm số lượng">−</button>
            <span class="qty-val">${qty}</span>
            <button type="button" class="qty-btn" data-action="inc" data-key="${escapeHtml(cartKey)}" aria-label="Tăng số lượng">+</button>
          </div>
          <div class="cart-item-total">${formatPrice(lineTotal)}</div>
          <button type="button" class="cart-remove" data-action="remove" data-key="${escapeHtml(cartKey)}" aria-label="Xoá ${escapeHtml(product.name)} khỏi giỏ">✕</button>
        </div>`;
    }).join('');

    const total = await getCartTotal();
    if (totalEl) totalEl.textContent = formatPrice(total);
    if (subEl) subEl.textContent = formatPrice(total);
    if (totalRow) totalRow.hidden = false;

    const summaryLines = cachedCartItems.map(i => {
      const vLabel = i.variant ? ` (${i.variant.label})` : '';
      return `- ${i.product.name}${vLabel}: ${i.qty} x ${formatPrice(i.unitPrice)} = ${formatPrice(i.lineTotal)}`;
    });
    summaryLines.push(`=> TỔNG CỘNG: ${formatPrice(total)}`);
    if (hiddenInput) hiddenInput.value = summaryLines.join('\n');
  }

  list.addEventListener('click', async e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const key = btn.dataset.key;
    const action = btn.dataset.action;

    if (action === 'remove') {
      removeFromCart(key);
    } else if (action === 'inc') {
      const cur = parseInt(btn.closest('.cart-item').querySelector('.qty-val').textContent, 10) || 1;
      updateQty(key, cur + 1);
    } else if (action === 'dec') {
      const cur = parseInt(btn.closest('.cart-item').querySelector('.qty-val').textContent, 10) || 1;
      updateQty(key, cur - 1);
    }
    await renderCart(false);
  });

  if (form && submitBtn && status) {
    const frame = ensureCheckoutFrame();
    let isSubmitting = false;
    let submitTimeout = null;

    form.addEventListener('input', e => {
      const target = e.target;
      if (target.classList?.contains('is-invalid')) {
        target.classList.remove('is-invalid');
        target.removeAttribute('aria-invalid');
      }
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (isSubmitting) return;

      clearFieldErrors(form);
      status.textContent = '';
      status.className = 'checkout-status';

      const nameInput = form.querySelector('#co-name');
      const phoneInput = form.querySelector('#co-phone');
      const emailInput = form.querySelector('#co-email');
      const addressInput = form.querySelector('#co-address');

      const name = nameInput.value.trim();
      const phone = phoneInput.value.trim().replace(/\s+/g, '');
      const email = emailInput.value.trim();
      const address = addressInput.value.trim();

      if (!name) {
        status.textContent = '⚠️ Vui lòng nhập họ và tên của bạn.';
        status.className = 'checkout-status is-error';
        markInvalid(nameInput);
        return;
      }

      if (!phone || !VN_PHONE_REGEX.test(phone)) {
        status.textContent = '⚠️ Số điện thoại không hợp lệ (VD: 0949 382 374).';
        status.className = 'checkout-status is-error';
        markInvalid(phoneInput);
        return;
      }

      if (email && !EMAIL_REGEX.test(email)) {
        status.textContent = '⚠️ Địa chỉ email không đúng định dạng.';
        status.className = 'checkout-status is-error';
        markInvalid(emailInput);
        return;
      }

      if (!address) {
        status.textContent = '⚠️ Vui lòng nhập địa chỉ liên hệ / nhận hàng.';
        status.className = 'checkout-status is-error';
        markInvalid(addressInput);
        return;
      }

      const items = cachedCartItems.length ? cachedCartItems : await getCartItems();
      if (!items.length) {
        status.textContent = '⚠️ Giỏ hàng đang trống, vui lòng chọn sản phẩm trước.';
        status.className = 'checkout-status is-error';
        return;
      }

      await renderCart(false);

      isSubmitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang gửi đơn...';

      submitTimeout = setTimeout(() => {
        if (!isSubmitting) return;
        isSubmitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Đặt hàng ngay';
        status.innerHTML = '⚠️ Kết nối bị chậm hoặc bị gián đoạn. Bạn có thể bấm gửi lại hoặc nhắn trực tiếp qua <a href="tel:0949382374" style="text-decoration:underline;font-weight:700;">0949 382 374</a> / <a href="https://zalo.me/0949382374" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;font-weight:700;">Zalo</a>.';
        status.className = 'checkout-status is-error';
      }, 10000);

      HTMLFormElement.prototype.submit.call(form);
    });

    frame.addEventListener('load', () => {
      if (!isSubmitting) return;
      clearTimeout(submitTimeout);
      isSubmitting = false;

      clearCart();
      status.innerHTML = `✅ Đặt hàng thành công! Đội ngũ Premier Nuts sẽ liên hệ xác nhận sớm nhất. <a href="${productsHref}" style="text-decoration:underline;font-weight:700;margin-left:4px;">Tiếp tục xem sản phẩm →</a>`;
      status.className = 'checkout-status is-success';
      submitBtn.textContent = 'Đặt hàng ngay';
      form.reset();
      setTimeout(() => renderCart(false), 250);
    });
  }

  const inputs = scope.querySelectorAll('.address-autocomplete-input');
  inputs.forEach(input => {
    const ulList = input.parentElement.querySelector('.autocomplete-list');
    if (!ulList) return;

    let debounceTimer;
    let activeIdx = -1;

    input.addEventListener('focus', () => {
      loadAdminUnits();
    }, { once: true });

    const closeList = () => {
      ulList.hidden = true;
      activeIdx = -1;
    };

    const selectItem = (li) => {
      if (!li) return;
      const fullAddr = li.dataset.full || '';
      const val = input.value;
      if (val.includes(',')) {
        const parts = val.split(',');
        parts.pop();
        const prefix = parts.join(',').trim();
        input.value = prefix ? `${prefix}, ${fullAddr}` : fullAddr;
      } else {
        input.value = fullAddr;
      }
      closeList();
      input.focus();
    };

    input.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      activeIdx = -1;
      const query = input.value.trim();
      const parts = query.split(',');
      const searchStr = parts.length >= 2 ? parts[parts.length - 1].trim() : query;

      if (searchStr.length < 2) {
        closeList();
        return;
      }

      debounceTimer = setTimeout(async () => {
        const index = await loadAdminUnits();
        if (!index.length) return;

        const normSearch = removeAccents(searchStr.toLowerCase());
        const matches = [];
        for (let i = 0; i < index.length && matches.length < 10; i++) {
          if (index[i].norm.includes(normSearch)) {
            matches.push(index[i]);
          }
        }

        if (!matches.length) {
          closeList();
          return;
        }

        ulList.innerHTML = matches.map(m => `
          <li class="autocomplete-item" role="option" data-full="${escapeHtml(m.full)}">
            <strong>${escapeHtml(m.main)}</strong><br><span class="dim">${escapeHtml(m.sub)}</span>
          </li>
        `).join('');
        ulList.hidden = false;
      }, 140);
    });

    input.addEventListener('keydown', e => {
      const items = ulList.querySelectorAll('.autocomplete-item');
      if (ulList.hidden || !items.length) return;

      if (e.key === 'Escape') {
        closeList();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items.forEach(it => it.classList.remove('active'));
        activeIdx = e.key === 'ArrowDown'
          ? (activeIdx + 1) % items.length
          : (activeIdx - 1 + items.length) % items.length;
        items[activeIdx].classList.add('active');
        items[activeIdx].scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && activeIdx >= 0 && activeIdx < items.length) {
        e.preventDefault();
        selectItem(items[activeIdx]);
      }
    });

    ulList.addEventListener('click', e => {
      const li = e.target.closest('.autocomplete-item');
      if (li) selectItem(li);
    });
  });

  if (!docAutocompleteBound) {
    docAutocompleteBound = true;
    document.addEventListener('click', e => {
      if (e.target.closest('.address-field-wrap')) return;
      document.querySelectorAll('.autocomplete-list').forEach(ul => {
        ul.hidden = true;
      });
    });
  }

  await renderCart(true);
}

if (document.getElementById('cart-items-list')) {
  mountCheckout(document);
}
