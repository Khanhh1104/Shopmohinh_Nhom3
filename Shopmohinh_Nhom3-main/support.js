// ==========================================================
// SUPPORT.JS - HỖ TRỢ KHÁCH HÀNG / BÁO CÁO SỰ CỐ ĐƠN HÀNG
// ==========================================================

const SUPPORT_STORAGE_KEY = 'supportTickets';

const SUPPORT_CATEGORIES = [
    { value: 'damaged', label: 'Giao hàng bị hỏng / móp hộp' },
    { value: 'delayed', label: 'Giao hàng chậm trễ' },
    { value: 'missing_wrong', label: 'Thiếu / sai phụ kiện hoặc sản phẩm' },
    { value: 'return_refund', label: 'Yêu cầu đổi trả / hoàn tiền' },
    { value: 'payment', label: 'Hỗ trợ thanh toán / chuyển khoản' },
    { value: 'other', label: 'Vấn đề khác' },
];

const SUPPORT_STATUS_MAP = {
    open: { label: 'Mới gửi', bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
    in_progress: { label: 'Đang xử lý', bg: '#fff7ed', color: '#c2410c', border: '#fed7aa' },
    resolved: { label: 'Đã giải quyết', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' },
    closed: { label: 'Đã đóng', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

function _supEsc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getSupportCategoryLabel(val) {
    const found = SUPPORT_CATEGORIES.find(c => c.value === val);
    return found ? found.label : (val || 'Vấn đề khác');
}

function getSupportStatusBadgeHTML(status) {
    const st = SUPPORT_STATUS_MAP[status] || SUPPORT_STATUS_MAP.open;
    return `<span style="display:inline-block; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:700; background:${st.bg}; color:${st.color}; border:1px solid ${st.border};">${_supEsc(st.label)}</span>`;
}

function getSupportTickets() {
    try {
        const raw = localStorage.getItem(SUPPORT_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function saveSupportTickets(tickets) {
    try {
        localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(Array.isArray(tickets) ? tickets : []));
    } catch (err) {
        console.warn('[Support] saveSupportTickets error:', err);
    }
}

function getMySupportTickets() {
    const all = getSupportTickets();
    const user = window.AppState?.currentUser;
    const uid = window.FirestoreSync?.getCurrentUid?.() || user?.uid || null;
    const username = String(user?.username || user?.email || '').trim().toLowerCase();

    if (user && (user.role === 'admin' || username === 'admin@gmail.com')) {
        return all.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    if (uid || username) {
        return all.filter(t => {
            if (uid && t.userId && String(t.userId) === String(uid)) return true;
            if (username && String(t.email || '').trim().toLowerCase() === username) return true;
            if (username && String(t.username || '').trim().toLowerCase() === username) return true;
            return false;
        }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    // Khách chưa đăng nhập chỉ xem các yêu cầu khách vãng lai tạo trên trình duyệt này
    return all.filter(t => !t.userId && !t.username).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function openSupportForOrder(orderCode) {
    window._supportPrefillOrder = String(orderCode || '').trim();
    location.hash = '#support';
    if (typeof render === 'function') render();
}

function _parseSupportOrderPrefill() {
    if (window._supportPrefillOrder) {
        const val = window._supportPrefillOrder;
        window._supportPrefillOrder = '';
        return val;
    }
    const h = String(location.hash || '');
    const m = h.match(/[?&]order=([^&]+)/i);
    return m ? decodeURIComponent(m[1]) : '';
}

function _getMyOrderOptionsHTML(selectedCode) {
    if (typeof getOrders !== 'function' || typeof isOrderOwnedByCurrentUser !== 'function') return '';
    const orders = (getOrders() || []).filter(isOrderOwnedByCurrentUser);
    if (!orders.length) return '';
    const opts = orders.slice(0, 20).map(o => {
        const code = String(o.code || o.id || '');
        const sel = selectedCode && code === selectedCode ? 'selected' : '';
        const dateStr = o.createdAt ? new Date(o.createdAt).toLocaleDateString('vi-VN') : '';
        return `<option value="${_supEsc(code)}" ${sel}>${_supEsc(code)} (${dateStr})</option>`;
    }).join('');
    return `
        <select id="sup-order-select" onchange="const inp=document.getElementById('sup-order-code'); if(inp && this.value) inp.value=this.value;" style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; margin-bottom:8px; font-size:13.5px; background:#fff;">
            <option value="">-- Chọn nhanh đơn hàng của bạn (không bắt buộc) --</option>
            ${opts}
        </select>`;
}

function submitSupportTicket(event) {
    if (event) event.preventDefault();

    const category = document.getElementById('sup-category')?.value || 'other';
    const priority = document.getElementById('sup-priority')?.value || 'normal';
    const orderCode = (document.getElementById('sup-order-code')?.value || '').trim();
    const name = (document.getElementById('sup-name')?.value || '').trim();
    const phone = (document.getElementById('sup-phone')?.value || '').trim();
    const email = (document.getElementById('sup-email')?.value || '').trim();
    const description = (document.getElementById('sup-desc')?.value || '').trim();
    const evidenceUrl = (document.getElementById('sup-evidence')?.value || '').trim();

    if (!name || !phone || !description) {
        if (typeof showToast === 'function') showToast('Vui lòng nhập Họ tên, Số điện thoại và Mô tả vấn đề!', 'error');
        return false;
    }
    if (phone.replace(/\D/g, '').length < 9) {
        if (typeof showToast === 'function') showToast('Số điện thoại không hợp lệ!', 'error');
        return false;
    }
    if (description.length < 10) {
        if (typeof showToast === 'function') showToast('Vui lòng mô tả chi tiết ít nhất 10 ký tự để shop hỗ trợ nhanh hơn.', 'error');
        return false;
    }

    const user = window.AppState?.currentUser;
    const uid = window.FirestoreSync?.getCurrentUid?.() || user?.uid || null;
    const now = Date.now();
    const ticket = {
        id: now,
        code: `HT${String(now).slice(-6)}`,
        userId: uid,
        username: user?.username || null,
        category,
        categoryLabel: getSupportCategoryLabel(category),
        priority,
        orderCode,
        name,
        phone,
        email: email || user?.username || '',
        description,
        evidenceUrl,
        status: 'open',
        adminReply: '',
        createdAt: now,
        updatedAt: now,
    };

    const tickets = getSupportTickets();
    tickets.unshift(ticket);
    saveSupportTickets(tickets);

    if (window.FirestoreSync?.saveSupportTicket && uid) {
        window.FirestoreSync.saveSupportTicket(ticket);
    }

    if (typeof showToast === 'function') {
        showToast(`Đã gửi yêu cầu hỗ trợ! Mã phiếu: ${ticket.code}`, 'success');
    }
    showSupportPage();
    return false;
}

function showSupportPage() {
    const productList = document.getElementById('product-list');
    const pagination = document.getElementById('pagination');
    const toolbar = document.getElementById('toolbar');
    const banner = document.getElementById('home-banner');
    if (pagination) pagination.innerHTML = '';
    if (toolbar) toolbar.style.display = 'none';
    if (banner) banner.style.display = 'none';
    if (!productList) return;

    const user = window.AppState?.currentUser;
    const prefillOrder = _parseSupportOrderPrefill();
    const myTickets = getMySupportTickets();

    const categoryOpts = SUPPORT_CATEGORIES.map(c =>
        `<option value="${_supEsc(c.value)}">${_supEsc(c.label)}</option>`
    ).join('');

    const ticketListHtml = myTickets.length
        ? myTickets.map(t => {
            const dateStr = t.createdAt ? new Date(t.createdAt).toLocaleString('vi-VN') : '';
            const priorityBadge = t.priority === 'urgent'
                ? `<span style="font-size:11.5px; font-weight:700; color:#dc2626; background:#fee2e2; padding:2px 8px; border-radius:999px;">Gấp</span>`
                : '';
            const evidenceHtml = t.evidenceUrl
                ? `<div style="margin-top:6px; font-size:13px;"><strong>Ảnh/Video:</strong> <a href="${_supEsc(t.evidenceUrl)}" target="_blank" rel="noopener" style="color:var(--primary); word-break:break-all;">Xem minh chứng</a></div>`
                : '';
            const replyHtml = t.adminReply
                ? `<div style="margin-top:10px; padding:10px 12px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; font-size:13.5px; color:#14532d;">
                       <div style="font-weight:800; margin-bottom:3px;">💬 Phản hồi từ Gundam Store:</div>
                       <div style="white-space:pre-line;">${_supEsc(t.adminReply)}</div>
                   </div>`
                : `<div style="margin-top:8px; font-size:12.5px; color:#64748b; font-style:italic;">Shop đã tiếp nhận và sẽ phản hồi sớm nhất.</div>`;
            return `
                <div style="border:1px solid #e2e8f0; border-radius:10px; padding:14px; background:#fff; margin-bottom:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <strong style="color:#0f172a; font-size:14.5px;">#${_supEsc(t.code || t.id)}</strong>
                            <span style="font-size:12.5px; color:#475569;">• ${_supEsc(t.categoryLabel || getSupportCategoryLabel(t.category))}</span>
                            ${priorityBadge}
                        </div>
                        ${getSupportStatusBadgeHTML(t.status)}
                    </div>
                    <div style="font-size:12.5px; color:#64748b; margin-bottom:6px;">
                        Gửi lúc: ${_supEsc(dateStr)}
                        ${t.orderCode ? ` • Mã đơn: <strong style="color:#0f172a;">${_supEsc(t.orderCode)}</strong>` : ''}
                    </div>
                    <div style="font-size:13.5px; color:#1e293b; white-space:pre-line; background:#f8fafc; padding:10px 12px; border-radius:8px; border:1px solid #f1f5f9;">${_supEsc(t.description)}</div>
                    ${evidenceHtml}
                    ${replyHtml}
                </div>`;
        }).join('')
        : `<div style="text-align:center; padding:28px 16px; color:#64748b; background:#f8fafc; border-radius:10px; border:1px dashed #cbd5e1;">
               Bạn chưa gửi yêu cầu hỗ trợ nào.
           </div>`;

    productList.innerHTML = `
        <div style="grid-column: 1 / -1; max-width: 1120px; width:100%; margin: 0 auto;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:18px; background:rgba(255,255,255,0.95); backdrop-filter:blur(8px); padding:16px 20px; border-radius:12px; border:1px solid rgba(255,255,255,0.6); box-shadow:0 6px 20px rgba(0,0,0,0.18);">
                <div>
                    <h2 style="margin:0; color:#0f172a; font-size:22px; font-weight:800;">🛠️ Trung tâm Hỗ trợ Khách hàng</h2>
                    <p style="margin:4px 0 0; color:#475569; font-size:13.5px;">Báo cáo đơn hàng bị hỏng, giao chậm trễ, thiếu phụ kiện hoặc yêu cầu đổi trả.</p>
                </div>
                <button type="button" onclick="location.hash=''; render();" style="padding:8px 14px; border:1px solid #cbd5e1; background:#f8fafc; color:#0f172a; border-radius:8px; cursor:pointer; font-weight:700;">⬅ Tiếp tục mua sắm</button>
            </div>

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:12px; margin-bottom:18px;">
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:14px;">
                    <div style="font-weight:800; margin-bottom:4px;">📦 Hàng bị hỏng / móp hộp</div>
                    <div style="font-size:13px; color:#475569; line-height:1.5;">Quay video khi mở hộp (unbox) và gửi kèm ảnh để shop đổi mới hoặc hỗ trợ nhanh.</div>
                </div>
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:14px;">
                    <div style="font-weight:800; margin-bottom:4px;">🚚 Giao hàng chậm trễ</div>
                    <div style="font-size:13px; color:#475569; line-height:1.5;">Cung cấp mã đơn hàng để shop kiểm tra với đơn vị vận chuyển và cập nhật lịch giao.</div>
                </div>
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:14px;">
                    <div style="font-weight:800; margin-bottom:4px;">⏱️ Thời gian phản hồi</div>
                    <div style="font-size:13px; color:#475569; line-height:1.5;">Thường trong vòng 2–4 giờ làm việc. Sự cố <strong>Gấp</strong> sẽ được ưu tiên xử lý trước.</div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:18px; align-items:start;">
                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:18px; box-shadow:0 2px 10px rgba(0,0,0,0.03);">
                    <h3 style="margin:0 0 12px; font-size:17px; color:#0f172a;">Gửi yêu cầu hỗ trợ</h3>
                    <form onsubmit="return submitSupportTicket(event)">
                        <div class="form-group" style="margin-bottom:12px;">
                            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Loại sự cố *</label>
                            <select id="sup-category" style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                                ${categoryOpts}
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom:12px;">
                            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Mức độ ưu tiên</label>
                            <select id="sup-priority" style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                                <option value="normal">Bình thường</option>
                                <option value="urgent">Gấp (giao hỏng, cần xử lý ngay)</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom:12px;">
                            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Mã đơn hàng (nếu có)</label>
                            ${_getMyOrderOptionsHTML(prefillOrder)}
                            <input type="text" id="sup-order-code" value="${_supEsc(prefillOrder)}" placeholder="VD: OD12345678" style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px;">
                            <div>
                                <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Họ tên *</label>
                                <input type="text" id="sup-name" value="${_supEsc(user?.fullname || '')}" placeholder="Nguyễn Văn A" required style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                            </div>
                            <div>
                                <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Số điện thoại *</label>
                                <input type="tel" id="sup-phone" value="${_supEsc(user?.phone || '')}" placeholder="09xxxxxxxx" required style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                            </div>
                        </div>
                        <div class="form-group" style="margin-bottom:12px;">
                            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Email liên hệ</label>
                            <input type="email" id="sup-email" value="${_supEsc(user?.username || '')}" placeholder="email@example.com" style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                        </div>
                        <div class="form-group" style="margin-bottom:12px;">
                            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Mô tả chi tiết *</label>
                            <textarea id="sup-desc" rows="4" required placeholder="Mô tả tình trạng hộp/mô hình, ngày giao dự kiến, vấn đề gặp phải..." style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px; resize:vertical;"></textarea>
                        </div>
                        <div class="form-group" style="margin-bottom:14px;">
                            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:5px;">Link ảnh / video minh chứng (tùy chọn)</label>
                            <input type="url" id="sup-evidence" placeholder="https://drive.google.com/... hoặc link ảnh" style="width:100%; padding:10px; border:1px solid #cbd5e1; border-radius:8px; font-size:14px;">
                        </div>
                        <button type="submit" class="btn-submit" style="width:100%; padding:12px; font-size:15px;">📨 Gửi yêu cầu hỗ trợ</button>
                    </form>
                </div>

                <div style="background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:18px; box-shadow:0 2px 10px rgba(0,0,0,0.03);">
                    <h3 style="margin:0 0 12px; font-size:17px; color:#0f172a;">Yêu cầu đã gửi (${myTickets.length})</h3>
                    ${ticketListHtml}
                </div>
            </div>
        </div>`;
}

window.getSupportTickets = getSupportTickets;
window.saveSupportTickets = saveSupportTickets;
window.getSupportCategoryLabel = getSupportCategoryLabel;
window.getSupportStatusBadgeHTML = getSupportStatusBadgeHTML;
window.showSupportPage = showSupportPage;
window.submitSupportTicket = submitSupportTicket;
window.openSupportForOrder = openSupportForOrder;
