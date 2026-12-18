let selectedAdminOrderId = null;
const _updatingOrderIds = new Set();

function getAllOrders() {
  if (typeof getOrders === 'function') return getOrders();
  try {
    return JSON.parse(localStorage.getItem('orders')) || [];
  } catch {
    return [];
  }
}

function saveAllOrders(orders) {
  if (typeof saveOrders === 'function') return saveOrders(orders);
  localStorage.setItem('orders', JSON.stringify(orders));
}

function fmtStatusAdmin(status) {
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

function badgeStatusAdmin(status) {
  if (typeof getStatusBadgeHTML === 'function') return getStatusBadgeHTML(status);
  return escapeHTML(fmtStatusAdmin(status));
}

async function setOrderStatus(orderId, nextStatus) {
  const key = String(orderId);
  if (_updatingOrderIds.has(key)) return;

  const orders = getAllOrders();
  const idx = orders.findIndex((o) => String(o.id) === key);
  if (idx === -1) return showToast('Không tìm thấy đơn.', 'error');

  const order = orders[idx];
  if (order.status === nextStatus) {
    return showToast('Đơn đã ở trạng thái này.', 'success');
  }

  let stockAdjusted = order.stockAdjusted;
  if (typeof adjustProductStock === 'function' && typeof stockAdjusted === 'boolean') {
    if (nextStatus === 'cancelled' && stockAdjusted === true) {
      adjustProductStock(order.items, +1);
      stockAdjusted = false;
    } else if (order.status === 'cancelled' && nextStatus !== 'cancelled' && stockAdjusted === false) {
      adjustProductStock(order.items, -1);
      stockAdjusted = true;
    }
  }

  const now = Date.now();
  const updatedOrder = {
    ...order,
    status: nextStatus,
    updatedAt: now,
    history: [...(order.history || []), { status: nextStatus, at: now, note: 'Admin cập nhật' }],
  };
  if (typeof stockAdjusted === 'boolean') {
    updatedOrder.stockAdjusted = stockAdjusted;
  }

  orders[idx] = updatedOrder;
  saveAllOrders(orders);
  renderAdminOrders();
  if (String(selectedAdminOrderId) === key) {
    showAdminOrderDetail(orderId);
  }

  _updatingOrderIds.add(key);
  try {
    if (window.FirestoreSync?.updateOrder) {
      const ok = await window.FirestoreSync.updateOrder(updatedOrder.id, updatedOrder);
      if (ok) {
        showToast(`Đã cập nhật & đồng bộ: ${fmtStatusAdmin(nextStatus)}`, 'success');
      }
      // Nếu thất bại, FirestoreSync.updateOrder đã lưu vào orderSyncPending và hiện thông báo lỗi cụ thể
    } else {
      showToast('Đã cập nhật trạng thái đơn.', 'success');
    }
  } finally {
    _updatingOrderIds.delete(key);
  }
}

function showAdminOrderDetail(orderId) {
  const box = document.getElementById('admin-order-detail');
  if (!box) return;
  selectedAdminOrderId = orderId;
  window.selectedAdminOrderId = orderId;

  const order = getAllOrders().find((o) => String(o.id) === String(orderId));
  if (!order) {
    box.innerHTML = `<p class="admin-hint">Không tìm thấy chi tiết đơn.</p>`;
    return;
  }

  const invNo = typeof getInvoiceNumber === 'function' ? getInvoiceNumber(order) : (order.invoiceNumber || `HD-${order.code}`);
  const subtotal = Number(order.totals?.subtotal || 0);
  const shippingFee = Number(order.totals?.shippingFee || 0);
  const discount = Number(order.totals?.discount || 0);
  const voucherCode = order.totals?.voucherCode || '';
  const total = Number(order.totals?.total || 0);
  const safeId = escapeHTML(String(order.id));

  const itemsHtml = (order.items || []).map((it) => `
    <div style="display:flex; justify-content:space-between; gap:8px; padding:6px 0; border-bottom:1px dashed #e2e8f0;">
      <span>${escapeHTML(it.name)} <small style="color:#64748b;">x${it.quantity}</small></span>
      <strong>${((Number(it.price) || 0) * (Number(it.quantity) || 0)).toLocaleString('vi-VN')} ₫</strong>
    </div>
  `).join('');

  const historyHtml = (order.history || []).map((h) => `
    <li>${escapeHTML(fmtStatusAdmin(h.status))} - ${escapeHTML(h.at ? new Date(h.at).toLocaleString('vi-VN') : '—')}${h.note ? ` (${escapeHTML(h.note)})` : ''}</li>
  `).join('');

  box.innerHTML = `
    <div style="color:#0f172a; font-size:14px; line-height:1.6;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div>
          <strong>Mã đơn: ${escapeHTML(order.code)}</strong>
          <div style="font-size:12px; color:#64748b;">Số hóa đơn: <strong>${escapeHTML(invNo)}</strong></div>
        </div>
        ${badgeStatusAdmin(order.status)}
      </div>
      <div style="margin-bottom:10px;">
        <button type="button" onclick="openInvoiceModal('${safeId}', { isAdmin: true })" style="padding:7px 12px; border:1px solid #0284c7; background:#e0f2fe; color:#0369a1; border-radius:6px; cursor:pointer; font-weight:700; font-size:13px;">🧾 Xem &amp; In hóa đơn</button>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:10px; margin-bottom:10px;">
        <div><strong>Khách:</strong> ${escapeHTML(order.customer?.name || order.user?.fullname || '—')}</div>
        <div><strong>Tài khoản:</strong> ${escapeHTML(order.user?.username || 'Khách vãng lai')}</div>
        <div><strong>SĐT:</strong> ${escapeHTML(order.customer?.phone || '—')}</div>
        <div><strong>Địa chỉ:</strong> ${escapeHTML(order.customer?.address || '—')}</div>
        <div><strong>Thanh toán:</strong> ${escapeHTML(order.paymentMethod || '—')}</div>
        ${order.transferContent ? `<div><strong>Nội dung CK:</strong> ${escapeHTML(order.transferContent)}</div>` : ''}
      </div>
      <div style="margin-bottom:10px;">
        <strong>Sản phẩm</strong>
        ${itemsHtml || '<div class="admin-hint">Không có sản phẩm.</div>'}
        <div style="display:flex; justify-content:space-between; padding-top:8px;">
          <span>Tạm tính:</span><span>${subtotal.toLocaleString('vi-VN')} ₫</span>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span>Phí vận chuyển:</span><span>${shippingFee === 0 ? 'Miễn phí' : shippingFee.toLocaleString('vi-VN') + ' ₫'}</span>
        </div>
        ${discount > 0 ? `<div style="display:flex; justify-content:space-between; color:#16a34a;"><span>Giảm giá${voucherCode ? ` (${escapeHTML(voucherCode)})` : ''}:</span><span>-${discount.toLocaleString('vi-VN')} ₫</span></div>` : ''}
        <div style="display:flex; justify-content:space-between; font-weight:800; color:var(--primary); padding-top:4px;">
          <span>Tổng cộng:</span><span>${total.toLocaleString('vi-VN')} ₫</span>
        </div>
      </div>
      <div>
        <strong>Lịch sử trạng thái</strong>
        <ul style="margin:6px 0 0; padding-left:18px; color:#475569;">${historyHtml}</ul>
      </div>
    </div>
  `;
}

function renderAdminOrders() {
  const wrap = document.getElementById('admin-orders-content');
  if (!wrap) return;

  const allOrders = getAllOrders();
  const q = (document.getElementById('orders-q')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('orders-status')?.value || 'all';

  const orders = allOrders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    if (!q) return true;
    const haystack = [
      o.code || '',
      o.invoiceNumber || '',
      o.customer?.name || '',
      o.customer?.phone || '',
      o.user?.fullname || '',
      o.user?.username || ''
    ].join(' ').toLowerCase();
    return haystack.includes(q);
  });

  const summary = document.getElementById('orders-summary');
  if (summary) {
    summary.textContent = statusFilter === 'all' && !q
      ? `${allOrders.length} đơn`
      : `${orders.length} / ${allOrders.length} đơn`;
  }

  if (orders.length === 0) {
    wrap.innerHTML = `<p class="admin-hint">${allOrders.length === 0 ? 'Chưa có đơn nào.' : 'Không tìm thấy đơn phù hợp bộ lọc.'}</p>`;
    return;
  }

  let html = `<div style="overflow:auto">
    <table style="width:100%; border-collapse:collapse; margin-top:10px; font-size:14px;">
      <tr style="background:#f1f1f1; text-align:left">
        <th style="padding:10px; border:1px solid #ddd">Mã</th>
        <th style="padding:10px; border:1px solid #ddd">Khách</th>
        <th style="padding:10px; border:1px solid #ddd">Tổng</th>
        <th style="padding:10px; border:1px solid #ddd">Trạng thái</th>
        <th style="padding:10px; border:1px solid #ddd">Cập nhật</th>
      </tr>`;

  orders.forEach((o) => {
    const total = (o.totals?.total || 0).toLocaleString('vi-VN');
    const customerName = o.customer?.name || o.user?.fullname || o.user?.username || '—';
    const createdText = o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '—';
    const safeId = escapeHTML(String(o.id));
    html += `
      <tr>
        <td style="padding:10px; border:1px solid #ddd"><strong>${escapeHTML(o.code)}</strong><br><small>${escapeHTML(createdText)}</small></td>
        <td style="padding:10px; border:1px solid #ddd">${escapeHTML(customerName)}<br><small>${escapeHTML(o.customer?.phone || '')}</small></td>
        <td style="padding:10px; border:1px solid #ddd; color:var(--primary); font-weight:800">${total} ₫</td>
        <td style="padding:10px; border:1px solid #ddd">${badgeStatusAdmin(o.status)}</td>
        <td style="padding:10px; border:1px solid #ddd; white-space:nowrap;">
          <button onclick="showAdminOrderDetail('${safeId}')" style="padding:6px 10px; border:1px solid #cbd5e1; background:#fff; color:#0f172a; border-radius:6px; cursor:pointer;">Xem</button>
          <button onclick="openInvoiceModal('${safeId}', { isAdmin: true })" title="Xem &amp; In hóa đơn" style="padding:6px 9px; border:1px solid #0284c7; background:#e0f2fe; color:#0369a1; border-radius:6px; cursor:pointer; margin-left:4px;">🧾</button>
          <button onclick="adminSetOrderStatus('${safeId}', 'confirmed')" style="padding:6px 10px; border:none; background:#0ea5e9; color:#fff; border-radius:6px; cursor:pointer; margin-left:4px;">Xác nhận</button>
          <button onclick="adminSetOrderStatus('${safeId}', 'packing')" style="padding:6px 10px; border:none; background:#6366f1; color:#fff; border-radius:6px; cursor:pointer; margin-left:4px;">Đóng gói</button>
          <button onclick="adminSetOrderStatus('${safeId}', 'shipping')" style="padding:6px 10px; border:none; background:#f59e0b; color:#fff; border-radius:6px; cursor:pointer; margin-left:4px;">Giao</button>
          <button onclick="adminSetOrderStatus('${safeId}', 'delivered')" style="padding:6px 10px; border:none; background:#22c55e; color:#fff; border-radius:6px; cursor:pointer; margin-left:4px;">Hoàn tất</button>
          <button onclick="adminSetOrderStatus('${safeId}', 'cancelled')" style="padding:6px 10px; border:none; background:#ef4444; color:#fff; border-radius:6px; cursor:pointer; margin-left:4px;">Hủy</button>
          <button onclick="adminDeleteOrder('${safeId}')" style="padding:6px 10px; border:none; background:#475569; color:#fff; border-radius:6px; cursor:pointer; margin-left:4px;">Xóa</button>
        </td>
      </tr>`;
  });

  html += `</table></div>`;
  wrap.innerHTML = html;
}

