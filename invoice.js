// ==========================================================
// INVOICE MODULE - Xem, In / Lưu PDF & Tải hóa đơn mua hàng
// Dùng chung cho trang khách hàng (index.html) và trang Admin (admin-orders.html)
// ==========================================================

let _activeInvoiceOrder = null;

function _invEsc(str) {
  if (typeof escapeHTML === 'function') return escapeHTML(String(str ?? ''));
  return String(str ?? '').replace(/[&<>'"]/g, (tag) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;',
  }[tag] || tag));
}

function getInvoiceNumber(order) {
  if (!order) return 'HD';
  if (order.invoiceNumber) return String(order.invoiceNumber);
  if (order.code) return `HD-${order.code}`;
  return `HD-${String(order.id || '').slice(-8)}`;
}

function getPaymentStatusLabel(order) {
  const status = order?.status || 'pending';
  const method = String(order?.paymentMethod || '').toLowerCase();
  if (status === 'cancelled') return 'Đã hủy';
  if (status === 'delivered') return 'Đã thanh toán';
  if (method.includes('chuyển khoản') || method.includes('bank')) return 'Chờ xác nhận chuyển khoản';
  return 'Thanh toán khi nhận hàng (COD)';
}

function _getStoreMeta() {
  const emailEl = document.getElementById('footer-email');
  const phoneEl = document.getElementById('footer-phone');
  const addrEl = document.getElementById('footer-address');
  return {
    name: 'Gundam Store',
    email: emailEl?.textContent?.trim() || 'contact@gundamstore.vn',
    phone: phoneEl?.textContent?.trim() || '09xx xxx xxx',
    address: addrEl?.textContent?.trim() || 'Hải Phòng, Kiến An',
  };
}

function _formatStatusText(status) {
  if (typeof formatStatus === 'function') return formatStatus(status);
  const map = {
    pending: 'Chờ xác nhận',
    confirmed: 'Đã xác nhận',
    packing: 'Đóng gói',
    shipping: 'Đang giao',
    delivered: 'Đã giao',
    cancelled: 'Đã hủy',
  };
  return map[status] || status;
}

