// ==========================================
// ORDERS (LocalStorage + Firestore Sync) - Đơn hàng & theo dõi
// ==========================================

window._currentOrderDetailId = null;

function getOrders() {
  try {
    return JSON.parse(localStorage.getItem('orders')) || [];
  } catch {
    return [];
  }
}

function saveOrders(orders) {
  localStorage.setItem('orders', JSON.stringify(orders));
}

function canCustomerCancel(status) {
  return status === 'pending' || status === 'confirmed';
}

function formatStatus(status) {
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

function getStatusBadgeHTML(status) {
  const allowed = new Set(['pending', 'confirmed', 'packing', 'shipping', 'delivered', 'cancelled']);
  const safeClass = allowed.has(status) ? status : 'pending';
  const label = typeof escapeHTML === 'function' ? escapeHTML(formatStatus(status)) : formatStatus(status);
  return `<span class="order-status-badge status-${safeClass}">${label}</span>`;
}

function getOrdersUsername() {
  try {
    return AppState?.currentUser?.username || null;
  } catch {
    return null;
  }
}

function isOrderOwnedByCurrentUser(order) {
  if (!order) return false;
  const currentUid = window.FirestoreSync?.getCurrentUid?.() || AppState?.currentUser?.uid || null;
  if (order.userId && currentUid && String(order.userId) === String(currentUid)) return true;
  const currentUsername = String(getOrdersUsername() || '').trim().toLowerCase();
  const orderUsername = String(order.user?.username || '').trim().toLowerCase();
  return Boolean(currentUsername && orderUsername && orderUsername === currentUsername);
}

function adjustProductStock(items, direction) {
  if (!Array.isArray(items) || !Array.isArray(AppState?.products)) return;
  let changed = false;

  items.forEach((it) => {
    const p = AppState.products.find((x) => String(x.id) === String(it.id));
    if (!p || p.status === 'preorder') return;
    const qty = Number(it.quantity) || 0;
    const currentStock = parseInt(p.stock, 10) || 0;
    p.stock = Math.max(0, currentStock + direction * qty);
    changed = true;
  });

  if (changed) {
    localStorage.setItem('products', JSON.stringify(AppState.products));
    if (typeof window.updateStockAlertBadge === 'function') window.updateStockAlertBadge();
  }
}

function createOrderFromCart({ customer, paymentMethod, transferContent = '' }) {
  const username = getOrdersUsername();

  const items = (AppState.cart || []).map((it) => ({
    id: it.id,
    name: it.name,
    price: Number(it.price) || 0,
    quantity: Number(it.quantity) || 0,
  }));

  const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const ct = typeof calcCheckoutTotals === 'function'
    ? calcCheckoutTotals(subtotal)
    : { subtotal, shippingFee: subtotal >= 1000000 ? 0 : 30000, discount: 0, appliedCode: '', total: subtotal + (subtotal >= 1000000 ? 0 : 30000) };
  const shippingFee = ct.shippingFee;
  const discount = ct.discount;
  const voucherCode = ct.appliedCode || '';
  const total = ct.total;

  const now = Date.now();
  const id = now;
  const suffix = String(now).slice(-8);
  const code = `OD${suffix}`;
  const invoiceNumber = `HD${suffix}`;

  const userId = window.FirestoreSync?.getCurrentUid?.() || AppState?.currentUser?.uid || null;

  return {
    id,
    code,
    invoiceNumber,
    createdAt: now,
    updatedAt: now,
    userId,
    user: username
      ? { username, fullname: AppState.currentUser?.fullname || username }
      : null,
    customer: {
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      email: username || '',
    },
    items,
    paymentMethod,
    ...(transferContent ? { transferContent: String(transferContent).trim() } : {}),
    totals: { subtotal, shippingFee, discount, voucherCode, total },
    status: 'pending',
    stockAdjusted: true,
    history: [{ status: 'pending', at: now, note: 'Tạo đơn' }],
  };
}

// API dùng bởi cart.js
function placeOrder({ customer, paymentMethod, transferContent = '' }) {
  if (!AppState?.currentUser) {
    if (typeof showLoginRequiredModal === 'function') showLoginRequiredModal();
    else if (typeof showToast === 'function') showToast('Hãy đăng nhập để mua hàng!', 'error');
    return null;
  }
  if (!Array.isArray(AppState.cart) || AppState.cart.length === 0) {
    showToast?.('Giỏ hàng trống!', 'error');
    return null;
  }

  for (const it of AppState.cart) {
    const p = (AppState.products || []).find((x) => String(x.id) === String(it.id));
    if (p && p.status !== 'preorder') {
      const avail = parseInt(p.stock, 10) || 0;
      if ((Number(it.quantity) || 0) > avail) {
        showToast?.(`Sản phẩm "${p.name}" chỉ còn ${avail} trong kho!`, 'error');
        return null;
      }
    }
  }

  const order = createOrderFromCart({ customer, paymentMethod, transferContent });
  adjustProductStock(order.items, -1);

  const orders = getOrders();
  orders.unshift(order);
  saveOrders(orders);
  if (window.FirestoreSync?.saveOrder) {
    window.FirestoreSync.saveOrder(order);
  }
  return order;
}

function cancelOrderByCustomer(orderId) {
  const orders = getOrders();
  const idx = orders.findIndex((o) => String(o.id) === String(orderId));
  if (idx === -1) return { ok: false, message: 'Không tìm thấy đơn.' };

  const order = orders[idx];
  if (!isOrderOwnedByCurrentUser(order)) {
    return { ok: false, message: 'Bạn không có quyền hủy đơn này.' };
  }
  if (!canCustomerCancel(order.status)) {
    return { ok: false, message: 'Đơn này không thể hủy ở trạng thái hiện tại.' };
  }

  const now = Date.now();
  const shouldRestore = order.stockAdjusted === true;
  if (shouldRestore) {
    adjustProductStock(order.items, +1);
  }

  const updatedOrder = {
    ...order,
    status: 'cancelled',
    updatedAt: now,
    history: [...(order.history || []), { status: 'cancelled', at: now, note: 'Khách hủy' }],
  };
  if (typeof order.stockAdjusted === 'boolean') {
    updatedOrder.stockAdjusted = shouldRestore ? false : order.stockAdjusted;
  }

  orders[idx] = updatedOrder;
  saveOrders(orders);
  if (window.FirestoreSync?.updateOrder) {
    window.FirestoreSync.updateOrder(updatedOrder.id, updatedOrder);
  }
  return { ok: true };
}

function showOrders() {
  window._currentOrderDetailId = null;
  document.getElementById('product-list')?.classList.add('hidden');
  document.getElementById('pagination')?.classList.add('hidden');
  document.getElementById('intro-panel')?.classList.add('hidden');
  if (document.getElementById('home-banner')) document.getElementById('home-banner').style.display = 'none';
  if (document.getElementById('toolbar')) document.getElementById('toolbar').style.display = 'none';

  const username = getOrdersUsername();
  if (!username) {
    document.getElementById('detail').innerHTML = `
      <div class="card" style="padding:40px;text-align:center">
        <h2>Bạn cần đăng nhập</h2>
        <p>Vui lòng đăng nhập để xem đơn hàng của bạn.</p>
        <button class="btn-submit" style="width:auto;margin-top:20px; padding: 10px 20px" onclick="openModal()">Đăng nhập</button>
      </div>`;
    return;
  }

  const orders = getOrders().filter((o) => isOrderOwnedByCurrentUser(o));
  if (orders.length === 0) {
    document.getElementById('detail').innerHTML = `
      <div class="card" style="padding:40px;text-align:center">
        <h2>Chưa có đơn hàng</h2>
        <p>Bạn chưa đặt đơn nào.</p>
        <button class="btn-submit" style="width:auto;margin-top:20px; padding: 10px 20px" onclick="location.hash=''">Quay lại mua sắm</button>
      </div>`;
    return;
  }

  let html = `<div class="card" style="padding:25px; max-width: 1050px; margin: 0 auto;">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
      <h2 style="margin:0">Đơn hàng của bạn</h2>
      <button type="button" onclick="window.FirestoreSync?.syncOrdersFromCloud?.()" style="padding:7px 12px; border:1px solid #cbd5e1; background:#f8fafc; color:#0f172a; border-radius:8px; cursor:pointer; font-size:13px; font-weight:600;">🔄 Làm mới trạng thái</button>
    </div>
    <div style="overflow:auto">
      <table style="width:100%; border-collapse:collapse; font-size:14px;">
        <tr style="background:#f1f1f1; text-align:left">
          <th style="padding:10px; border:1px solid #ddd">Mã đơn</th>
          <th style="padding:10px; border:1px solid #ddd">Ngày đặt</th>
          <th style="padding:10px; border:1px solid #ddd">Tổng</th>
          <th style="padding:10px; border:1px solid #ddd">Trạng thái</th>
          <th style="padding:10px; border:1px solid #ddd">Hành động</th>
        </tr>`;

  orders.forEach((o) => {
    const date = o.createdAt ? new Date(o.createdAt).toLocaleString('vi-VN') : '—';
    const total = (o.totals?.total || 0).toLocaleString('vi-VN');
    const canCancel = canCustomerCancel(o.status);
    const safeId = escapeHTML(String(o.id));
    html += `
      <tr>
        <td style="padding:10px; border:1px solid #ddd"><strong>${escapeHTML(o.code)}</strong></td>
        <td style="padding:10px; border:1px solid #ddd">${escapeHTML(date)}</td>
        <td style="padding:10px; border:1px solid #ddd; color:var(--primary); font-weight:700">${total} ₫</td>
        <td style="padding:10px; border:1px solid #ddd">${getStatusBadgeHTML(o.status)}</td>
        <td style="padding:10px; border:1px solid #ddd; white-space:nowrap;">
          <button onclick="viewOrderDetail('${safeId}')" style="padding:6px 10px; border:1px solid #ddd; background:#fff; border-radius:6px; cursor:pointer">Xem</button>
          <button onclick="openInvoiceModal('${safeId}')" style="padding:6px 10px; border:1px solid #0284c7; background:#e0f2fe; color:#0369a1; border-radius:6px; cursor:pointer; margin-left:6px; font-weight:600;">🧾 Hóa đơn</button>
          ${canCancel ? `<button onclick="customerCancelOrder('${safeId}')" style="padding:6px 10px; border:none; background:#ef4444; color:#fff; border-radius:6px; cursor:pointer; margin-left:6px">Hủy</button>` : ``}
        </td>
      </tr>`;
  });

  html += `</table></div></div>`;
  document.getElementById('detail').innerHTML = html;
}

function viewOrderDetail(orderId) {
  const order = getOrders().find((o) => String(o.id) === String(orderId) && isOrderOwnedByCurrentUser(o));
  if (!order) {
    window._currentOrderDetailId = null;
    return showToast('Không tìm thấy đơn.', 'error');
  }
  window._currentOrderDetailId = order.id;

  const invNo = typeof getInvoiceNumber === 'function' ? getInvoiceNumber(order) : (order.invoiceNumber || `HD-${order.code}`);
  const subtotal = Number(order.totals?.subtotal || 0);
  const shippingFee = Number(order.totals?.shippingFee || 0);
  const discount = Number(order.totals?.discount || 0);
  const voucherCode = order.totals?.voucherCode || '';
  const total = Number(order.totals?.total || 0);

  let items = '';
  (order.items || []).forEach((it) => {
    items += `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed #eee">
      <div>${escapeHTML(it.name)} <small style="color:#64748b">x${it.quantity}</small></div>
      <div style="font-weight:700">${((Number(it.price) || 0) * (Number(it.quantity) || 0)).toLocaleString('vi-VN')} ₫</div>
    </div>`;
  });

  const his = (order.history || [])
    .map((h) => `<li><strong>${escapeHTML(formatStatus(h.status))}</strong> - ${escapeHTML(h.at ? new Date(h.at).toLocaleString('vi-VN') : '—')}${h.note ? ` <span style="color:#64748b">(${escapeHTML(h.note)})</span>` : ''}</li>`)
    .join('');

  const safeId = escapeHTML(String(order.id));
  document.getElementById('detail').innerHTML = `
    <div class="card" style="padding:25px; max-width: 900px; margin: 0 auto;">
      <div style="display:flex; justify-content:space-between; gap:10px; align-items:center; flex-wrap:wrap;">
        <div>
          <h2 style="margin:0">Chi tiết đơn ${escapeHTML(order.code)}</h2>
          <div style="font-size:13px; color:#64748b; margin-top:4px;">Mã hóa đơn: <strong>${escapeHTML(invNo)}</strong></div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-submit" style="width:auto; padding:10px 14px; background:#0284c7" onclick="openInvoiceModal('${safeId}')">🧾 Xem &amp; In hóa đơn</button>
          <button class="btn-submit" style="width:auto; padding:10px 14px; background:#64748b" onclick="showOrders()">⬅ Quay lại</button>
        </div>
      </div>
      <div style="margin-top:14px; display:grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px;">
        <div style="background:#f8fafc; border:1px solid #eee; border-radius:8px; padding:12px;">
          <div style="font-weight:800; margin-bottom:6px;">Thông tin giao hàng</div>
          <div><strong>Họ tên:</strong> ${escapeHTML(order.customer?.name || '')}</div>
          <div><strong>SĐT:</strong> ${escapeHTML(order.customer?.phone || '')}</div>
          <div><strong>Địa chỉ:</strong> ${escapeHTML(order.customer?.address || '')}</div>
        </div>
        <div style="background:#f8fafc; border:1px solid #eee; border-radius:8px; padding:12px;">
          <div style="font-weight:800; margin-bottom:6px;">Trạng thái &amp; Thanh toán</div>
          <div style="margin-bottom:4px;"><strong>Hiện tại:</strong> ${getStatusBadgeHTML(order.status)}</div>
          <div><strong>Thanh toán:</strong> ${escapeHTML(order.paymentMethod || '')}</div>
          ${order.transferContent ? `<div><strong>Nội dung CK:</strong> ${escapeHTML(order.transferContent)}</div>` : ''}
          <div><strong>Tổng cộng:</strong> <span style="color:var(--primary); font-weight:800;">${total.toLocaleString('vi-VN')} ₫</span></div>
        </div>
      </div>
      <div style="margin-top:14px;">
        <div style="font-weight:800; margin-bottom:6px;">Sản phẩm</div>
        ${items}
        <div style="margin-top:10px; background:#f8fafc; border:1px solid #eee; border-radius:8px; padding:12px; font-size:14px;">
          <div style="display:flex; justify-content:space-between; margin-bottom:4px;"><span>Tạm tính:</span><span>${subtotal.toLocaleString('vi-VN')} ₫</span></div>
          <div style="display:flex; justify-content:space-between; margin-bottom:4px;"><span>Phí vận chuyển:</span><span>${shippingFee === 0 ? 'Miễn phí' : shippingFee.toLocaleString('vi-VN') + ' ₫'}</span></div>
          ${discount > 0 ? `<div style="display:flex; justify-content:space-between; margin-bottom:4px; color:#16a34a;"><span>Giảm giá${voucherCode ? ` (${escapeHTML(voucherCode)})` : ''}:</span><span>-${discount.toLocaleString('vi-VN')} ₫</span></div>` : ''}
          <div style="display:flex; justify-content:space-between; font-weight:800; color:var(--primary); font-size:16px; border-top:1px dashed #cbd5e1; padding-top:8px; margin-top:6px;">
            <span>TỔNG THANH TOÁN:</span><span>${total.toLocaleString('vi-VN')} ₫</span>
          </div>
        </div>
      </div>
      <div style="margin-top:14px;">
        <div style="font-weight:800; margin-bottom:6px;">Tiến độ</div>
        <ul style="margin:0; padding-left: 18px; color:#475569">${his}</ul>
      </div>
      <div style="margin-top:14px; padding-top:12px; border-top:1px dashed #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <span style="font-size:13px; color:#64748b;">Gặp sự cố với đơn hàng này (giao hỏng, giao chậm, thiếu phụ kiện)?</span>
        <button type="button" onclick="openSupportForOrder('${escapeHTML(order.code || order.id)}')" style="padding:7px 14px; border:1px solid #0284c7; background:#e0f2fe; color:#0369a1; border-radius:8px; cursor:pointer; font-weight:700; font-size:13px;">🛠️ Báo sự cố / Hỗ trợ</button>
      </div>
    </div>`;
}

function customerCancelOrder(orderId) {
  if (!confirm('Bạn chắc chắn muốn hủy đơn này?')) return;
  const res = cancelOrderByCustomer(orderId);
  if (!res.ok) return showToast(res.message || 'Không thể hủy.', 'error');
  showToast('Đã hủy đơn thành công.', 'success');
  showOrders();
}

// Đồng bộ khi mở nhiều tab trên cùng trình duyệt (admin-orders.html <-> index.html#orders)
window.addEventListener('storage', (e) => {
  if (e.key === 'orders' || e.key === 'orderSyncPending') {
    if (location.hash === '#orders') {
      if (window._currentOrderDetailId) viewOrderDetail(window._currentOrderDetailId);
      else showOrders();
    }
  }
});

// Expose
window.getOrders = getOrders;
window.saveOrders = saveOrders;
window.formatStatus = formatStatus;
window.getStatusBadgeHTML = getStatusBadgeHTML;
window.isOrderOwnedByCurrentUser = isOrderOwnedByCurrentUser;
window.adjustProductStock = adjustProductStock;
window.showOrders = showOrders;
window.placeOrder = placeOrder;
window.cancelOrderByCustomer = cancelOrderByCustomer;
window.customerCancelOrder = customerCancelOrder;
window.viewOrderDetail = viewOrderDetail;