window.renderAdminOrders = renderAdminOrders;
window.adminSetOrderStatus = setOrderStatus;
window.showAdminOrderDetail = showAdminOrderDetail;

function exportOrdersCSV() {
  const orders = getAllOrders();
  if (!orders.length) return showToast('Không có đơn hàng để xuất.', 'error');
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Ma don', 'Ma hoa don', 'Ngay tao', 'Khach hang', 'SDT', 'Dia chi', 'Trang thai', 'Thanh toan', 'Ma giam gia', 'Tong tien']];
  orders.forEach(o => {
    rows.push([
      o.code || o.id,
      typeof getInvoiceNumber === 'function' ? getInvoiceNumber(o) : (o.invoiceNumber || ''),
      o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '',
      o.customer?.name || '',
      o.customer?.phone || '',
      o.customer?.address || '',
      fmtStatusAdmin(o.status),
      o.paymentMethod || '',
      o.totals?.voucherCode || '',
      o.totals?.total || 0,
    ]);
  });
  const csv = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `don-hang-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Đã xuất file CSV đơn hàng!', 'success');
}
window.exportOrdersCSV = exportOrdersCSV;

function adminDeleteOrder(orderId) {
  if (!confirm('Bạn có chắc chắn muốn xóa vĩnh viễn đơn hàng này không?')) return;
  const orders = getAllOrders();
  const idx = orders.findIndex((o) => String(o.id) === String(orderId));
  if (idx === -1) return showToast('Không tìm thấy đơn.', 'error');

  const order = orders[idx];
  if (order.stockAdjusted === true && order.status !== 'cancelled' && typeof adjustProductStock === 'function') {
    adjustProductStock(order.items, +1);
  }

  orders.splice(idx, 1);
  saveAllOrders(orders);
  if (window.FirestoreSync?.deleteOrder) {
    window.FirestoreSync.deleteOrder(orderId);
  }
  if (String(selectedAdminOrderId) === String(orderId)) {
    const box = document.getElementById('admin-order-detail');
    if (box) box.innerHTML = '<p class="admin-hint">Chọn một đơn để xem chi tiết.</p>';
    selectedAdminOrderId = null;
    window.selectedAdminOrderId = null;
  }
  showToast('Đã xóa đơn hàng.', 'success');
  renderAdminOrders();
}
window.adminDeleteOrder = adminDeleteOrder;

window.addEventListener('storage', (e) => {
  if (e.key === 'orders' || e.key === 'orderSyncPending') {
    renderAdminOrders();
    if (selectedAdminOrderId) showAdminOrderDetail(selectedAdminOrderId);
  }
});
