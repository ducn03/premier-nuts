const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)\d{8}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ensureContactFrame() {
  let frame = document.querySelector('[name="google-form-submit-frame"]');
  if (!frame) {
    frame = document.createElement('iframe');
    frame.name = 'google-form-submit-frame';
    frame.className = 'support-form-frame';
    frame.title = 'Google Form submission';
    frame.setAttribute('aria-hidden', 'true');
    document.body.appendChild(frame);
  }
  return frame;
}

export function mountContactForm(scope = document, urlSearch = window.location.search) {
  const form = scope.querySelector('#contact-form');
  const status = scope.querySelector('#contact-status');
  if (!form || !status || form.dataset.mounted === '1') return;
  form.dataset.mounted = '1';

  const frame = ensureContactFrame();
  const btn = form.querySelector('button[type="submit"]');
  const topicSelect = form.querySelector('select');

  const topicParam = new URLSearchParams(urlSearch).get('topic');
  if (topicParam && topicSelect) {
    const match = Array.from(topicSelect.options).find(opt => opt.value === topicParam || opt.text === topicParam);
    if (match) topicSelect.value = match.value || match.text;
  }

  let isSubmitting = false;
  let submitTimeout = null;

  const clearErrors = () => {
    form.querySelectorAll('.is-invalid').forEach(el => {
      el.classList.remove('is-invalid');
      el.removeAttribute('aria-invalid');
    });
  };

  const markInvalid = (el) => {
    if (!el) return;
    el.classList.add('is-invalid');
    el.setAttribute('aria-invalid', 'true');
    el.focus();
  };

  form.addEventListener('input', e => {
    if (e.target.classList?.contains('is-invalid')) {
      e.target.classList.remove('is-invalid');
      e.target.removeAttribute('aria-invalid');
    }
  });

  form.addEventListener('submit', e => {
    e.preventDefault();
    if (isSubmitting) return;

    clearErrors();
    status.textContent = '';
    status.className = 'support-form-status';

    const nameInput = form.querySelector('[name="entry.889146620"]');
    const phoneInput = form.querySelector('[name="entry.269090822"]');
    const emailInput = form.querySelector('[name="entry.1547133991"]');
    const msgInput = form.querySelector('[name="entry.441289307"]');

    const name = nameInput.value.trim();
    const phone = phoneInput.value.trim().replace(/\s+/g, '');
    const email = emailInput.value.trim();
    const msg = msgInput.value.trim();

    if (!name) {
      status.textContent = '⚠️ Vui lòng nhập họ và tên.';
      status.className = 'support-form-status is-visible is-error';
      markInvalid(nameInput);
      return;
    }

    if (!phone || !VN_PHONE_REGEX.test(phone)) {
      status.textContent = '⚠️ Số điện thoại không hợp lệ (VD: 0949 382 374).';
      status.className = 'support-form-status is-visible is-error';
      markInvalid(phoneInput);
      return;
    }

    if (email && !EMAIL_REGEX.test(email)) {
      status.textContent = '⚠️ Địa chỉ email không hợp lệ.';
      status.className = 'support-form-status is-visible is-error';
      markInvalid(emailInput);
      return;
    }

    if (!msg) {
      status.textContent = '⚠️ Vui lòng nhập nội dung bạn cần hỗ trợ.';
      status.className = 'support-form-status is-visible is-error';
      markInvalid(msgInput);
      return;
    }

    isSubmitting = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang gửi...';
    }

    submitTimeout = setTimeout(() => {
      if (!isSubmitting) return;
      isSubmitting = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Gửi yêu cầu tư vấn';
      }
      status.innerHTML = '⚠️ Kết nối bị chậm. Bạn có thể gửi lại hoặc gọi <a href="tel:0949382374" style="text-decoration:underline;font-weight:700;">0949 382 374</a>.';
      status.className = 'support-form-status is-visible is-error';
    }, 10000);

    HTMLFormElement.prototype.submit.call(form);
  });

  frame.addEventListener('load', () => {
    if (!isSubmitting) return;
    clearTimeout(submitTimeout);
    isSubmitting = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Gửi yêu cầu tư vấn';
    }
    status.textContent = '✅ Đã gửi yêu cầu! Premier Nuts sẽ liên hệ lại với bạn trong thời gian sớm nhất.';
    status.className = 'support-form-status is-visible';
    form.reset();
  });
}

if (document.querySelector('#contact-form')) {
  mountContactForm(document);
}
