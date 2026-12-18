// ==========================================================
// SUPPORT.ADMIN.JS - QUẢN LÝ YÊU CẦU HỖ TRỢ KHÁCH HÀNG
// ==========================================================

let _selectedTicketId = null;

function _saEsc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function renderAdminSupport() {
    const listEl = document.getElementById('sup-admin-list');
    const statsEl = document.getElementById('admin-support-stats');
    if (!listEl) return;

    const all = (typeof getSupportTickets === 'function' ? getSupportTickets() : [])
        .slice()
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (statsEl) {
        const countOpen = all.filter(t => t.status === 'open').length;
        const countProg = all.filter(t => t.status === 'in_progress').length;
        const countRes = all.filter(t => t.status === 'resolved').length;
        statsEl.innerHTML = `
            <span style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:6px 12px; font-size:13px;">Tổng: <strong>${all.length}</strong></span>
            <span style="background:#eff6ff; border:1px solid #bfdbfe; color:#1d4ed8; border-radius:8px; padding:6px 12px; font-size:13px;">Mới gửi: <strong>${countOpen}</strong></span>
            <span style="background:#fff7ed; border:1px solid #fed7aa; color:#c2410c; border-radius:8px; padding:6px 12px; font-size:13px;">Đang xử lý: <strong>${countProg}</strong></span>
            <span style="background:#f0fdf4; border:1px solid #bbf7d0; color:#15803d; border-radius:8px; padding:6px 12px; font-size:13px;">Đã giải quyết: <strong>${countRes}</strong></span>
        `;
    }

    const q = (document.getElementById('sup-admin-search')?.value || '').trim().toLowerCase();
    const st = document.getElementById('sup-admin-status')?.value || 'all';
    const cat = document.getElementById('sup-admin-category')?.value || 'all';

    const filtered = all.filter(t => {
        if (st !== 'all' && t.status !== st) return false;
        if (cat !== 'all' && t.category !== cat) return false;
        if (q) {
            const hay = `${t.code || ''} ${t.orderCode || ''} ${t.name || ''} ${t.phone || ''} ${t.email || ''} ${t.description || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    if (!filtered.length) {
        listEl.innerHTML = `<div class="admin-hint">Không có yêu cầu hỗ trợ nào phù hợp.</div>`;
        return;
    }

    listEl.innerHTML = filtered.map(t => {
        const active = String(t.id) === String(_selectedTicketId) ? 'active' : '';
        const dateStr = t.createdAt ? new Date(t.createdAt).toLocaleString('vi-VN') : '';
        const urgentTag = t.priority === 'urgent'
            ? `<span style="font-size:11px; font-weight:700; color:#dc2626; background:#fee2e2; padding:1px 6px; border-radius:999px;">Gấp</span>`
            : '';
        return `
            <div class="ticket-row ${active}" onclick="selectSupportTicket('${_saEsc(t.id)}')">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                    <div style="display:flex; align-items:center; gap:6px;">
                        <strong>#${_saEsc(t.code || t.id)}</strong>
                        ${urgentTag}
                    </div>
                    ${typeof getSupportStatusBadgeHTML === 'function' ? getSupportStatusBadgeHTML(t.status) : _saEsc(t.status)}
                </div>
                <div style="font-size:13px; color:#334155; margin-top:4px; font-weight:600;">${_saEsc(t.categoryLabel || getSupportCategoryLabel(t.category))}</div>
                <div style="font-size:12.5px; color:#64748b; margin-top:2px;">
                    ${_saEsc(t.name || '')} • ${_saEsc(t.phone || '')}
                    ${t.orderCode ? ` • Đơn: <strong>${_saEsc(t.orderCode)}</strong>` : ''}
                </div>
                <div style="font-size:11.5px; color:#94a3b8; margin-top:2px;">${_saEsc(dateStr)}</div>
            </div>`;
    }).join('');
}

function selectSupportTicket(ticketId) {
    _selectedTicketId = ticketId;
    renderAdminSupport();
    const detailEl = document.getElementById('sup-admin-detail');
    if (!detailEl) return;

    const ticket = (getSupportTickets() || []).find(t => String(t.id) === String(ticketId));
    if (!ticket) {
        detailEl.innerHTML = `<p class="admin-hint">Không tìm thấy yêu cầu.</p>`;
        return;
    }

    const dateStr = ticket.createdAt ? new Date(ticket.createdAt).toLocaleString('vi-VN') : '';
    const updatedStr = ticket.updatedAt ? new Date(ticket.updatedAt).toLocaleString('vi-VN') : '';
    const evidenceHtml = ticket.evidenceUrl
        ? `<div><strong>Minh chứng:</strong> <a href="${_saEsc(ticket.evidenceUrl)}" target="_blank" rel="noopener" style="color:#0284c7; word-break:break-all;">Mở link ảnh/video</a></div>`
        : '';

    detailEl.innerHTML = `
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; font-size:13.5px; line-height:1.6; margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
                <strong style="font-size:15px;">Phiếu #${_saEsc(ticket.code || ticket.id)}</strong>
                ${getSupportStatusBadgeHTML(ticket.status)}
            </div>
            <div><strong>Loại sự cố:</strong> ${_saEsc(ticket.categoryLabel || getSupportCategoryLabel(ticket.category))}</div>
            <div><strong>Mức ưu tiên:</strong> ${ticket.priority === 'urgent' ? '<span style="color:#dc2626; font-weight:700;">Gấp</span>' : 'Bình thường'}</div>
            <div><strong>Mã đơn hàng:</strong> ${_saEsc(ticket.orderCode || '—')}</div>
            <div><strong>Khách hàng:</strong> ${_saEsc(ticket.name || '—')}</div>
            <div><strong>SĐT:</strong> ${_saEsc(ticket.phone || '—')}</div>
            <div><strong>Email:</strong> ${_saEsc(ticket.email || '—')}</div>
            <div><strong>Gửi lúc:</strong> ${_saEsc(dateStr)}</div>
            ${updatedStr && updatedStr !== dateStr ? `<div><strong>Cập nhật:</strong> ${_saEsc(updatedStr)}</div>` : ''}
            ${evidenceHtml}
        </div>
        <div style="margin-bottom:12px;">
            <div style="font-weight:700; font-size:13px; margin-bottom:4px;">Nội dung khách gửi:</div>
            <div style="background:#fff; border:1px solid #cbd5e1; border-radius:8px; padding:10px; font-size:13.5px; white-space:pre-line;">${_saEsc(ticket.description)}</div>
        </div>
        <div class="form-group" style="margin-bottom:10px;">
            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:4px;">Cập nhật trạng thái</label>
            <select id="sa-status" style="width:100%; padding:9px; border:1px solid #cbd5e1; border-radius:8px;">
                <option value="open" ${ticket.status === 'open' ? 'selected' : ''}>Mới gửi</option>
                <option value="in_progress" ${ticket.status === 'in_progress' ? 'selected' : ''}>Đang xử lý</option>
                <option value="resolved" ${ticket.status === 'resolved' ? 'selected' : ''}>Đã giải quyết</option>
                <option value="closed" ${ticket.status === 'closed' ? 'selected' : ''}>Đã đóng</option>
            </select>
        </div>
        <div class="form-group" style="margin-bottom:12px;">
            <label style="display:block; font-weight:700; font-size:13px; margin-bottom:4px;">Phản hồi gửi khách hàng</label>
            <textarea id="sa-reply" rows="4" placeholder="Nhập hướng xử lý (VD: shop đã gửi lại hộp/mô hình mới, mã vận đơn...)" style="width:100%; padding:9px; border:1px solid #cbd5e1; border-radius:8px; resize:vertical;">${_saEsc(ticket.adminReply || '')}</textarea>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" onclick="saveSupportTicketResponse('${_saEsc(ticket.id)}')" class="btn-submit" style="flex:1; background:#16a34a;">💾 Lưu phản hồi &amp; trạng thái</button>
            <button type="button" onclick="removeSupportTicket('${_saEsc(ticket.id)}')" style="padding:10px 14px; border:1px solid #ef4444; background:#fff; color:#dc2626; border-radius:8px; cursor:pointer; font-weight:700;">🗑️ Xóa</button>
        </div>
    `;
}

function saveSupportTicketResponse(ticketId) {
    const tickets = getSupportTickets();
    const idx = tickets.findIndex(t => String(t.id) === String(ticketId));
    if (idx === -1) return;

    const status = document.getElementById('sa-status')?.value || tickets[idx].status;
    const adminReply = (document.getElementById('sa-reply')?.value || '').trim();
    const now = Date.now();

    tickets[idx] = { ...tickets[idx], status, adminReply, updatedAt: now };
    saveSupportTickets(tickets);

    if (window.FirestoreSync?.updateSupportTicket) {
        window.FirestoreSync.updateSupportTicket(ticketId, { status, adminReply, updatedAt: now });
    }
    if (typeof showToast === 'function') showToast('Đã lưu phản hồi hỗ trợ!', 'success');
    selectSupportTicket(ticketId);
}

function removeSupportTicket(ticketId) {
    if (!confirm('Bạn chắc chắn muốn xóa yêu cầu hỗ trợ này?')) return;
    const tickets = getSupportTickets().filter(t => String(t.id) !== String(ticketId));
    saveSupportTickets(tickets);
    if (window.FirestoreSync?.deleteSupportTicket) {
        window.FirestoreSync.deleteSupportTicket(ticketId);
    }
    _selectedTicketId = null;
    const detailEl = document.getElementById('sup-admin-detail');
    if (detailEl) detailEl.innerHTML = `<p class="admin-hint">Đã xóa yêu cầu.</p>`;
    renderAdminSupport();
    if (typeof showToast === 'function') showToast('Đã xóa yêu cầu hỗ trợ.', 'success');
}

window.renderAdminSupport = renderAdminSupport;
window.selectSupportTicket = selectSupportTicket;
window.saveSupportTicketResponse = saveSupportTicketResponse;
window.removeSupportTicket = removeSupportTicket;

document.addEventListener('DOMContentLoaded', renderAdminSupport);
window.addEventListener('storage', (e) => {
    if (e.key === 'supportTickets') renderAdminSupport();
});