function buildInvoiceInnerHTML(order) {
  const store = _getStoreMeta();
  const invNo = getInvoiceNumber(order);
  const createdText = order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN') : '—';
  const items = Array.isArray(order.items) ? order.items : [];
  const subtotal = Number(order.totals?.subtotal ?? items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.quantity) || 0), 0));
  const shippingFee = Number(order.totals?.shippingFee || 0);
  const discount = Number(order.totals?.discount || 0);
  const voucherCode = order.totals?.voucherCode || '';
  const total = Number(order.totals?.total ?? Math.max(0, subtotal - discount + shippingFee));

  const customerName = order.customer?.name || order.user?.fullname || order.user?.username || 'Khách hàng';
  const customerPhone = order.customer?.phone || '—';
  const customerAddr = order.customer?.address || '—';
  const customerEmail = order.customer?.email || order.user?.username || '—';

  const rowsHtml = items.map((it, idx) => {
    const qty = Number(it.quantity) || 0;
    const price = Number(it.price) || 0;
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>${_invEsc(it.name || 'Sản phẩm')}</td>
        <td style="text-align:center;">${qty}</td>
        <td style="text-align:right;">${price.toLocaleString('vi-VN')} ₫</td>
        <td style="text-align:right; font-weight:700;">${(price * qty).toLocaleString('vi-VN')} ₫</td>
      </tr>`;
  }).join('');

  return `
    <div class="invoice-paper">
      <div class="inv-head">
        <div>
          <div class="inv-brand">${_invEsc(store.name.toUpperCase())}</div>
          <div class="inv-store-meta">${_invEsc(store.address)}</div>
          <div class="inv-store-meta">Email: ${_invEsc(store.email)} | Hotline: ${_invEsc(store.phone)}</div>
        </div>
        <div class="inv-title-block">
          <div class="inv-doc-title">HÓA ĐƠN MUA HÀNG</div>
          <div class="inv-meta-line">Số HĐ: <strong>${_invEsc(invNo)}</strong></div>
          <div class="inv-meta-line">Mã đơn: <strong>${_invEsc(order.code || order.id)}</strong></div>
          <div class="inv-meta-line">Ngày lập: ${_invEsc(createdText)}</div>
        </div>
      </div>

      <div class="inv-info-grid">
        <div class="inv-info-card">
          <div class="inv-section-label">Thông tin khách hàng</div>
          <div><strong>Người nhận:</strong> ${_invEsc(customerName)}</div>
          <div><strong>Số điện thoại:</strong> ${_invEsc(customerPhone)}</div>
          <div><strong>Email:</strong> ${_invEsc(customerEmail)}</div>
          <div><strong>Địa chỉ:</strong> ${_invEsc(customerAddr)}</div>
        </div>
        <div class="inv-info-card">
          <div class="inv-section-label">Thanh toán &amp; Trạng thái</div>
          <div><strong>Phương thức:</strong> ${_invEsc(order.paymentMethod || 'COD')}</div>
          ${order.transferContent ? `<div><strong>Nội dung CK:</strong> ${_invEsc(order.transferContent)}</div>` : ''}
          <div><strong>Tình trạng TT:</strong> ${_invEsc(getPaymentStatusLabel(order))}</div>
          <div><strong>Trạng thái đơn:</strong> <strong>${_invEsc(_formatStatusText(order.status))}</strong></div>
        </div>
      </div>

      <table class="inv-table">
        <thead>
          <tr>
            <th style="width:46px; text-align:center;">STT</th>
            <th>Sản phẩm</th>
            <th style="width:64px; text-align:center;">SL</th>
            <th style="width:130px; text-align:right;">Đơn giá</th>
            <th style="width:140px; text-align:right;">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="5" style="text-align:center; color:#64748b;">Không có sản phẩm</td></tr>'}
        </tbody>
      </table>

      <div class="inv-summary">
        <div class="inv-sum-row"><span>Tạm tính:</span><span>${subtotal.toLocaleString('vi-VN')} ₫</span></div>
        <div class="inv-sum-row"><span>Phí vận chuyển:</span><span>${shippingFee === 0 ? 'Miễn phí' : shippingFee.toLocaleString('vi-VN') + ' ₫'}</span></div>
        ${discount > 0 ? `<div class="inv-sum-row inv-discount"><span>Giảm giá${voucherCode ? ` (${_invEsc(voucherCode)})` : ''}:</span><span>-${discount.toLocaleString('vi-VN')} ₫</span></div>` : ''}
        <div class="inv-sum-row inv-total"><span>TỔNG THANH TOÁN:</span><span>${total.toLocaleString('vi-VN')} ₫</span></div>
      </div>

      <div class="inv-footer">
        <div><strong>Cảm ơn quý khách đã mua hàng tại ${_invEsc(store.name)}!</strong></div>
        <div>Vui lòng giữ lại mã đơn <strong>${_invEsc(order.code || order.id)}</strong> để tra cứu tiến độ giao hàng và hỗ trợ đổi trả.</div>
      </div>
    </div>`;
}

function buildStandaloneInvoiceDocument(order) {
  const invNo = getInvoiceNumber(order);
  const body = buildInvoiceInnerHTML(order);
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hóa đơn ${_invEsc(invNo)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; font-family: Arial, Helvetica, sans-serif; background: #f1f5f9; color: #0f172a; }
    .invoice-paper { max-width: 780px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px 32px; }
    .inv-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #0f172a; padding-bottom: 16px; flex-wrap: wrap; }
    .inv-brand { font-size: 22px; font-weight: 900; color: #e3001b; letter-spacing: 0.5px; }
    .inv-store-meta { font-size: 13px; color: #475569; margin-top: 4px; }
    .inv-title-block { text-align: right; }
    .inv-doc-title { font-size: 20px; font-weight: 900; color: #0f172a; }
    .inv-meta-line { font-size: 13px; color: #334155; margin-top: 4px; }
    .inv-info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 18px 0; }
    .inv-info-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; font-size: 13.5px; line-height: 1.6; }
    .inv-section-label { font-size: 12px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 6px; letter-spacing: 0.4px; }
    .inv-table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13.5px; }
    .inv-table th { background: #0f172a; color: #fff; padding: 10px; text-align: left; }
    .inv-table td { padding: 10px; border-bottom: 1px solid #e2e8f0; }
    .inv-summary { margin-top: 16px; margin-left: auto; max-width: 340px; font-size: 14px; }
    .inv-sum-row { display: flex; justify-content: space-between; padding: 5px 0; }
    .inv-discount { color: #16a34a; font-weight: 600; }
    .inv-total { border-top: 2px solid #0f172a; margin-top: 8px; padding-top: 10px; font-size: 17px; font-weight: 900; color: #e3001b; }
    .inv-footer { margin-top: 26px; padding-top: 14px; border-top: 1px dashed #cbd5e1; text-align: center; font-size: 12.5px; color: #475569; line-height: 1.6; }
    @media (max-width: 600px) {
      body { padding: 10px; }
      .invoice-paper { padding: 16px; }
      .inv-info-grid { grid-template-columns: 1fr; }
      .inv-title-block { text-align: left; }
    }
    @media print {
      body { background: #fff; padding: 0; }
      .invoice-paper { border: none; border-radius: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>${body}</body>
</html>`;
}

function resolveInvoiceOrder(orderId, options = {}) {
  if (options.order && String(options.order.id) === String(orderId)) return options.order;
  const list = typeof getOrders === 'function' ? getOrders() : (() => {
    try { return JSON.parse(localStorage.getItem('orders')) || []; } catch { return []; }
  })();
  const order = list.find((o) => String(o.id) === String(orderId)) || null;
  if (!order) return null;
  if (!options.isAdmin && typeof isOrderOwnedByCurrentUser === 'function' && !isOrderOwnedByCurrentUser(order)) {
    return null;
  }
  return order;
}

function ensureInvoiceModal() {
  let modal = document.getElementById('invoice-modal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'invoice-modal';
  modal.className = 'modal-overlay invoice-modal-overlay';
  modal.innerHTML = `
    <div class="modal-box invoice-modal-box" role="dialog" aria-modal="true" aria-label="Hóa đơn mua hàng">
      <div class="invoice-modal-top">
        <span class="invoice-modal-title">🧾 Hóa đơn mua hàng</span>
        <button type="button" class="invoice-close-btn" onclick="closeInvoiceModal()" aria-label="Đóng">✕</button>
      </div>
      <div id="invoice-success-banner" class="invoice-success-banner hidden"></div>
      <div id="invoice-modal-body" class="invoice-modal-body"></div>
      <div class="invoice-actions">
        <button type="button" class="inv-btn inv-btn-print" onclick="printActiveInvoice()">🖨️ In / Lưu PDF</button>
        <button type="button" class="inv-btn inv-btn-dl" onclick="downloadActiveInvoice()">⬇️ Tải hóa đơn (.html)</button>
        <button type="button" id="invoice-goto-orders-btn" class="inv-btn inv-btn-orders hidden" onclick="goToOrdersFromInvoice()">📦 Xem đơn hàng</button>
        <button type="button" class="inv-btn inv-btn-close" onclick="closeInvoiceModal()">Đóng</button>
      </div>
    </div>
  `;
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeInvoiceModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeInvoiceModal();
  });
  document.body.appendChild(modal);
  return modal;
}

