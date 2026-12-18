// ==========================================
// 1. QUẢN LÝ SẢN PHẨM
// ==========================================
function _adminEsc(str) {
    if (typeof escapeHTML === 'function') return escapeHTML(String(str ?? ''));
    return String(str ?? '').replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag] || tag));
}

function saveProduct() {
    const nameEl = document.getElementById('name');
    const priceEl = document.getElementById('price');
    const editIdxEl = document.getElementById('editIndex');
    if (!nameEl || !priceEl || !editIdxEl) return;

    const nameInput = nameEl.value.trim();
    const priceInput = parseInt(priceEl.value, 10);

    if (!nameInput || isNaN(priceInput) || priceInput < 0) {
        return showToast('Vui lòng nhập Tên và Giá bán hợp lệ (>= 0)!', 'error');
    }

    const idxRaw = editIdxEl.value;
    const editIdx = idxRaw === '' ? -1 : parseInt(idxRaw, 10);
    if (idxRaw !== '' && (isNaN(editIdx) || editIdx < 0 || editIdx >= AppState.products.length)) {
        return showToast('Sản phẩm đang chỉnh sửa không tồn tại!', 'error');
    }

    const originalPriceVal = Math.max(0, parseInt(document.getElementById('originalPrice')?.value, 10) || 0);
    const stockVal = Math.max(0, parseInt(document.getElementById('stock')?.value, 10) || 0);
    const newP = {
        id: editIdx === -1 ? Date.now() : AppState.products[editIdx].id,
        name: nameInput,
        category: document.getElementById('cat')?.value || 'HG',
        price: priceInput,
        originalPrice: originalPriceVal,
        stock: stockVal,
        status: document.getElementById('status')?.value || 'available',
        images: (document.getElementById('images')?.value || '').split('\n').map(x => x.trim()).filter(Boolean),
        video: (document.getElementById('video')?.value || '').trim(),
        desc: (document.getElementById('desc')?.value || '').trim()
    };

    if (editIdx === -1) {
        AppState.products.push(newP);
        showToast('Đã thêm sản phẩm mới!', 'success');
    } else {
        AppState.products[editIdx] = newP;
        showToast('Đã cập nhật sản phẩm!', 'success');
    }

    localStorage.setItem('products', JSON.stringify(AppState.products));
    if (window.FirestoreSync?.saveProduct) {
        window.FirestoreSync.saveProduct(newP);
    }
    clearAdminForm();
    if (typeof render === 'function') render();
    if (typeof window.updateStockAlertBadge === 'function') window.updateStockAlertBadge();
    renderAdmin();
}