function openInvoiceModal(orderId, options = {}) {
  const order = resolveInvoiceOrder(orderId, options);
  if (!order) {
    if (typeof showToast === 'function') showToast('Không tìm thấy hóa đơn cho đơn hàng này.', 'error');
    return;
  }
  _activeInvoiceOrder = order;

  const modal = ensureInvoiceModal();
  const banner = document.getElementById('invoice-success-banner');
  const body = document.getElementById('invoice-modal-body');
  const ordersBtn = document.getElementById('invoice-goto-orders-btn');

  if (banner) {
    if (options.fromCheckout) {
      banner.textContent = `🎉 Đặt hàng thành công! Mã đơn: ${order.code} • Số hóa đơn: ${getInvoiceNumber(order)}.`;
      banner.classList.remove('hidden');
    } else {
      banner.textContent = '';
      banner.classList.add('hidden');
    }
  }
  if (ordersBtn) {
    ordersBtn.classList.toggle('hidden', !options.fromCheckout);
  }
  if (body) {
    body.innerHTML = buildInvoiceInnerHTML(order);
  }

  modal.classList.add('open');
}

function closeInvoiceModal() {
  document.getElementById('invoice-modal')?.classList.remove('open');
}

function goToOrdersFromInvoice() {
  closeInvoiceModal();
  location.hash = '#orders';
  if (typeof showOrders === 'function') showOrders();
}

function printInvoice(order) {
  if (!order) return;
  const htmlDoc = buildStandaloneInvoiceDocument(order);
  const win = window.open('', '_blank', 'width=860,height=900');
  if (win && win.document) {
    win.document.open();
    win.document.write(htmlDoc);
    win.document.close();
    win.focus();
    setTimeout(() => {
      try { win.print(); } catch {}
    }, 250);
    return;
  }

  // Fallback nếu trình duyệt chặn popup -> in qua iframe ẩn
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const idoc = iframe.contentWindow?.document;
  if (idoc) {
    idoc.open();
    idoc.write(htmlDoc);
    idoc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } finally {
        setTimeout(() => iframe.remove(), 1000);
      }
    }, 250);
  }
}

function downloadInvoiceHTML(order) {
  if (!order) return;
  const invNo = getInvoiceNumber(order).replace(/[^a-zA-Z0-9_-]/g, '');
  const htmlDoc = buildStandaloneInvoiceDocument(order);
  const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hoa-don-${invNo || 'don-hang'}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  if (typeof showToast === 'function') showToast(`Đã tải hóa đơn ${getInvoiceNumber(order)}!`, 'success');
}

function printActiveInvoice() {
  if (_activeInvoiceOrder) printInvoice(_activeInvoiceOrder);
}

function downloadActiveInvoice() {
  if (_activeInvoiceOrder) downloadInvoiceHTML(_activeInvoiceOrder);
}

window.getInvoiceNumber = getInvoiceNumber;
window.getPaymentStatusLabel = getPaymentStatusLabel;
window.buildInvoiceInnerHTML = buildInvoiceInnerHTML;
window.openInvoiceModal = openInvoiceModal;
window.closeInvoiceModal = closeInvoiceModal;
window.goToOrdersFromInvoice = goToOrdersFromInvoice;
window.printActiveInvoice = printActiveInvoice;
window.downloadActiveInvoice = downloadActiveInvoice;
window.printInvoice = printInvoice;
window.downloadInvoiceHTML = downloadInvoiceHTML;