function clearAdminForm() {
    const ids = ['editIndex', 'name', 'price', 'originalPrice', 'stock', 'images', 'video', 'desc'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const catEl = document.getElementById('cat');
    if (catEl) catEl.value = 'HG';
    const statusEl = document.getElementById('status');
    if (statusEl) statusEl.value = 'available';
}

function renderAdmin() {
    const listEl = document.getElementById('admin-list');
    if (!listEl) return;

    const inDarkSidebar = Boolean(listEl.closest('#admin-config-toolbar'));
    const cardBg = inDarkSidebar ? 'rgba(255,255,255,0.05)' : '#f8fafc';
    const cardHover = inDarkSidebar ? 'rgba(255,255,255,0.08)' : '#f1f5f9';
    const cardBorder = inDarkSidebar ? 'rgba(255,255,255,0.1)' : '#e2e8f0';
    const titleColor = inDarkSidebar ? '#fff' : '#0f172a';
    const metaColor = inDarkSidebar ? 'rgba(255,255,255,0.6)' : '#64748b';

    if (!Array.isArray(AppState.products) || AppState.products.length === 0) {
        listEl.innerHTML = `<p style="text-align:center; color:${metaColor}; padding:20px;">Chưa có sản phẩm nào.</p>`;
        return;
    }

    const qRaw = (document.getElementById('admin-prod-search')?.value || '').trim().toLowerCase();
    const catFilter = document.getElementById('admin-prod-cat')?.value || 'all';
    const filteredList = AppState.products
        .map((p, i) => ({ p, i }))
        .filter(({ p }) => {
            const matchCat = catFilter === 'all' || p.category === catFilter;
            const matchQ = !qRaw || String(p.name || '').toLowerCase().includes(qRaw) || String(p.category || '').toLowerCase().includes(qRaw);
            return matchCat && matchQ;
        });

    if (filteredList.length === 0) {
        listEl.innerHTML = `<p style="text-align:center; color:${metaColor}; padding:20px;">Không tìm thấy sản phẩm phù hợp.</p>`;
        return;
    }

    let html = `<div style="font-size:12.5px; color:${metaColor}; margin-top:8px;">Hiển thị <strong>${filteredList.length}</strong> / ${AppState.products.length} sản phẩm</div>`;
    html += '<div style="display: flex; flex-direction: column; gap: 12px; margin-top: 10px;">';
    filteredList.forEach(({ p, i }) => {
        const mainImg = Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : 'https://placehold.co/50x50?text=No+Img';
        const price = Number(p.price || 0);
        const stock = Number(p.stock || 0);
        const statusLabel = p.status === 'preorder' ? 'Đặt trước' : `Kho: ${stock}`;
        html += `
        <div style="background: ${cardBg}; padding: 12px; border-radius: 12px; display: flex; align-items: center; gap: 12px; border: 1px solid ${cardBorder}; transition: 0.2s;" onmouseover="this.style.background='${cardHover}'" onmouseout="this.style.background='${cardBg}'">
            <img src="${_adminEsc(mainImg)}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 8px;">
            <div style="flex: 1; min-width: 0;">
                <div style="font-weight: 600; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: ${titleColor};">${_adminEsc(p.name)}</div>
                <div style="font-size: 12px; color: ${metaColor};">${_adminEsc(p.category)} | ${statusLabel}</div>
            </div>
            <div style="text-align: right;">
                <div style="font-weight: 700; color: var(--primary); font-size: 14px; margin-bottom: 4px;">${price.toLocaleString('vi-VN')}₫</div>
                <div style="display: flex; gap: 6px; justify-content: flex-end;">
                    <button onclick="duplicateProduct(${i})" style="width: 32px; height: 32px; border-radius: 8px; border: none; background: #0284c7; color: white; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 14px;" title="Nhân bản">⧉</button>
                    <button onclick="edit(${i})" style="width: 32px; height: 32px; border-radius: 8px; border: none; background: #f59e0b; color: white; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 14px;" title="Sửa">✎</button>
                    <button onclick="del(${i})" style="width: 32px; height: 32px; border-radius: 8px; border: none; background: #ef4444; color: white; cursor: pointer; display: flex; align-items: center; justify-content: center; font-size: 14px;" title="Xóa">🗑</button>
                </div>
            </div>
        </div>`;
    });
    html += '</div>';
    listEl.innerHTML = html;
}

function edit(i) {
    const p = AppState.products[i];
    if (!p) return;
    if (document.getElementById('editIndex')) document.getElementById('editIndex').value = i;
    if (document.getElementById('name')) document.getElementById('name').value = p.name || '';
    if (document.getElementById('cat')) document.getElementById('cat').value = p.category || 'HG';
    if (document.getElementById('price')) document.getElementById('price').value = p.price ?? '';
    if (document.getElementById('originalPrice')) document.getElementById('originalPrice').value = p.originalPrice || '';
    if (document.getElementById('stock')) document.getElementById('stock').value = p.stock || 0;
    if (document.getElementById('status')) document.getElementById('status').value = p.status || 'available';
    if (document.getElementById('images')) document.getElementById('images').value = Array.isArray(p.images) ? p.images.join('\n') : (p.image || p.images || '');
    if (document.getElementById('video')) document.getElementById('video').value = p.video || '';
    if (document.getElementById('desc')) document.getElementById('desc').value = p.desc || '';

    const tabContent = document.getElementById('admin-tab-products');
    if (tabContent && tabContent.parentElement) {
        tabContent.parentElement.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
        document.getElementById('admin-panel')?.scrollIntoView({ behavior: 'smooth' });
    }
    document.getElementById('name')?.focus();
}

function del(i) {
    const target = AppState.products[i];
    if (!target) return;
    if (confirm(`Bạn có chắc chắn muốn xóa "${target.name}" không?`)) {
        AppState.products.splice(i, 1);
        localStorage.setItem('products', JSON.stringify(AppState.products));
        if (window.FirestoreSync?.deleteProduct) {
            window.FirestoreSync.deleteProduct(target.id);
        }
        const editIdxEl = document.getElementById('editIndex');
        if (editIdxEl && editIdxEl.value !== '' && parseInt(editIdxEl.value, 10) >= i) {
            clearAdminForm();
        }
        showToast('Đã xóa sản phẩm!', 'success');
        if (typeof render === 'function') render();
        if (typeof window.updateStockAlertBadge === 'function') window.updateStockAlertBadge();
        renderAdmin();
    }
}

// ==========================================
// 2. CẤU HÌNH GIAO DIỆN & NGÂN HÀNG
// ==========================================
function saveSiteConfig() {
    const colorEl = document.getElementById('cfg-color');
    const bgEl = document.getElementById('cfg-bg');
    const bannersEl = document.getElementById('cfg-banners');
    if (!colorEl || !bgEl || !bannersEl) return;

    AppState.siteConfig.primaryColor = colorEl.value || '#0082e6';
    AppState.siteConfig.bgStyle = bgEl.value.trim();
    AppState.siteConfig.banners = bannersEl.value.split('\n').map(x => x.trim()).filter(Boolean);

    localStorage.setItem('siteConfig', JSON.stringify(AppState.siteConfig));
    if (window.FirestoreSync?.saveSiteConfig) {
        window.FirestoreSync.saveSiteConfig(AppState.siteConfig);
    }
    showToast('Đã lưu giao diện thành công!', 'success');

    if (typeof applySiteConfig === 'function') applySiteConfig();
}

function saveBankConfig() {
    const nameEl = document.getElementById('cfg-bank-name');
    const codeEl = document.getElementById('cfg-bank-code');
    const numEl = document.getElementById('cfg-bank-num');
    const ownerEl = document.getElementById('cfg-bank-owner');
    const qrEl = document.getElementById('cfg-bank-qr');
    if (!nameEl || !numEl || !ownerEl || !qrEl) {
        return showToast('Không tìm thấy biểu mẫu cấu hình ngân hàng!', 'error');
    }

    const name = nameEl.value.trim();
    const num = numEl.value.trim().replace(/\s+/g, '');
    const owner = ownerEl.value.trim();
    const code = (codeEl?.value.trim() || 'ICB').toUpperCase();
    const qrInput = qrEl.value.trim();
    const autoQr = num ? `https://img.vietqr.io/image/${encodeURIComponent(code)}-${encodeURIComponent(num)}-compact2.svg` : '';

    AppState.bankInfo = {
        name,
        code,
        bin: code === 'ICB' ? '970415' : (AppState.bankInfo?.code === code ? (AppState.bankInfo?.bin || '') : ''),
        num,
        owner,
        template: 'compact2',
        qr: qrInput || autoQr
    };
    localStorage.setItem('bankInfo', JSON.stringify(AppState.bankInfo));
    localStorage.setItem('bankInfoVersion', 'v2-icb');
    if (window.FirestoreSync?.saveBankConfig) {
        window.FirestoreSync.saveBankConfig(AppState.bankInfo);
    }
    showToast('Đã lưu thông tin ngân hàng!', 'success');
}

function initAdminForms() {
    if (document.getElementById('cfg-color') && AppState.siteConfig) {
        document.getElementById('cfg-color').value = AppState.siteConfig.primaryColor || '#e3001b';
        if (document.getElementById('cfg-bg')) document.getElementById('cfg-bg').value = AppState.siteConfig.bgStyle || '';
        if (document.getElementById('cfg-banners')) document.getElementById('cfg-banners').value = (AppState.siteConfig.banners || []).join('\n');
    }

    const bankArea = document.getElementById('bank-config-area');
    if (bankArea && AppState.bankInfo) {
        bankArea.innerHTML = `
            <h3>Cấu hình Chuyển khoản</h3>
            <div class="form-group"><label>Tên Ngân hàng</label><input id="cfg-bank-name" value="${_adminEsc(AppState.bankInfo.name || '')}"></div>
            <div class="form-group"><label>Mã ngân hàng VietQR (VD: ICB, MB, VCB)</label><input id="cfg-bank-code" value="${_adminEsc(AppState.bankInfo.code || 'ICB')}"></div>
            <div class="form-group"><label>Số tài khoản</label><input id="cfg-bank-num" value="${_adminEsc(AppState.bankInfo.num || '')}"></div>
            <div class="form-group"><label>Chủ tài khoản</label><input id="cfg-bank-owner" value="${_adminEsc(AppState.bankInfo.owner || '')}"></div>
            <div class="form-group"><label>Link QR Code (để trống sẽ tự tạo)</label><input id="cfg-bank-qr" value="${_adminEsc(AppState.bankInfo.qr || '')}"></div>
            <button onclick="saveBankConfig()" class="btn-submit" style="background:#2563eb;">Lưu Cấu Hình Bank</button>
        `;
    } else if (AppState.bankInfo) {
        if (document.getElementById('cfg-bank-name')) document.getElementById('cfg-bank-name').value = AppState.bankInfo.name || '';
        if (document.getElementById('cfg-bank-code')) document.getElementById('cfg-bank-code').value = AppState.bankInfo.code || 'ICB';
        if (document.getElementById('cfg-bank-num')) document.getElementById('cfg-bank-num').value = AppState.bankInfo.num || '';
        if (document.getElementById('cfg-bank-owner')) document.getElementById('cfg-bank-owner').value = AppState.bankInfo.owner || '';
        if (document.getElementById('cfg-bank-qr')) document.getElementById('cfg-bank-qr').value = AppState.bankInfo.qr || '';
    }

    if (document.getElementById('admin-list')) {
        renderAdmin();
    }
}

document.addEventListener("DOMContentLoaded", initAdminForms);

// Expose cho firestore-sync.js
window.renderAdmin = renderAdmin;
window.initAdminForms = initAdminForms;

function duplicateProduct(i) {
    const p = AppState.products[i];
    if (!p) return;
    const copy = JSON.parse(JSON.stringify(p));
    copy.id = Date.now();
    copy.name = `${p.name} (Bản sao)`;
    AppState.products.unshift(copy);
    localStorage.setItem('products', JSON.stringify(AppState.products));
    if (window.FirestoreSync?.saveProduct) window.FirestoreSync.saveProduct(copy);
    showToast(`Đã nhân bản "${p.name}"!`, 'success');
    renderAdmin();
}
window.duplicateProduct = duplicateProduct;
