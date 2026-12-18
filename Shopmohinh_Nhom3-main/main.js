
// ==========================================================
// TIỆN ÍCH v10: Tìm kiếm không dấu, Wishlist, Đánh giá, Bảng thông số
// ==========================================================
function removeVietnameseTones(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
}

function getWishlist() {
    try { return JSON.parse(localStorage.getItem('wishlist')) || []; } catch { return []; }
}

function saveWishlist(list) {
    localStorage.setItem('wishlist', JSON.stringify(list));
    updateWishlistCount();
}

function updateWishlistCount() {
    const el = document.getElementById('wishlist-count');
    if (el) el.textContent = String(getWishlist().length);
}

function toggleWishlist(productId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const idStr = String(productId);
    let list = getWishlist().map(String);
    if (list.includes(idStr)) {
        list = list.filter(x => x !== idStr);
        showToast('Đã xóa khỏi danh sách yêu thích.', 'info');
    } else {
        list.push(idStr);
        showToast('Đã thêm vào danh sách yêu thích! ❤️', 'success');
    }
    saveWishlist(list);
    if (location.hash === '#wishlist') showWishlist();
    else render();
}

function showWishlist(element) {
    if (element) {
        document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
        element.classList.add('active');
    }
    location.hash = '#wishlist';
    renderWishlistPage();
}

function renderWishlistPage() {
    document.getElementById('product-list')?.classList.add('hidden');
    document.getElementById('pagination')?.classList.add('hidden');
    document.getElementById('intro-panel')?.classList.add('hidden');
    if (document.getElementById('home-banner')) document.getElementById('home-banner').style.display = 'none';
    if (document.getElementById('toolbar')) document.getElementById('toolbar').style.display = 'none';

    const wishIds = getWishlist().map(String);
    const items = (AppState.products || []).filter(p => wishIds.includes(String(p.id)));
    const detail = document.getElementById('detail');
    if (!detail) return;

    if (items.length === 0) {
        detail.innerHTML = `<div class="card" style="padding:40px; text-align:center; max-width:700px; margin:0 auto;">
            <h2>❤️ Danh sách yêu thích trống</h2>
            <p style="color:#64748b;">Nhấn vào biểu tượng trái tim trên sản phẩm để lưu lại mẫu Gundam bạn thích.</p>
            <button class="btn-submit" style="width:auto; padding:10px 20px; margin-top:15px;" onclick="location.hash=''">Khám phá ngay</button>
        </div>`;
        return;
    }

    let html = `<div style="max-width:1100px; margin:0 auto;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; flex-wrap:wrap; gap:10px;">
            <h2 style="margin:0;">❤️ Sản phẩm yêu thích (${items.length})</h2>
            <button class="btn-submit" style="width:auto; padding:8px 16px; background:#64748b;" onclick="location.hash=''">⬅ Quay lại mua sắm</button>
        </div>
        <div class="grid">`;
    items.forEach(p => {
        const safeName = escapeHTML(p.name || '');
        const price = Number(p.price) || 0;
        const mainImg = escapeHTML(Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : 'https://placehold.co/300x300?text=No+Img');
        html += `<div class="card" style="position:relative;">
            <button onclick="toggleWishlist(${p.id}, event)" title="Bỏ yêu thích" style="position:absolute; top:10px; right:10px; z-index:4; width:34px; height:34px; border-radius:50%; border:none; background:rgba(255,255,255,0.92); color:#ef4444; font-size:17px; cursor:pointer; box-shadow:0 2px 6px rgba(0,0,0,0.15);">♥</button>
            <a href="#product-${p.id}"><img src="${mainImg}" alt="${safeName}"></a>
            <div class="card-content">
                <h3 style="font-size:15px; margin-bottom:8px;"><a href="#product-${p.id}" style="color:var(--dark); text-decoration:none">${safeName}</a></h3>
                <span class="price">${price.toLocaleString('vi-VN')} ₫</span>
                <div class="card-actions" style="margin-top:10px;"><button onclick="addToCart(${p.id})">THÊM VÀO GIỎ</button></div>
            </div>
        </div>`;
    });
    html += `</div></div>`;
    detail.innerHTML = html;
}


function toggleFilterPopover(event) {
    if (event) event.stopPropagation();
    const pop = document.getElementById('filter-popover');
    const btn = document.getElementById('filter-toggle-btn');
    if (!pop) return;
    const isHidden = pop.classList.toggle('hidden');
    if (btn) btn.setAttribute('aria-expanded', String(!isHidden));
}

function closeFilterPopover() {
    const pop = document.getElementById('filter-popover');
    const btn = document.getElementById('filter-toggle-btn');
    if (pop) pop.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', (e) => {
    const wrap = document.getElementById('filter-dropdown-wrap');
    if (wrap && !wrap.contains(e.target)) {
        closeFilterPopover();
    }
});

function resetProductFilters() {
    const s = document.getElementById('search'); if (s) s.value = '';
    const pf = document.getElementById('price-filter'); if (pf) pf.value = 'all';
    const sf = document.getElementById('status-filter'); if (sf) sf.value = 'all';
    const sort = document.getElementById('sort'); if (sort) sort.value = 'default';
    AppState.currentPage = 1;
    closeFilterPopover();
    render();
}

function renderSpecTable(desc) {
    const lines = String(desc || '').split('\n').map(l => l.trim()).filter(Boolean);
    const introLines = [];
    const specs = [];
    lines.forEach(line => {
        const clean = line.replace(/^[•\-*]\s*/, '');
        const colonIdx = clean.indexOf(':');
        if (line.startsWith('•') && colonIdx > 0 && colonIdx < 40) {
            specs.push([clean.slice(0, colonIdx).trim(), clean.slice(colonIdx + 1).trim()]);
        } else {
            introLines.push(line);
        }
    });
    if (specs.length === 0) {
        return escapeHTML(desc || '').replace(/\n/g, '<br>');
    }
    let html = introLines.length
        ? `<div style="font-weight:600; color:#0f172a; margin-bottom:10px;">${escapeHTML(introLines.join(' '))}</div>`
        : '';
    html += `<table style="width:100%; border-collapse:collapse; font-size:13.5px; background:#fff; border-radius:6px; overflow:hidden;">`;
    specs.forEach(([k, v], i) => {
        const bg = i % 2 === 0 ? '#f8fafc' : '#ffffff';
        html += `<tr style="background:${bg}; border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 10px; font-weight:700; color:#334155; width:38%; vertical-align:top;">${escapeHTML(k)}</td>
            <td style="padding:8px 10px; color:#0f172a;">${escapeHTML(v)}</td>
        </tr>`;
    });
    html += `</table>`;
    return html;
}

function getAllReviews() {
    try { return JSON.parse(localStorage.getItem('productReviews')) || {}; } catch { return {}; }
}

function submitProductReview(productId) {
    const ratingEl = document.getElementById('review-rating');
    const textEl = document.getElementById('review-text');
    const nameEl = document.getElementById('review-author');
    const rating = parseInt(ratingEl?.value, 10) || 5;
    const text = (textEl?.value || '').trim();
    const author = (nameEl?.value || AppState?.currentUser?.fullname || AppState?.currentUser?.username || 'Khách hàng').trim();
    if (!text) return showToast('Vui lòng nhập nội dung nhận xét!', 'error');

    const all = getAllReviews();
    const key = String(productId);
    if (!Array.isArray(all[key])) all[key] = [];
    all[key].unshift({ author, rating, text, at: Date.now() });
    localStorage.setItem('productReviews', JSON.stringify(all));
    showToast('Cảm ơn bạn đã gửi đánh giá!', 'success');
    showDetail();
}

function renderReviewsSection(productId) {
    const list = getAllReviews()[String(productId)] || [];
    const avg = list.length ? (list.reduce((s, r) => s + (Number(r.rating) || 0), 0) / list.length).toFixed(1) : null;
    const defaultName = escapeHTML(AppState?.currentUser?.fullname || AppState?.currentUser?.username || '');

    let itemsHtml = list.length === 0
        ? `<p style="color:#64748b; font-size:14px;">Chưa có đánh giá nào. Hãy là người đầu tiên nhận xét mẫu Gundam này!</p>`
        : list.map(r => `
            <div style="padding:12px 0; border-bottom:1px dashed #e2e8f0;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                    <strong>${escapeHTML(r.author)}</strong>
                    <span style="color:#f59e0b; font-size:14px;">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                </div>
                <div style="color:#334155; font-size:14px; margin-top:4px;">${escapeHTML(r.text)}</div>
                <div style="color:#94a3b8; font-size:12px; margin-top:3px;">${new Date(r.at).toLocaleString('vi-VN')}</div>
            </div>`).join('');

    return `<div class="card" style="padding:24px; max-width:1000px; margin:24px auto 0; border:none; box-shadow:0 4px 15px rgba(0,0,0,0.05); border-radius:10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-bottom:2px solid var(--primary); padding-bottom:10px; margin-bottom:16px;">
            <h3 style="margin:0;">⭐ Đánh giá sản phẩm (${list.length})</h3>
            ${avg ? `<span style="font-weight:800; color:#f59e0b; font-size:16px;">${avg} / 5 ★</span>` : ''}
        </div>
        <div style="display:grid; gap:10px; background:#f8fafc; padding:14px; border-radius:8px; margin-bottom:16px;">
            <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <input id="review-author" value="${defaultName}" placeholder="Tên của bạn" style="flex:1; min-width:180px; padding:9px 12px; border:1px solid #cbd5e1; border-radius:6px;">
                <select id="review-rating" style="padding:9px 12px; border:1px solid #cbd5e1; border-radius:6px; background:#fff;">
                    <option value="5">★★★★★ (5 sao)</option>
                    <option value="4">★★★★☆ (4 sao)</option>
                    <option value="3">★★★☆☆ (3 sao)</option>
                    <option value="2">★★☆☆☆ (2 sao)</option>
                    <option value="1">★☆☆☆☆ (1 sao)</option>
                </select>
            </div>
            <textarea id="review-text" rows="2" placeholder="Chia sẻ cảm nhận về độ sắc nét, khớp lắp ráp, kích thước..." style="padding:9px 12px; border:1px solid #cbd5e1; border-radius:6px;"></textarea>
            <div><button class="btn-submit" style="width:auto; padding:9px 20px;" onclick="submitProductReview(${productId})">Gửi đánh giá</button></div>
        </div>
        ${itemsHtml}
    </div>`;
}

// ==========================================
// 1. CÔNG CỤ BẢO MẬT & HIỆU NĂNG
// ==========================================
function escapeHTML(str) {
    if (typeof str !== 'string') return str;
    return str.replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag] || tag));
}

const defaultIntroHtml = document.getElementById('intro-panel')?.innerHTML || '';

let searchTimeout;
function handleSearchInput() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        AppState.currentPage = 1;
        render();
    }, 300);
}

function showToast(msg, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return alert(msg);
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerText = msg;
    container.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
}

function updateStockAlertBadge() {
    const el = document.getElementById('stock-alert');
    if (!el) return;
    const isAdmin = typeof window.isCurrentUserAdmin === 'function' && window.isCurrentUserAdmin(AppState.currentUser);
    if (!isAdmin) { el.innerHTML = ''; return; }
    const outOfStock = (AppState.products || []).filter(p => (parseInt(p.stock, 10) || 0) <= 0 && p.status !== 'preorder').length;
    if (outOfStock <= 0) { el.innerHTML = ''; return; }
    el.innerHTML = `<a href="admin-products.html" title="Sản phẩm hết hàng" style="margin-left:10px; padding:8px 12px; border-radius:999px; border:1px solid #ef4444; color:#ef4444; background:#fff; font-weight:800; text-decoration:none;">🔔 Hết hàng: ${outOfStock}</a>`;
}

// Hiển thị toast chuyển từ trang khác (VD: bị chặn quyền admin từ role.js)
document.addEventListener('DOMContentLoaded', () => {
    try {
        const raw = sessionStorage.getItem('toast');
        if (!raw) return;
        sessionStorage.removeItem('toast');
        const t = JSON.parse(raw);
        if (t?.message) showToast(t.message, t.type || 'success');
    } catch {}
});

// Hiển thị nút cuộn lên đầu trang khi kéo xuống sâu
window.onscroll = function() {
    const backToTopBtn = document.getElementById('backToTop');
    if (!backToTopBtn) return;
    if (document.body.scrollTop > 300 || document.documentElement.scrollTop > 300) {
        backToTopBtn.style.display = "block";
    } else {
        backToTopBtn.style.display = "none";
    }
};

// ==========================================
// 2. GIAO DIỆN CHUNG & RESPONSIVE
// ==========================================
function toggleMobileMenu() {
    document.getElementById('main-nav')?.classList.toggle('open');
}

function applySiteConfig() {
    if (!AppState.siteConfig) return;
    document.documentElement.style.setProperty('--primary', AppState.siteConfig.primaryColor || '#087bd5');

    const bgStyle = String(AppState.siteConfig.bgStyle || '#edf3f9').trim();
    if (/^https?:\/\//i.test(bgStyle)) {
        document.body.style.backgroundImage = `linear-gradient(180deg, rgba(5, 20, 38, .22), rgba(5, 20, 38, .34)), url("${bgStyle.replace(/"/g, '%22')}")`;
        document.body.style.backgroundPosition = 'center center';
        document.body.style.backgroundRepeat = 'no-repeat';
        document.body.style.backgroundSize = 'cover';
        document.body.style.backgroundAttachment = 'fixed';
    } else {
        document.body.style.backgroundImage = 'none';
        document.body.style.background = bgStyle;
        document.body.style.backgroundAttachment = 'fixed';
    }
    renderBanners();
}

function renderBanners() {
    const container = document.getElementById('home-banner');
    if (!container) return;
    if (!AppState.siteConfig.banners || AppState.siteConfig.banners.length === 0) {
        container.innerHTML = '';
        return container.classList.remove('has-images');
    }

    container.classList.add('has-images');
    AppState.currentBanner = 0;
    let slidesHtml = '', dotsHtml = '';

    AppState.siteConfig.banners.forEach((src, idx) => {
        slidesHtml += `<img src="${escapeHTML(src)}" class="banner-slide ${idx === 0 ? 'active' : ''}">`;
        dotsHtml += `<div class="banner-dot ${idx === 0 ? 'active' : ''}" onclick="goToBanner(${idx})"></div>`;
    });

    container.innerHTML = `${slidesHtml}
        <button class="banner-btn banner-prev" onclick="nextBanner(-1)">&#10094;</button>
        <button class="banner-btn banner-next" onclick="nextBanner(1)">&#10095;</button>
        <div class="banner-nav">${dotsHtml}</div>`;

    clearInterval(AppState.bannerInterval);
    AppState.bannerInterval = setInterval(() => nextBanner(1), 5000);
}

function nextBanner(dir) {
    const slides = document.querySelectorAll('.banner-slide');
    const dots = document.querySelectorAll('.banner-dot');
    if (!slides.length) return;

    if (AppState.currentBanner >= slides.length || AppState.currentBanner < 0) AppState.currentBanner = 0;
    slides[AppState.currentBanner]?.classList.remove('active');
    dots[AppState.currentBanner]?.classList.remove('active');

    AppState.currentBanner += dir;
    if (AppState.currentBanner >= slides.length) AppState.currentBanner = 0;
    if (AppState.currentBanner < 0) AppState.currentBanner = slides.length - 1;

    slides[AppState.currentBanner]?.classList.add('active');
    dots[AppState.currentBanner]?.classList.add('active');
}

function goToBanner(idx) {
    const slides = document.querySelectorAll('.banner-slide');
    if (!slides.length) return;
    document.querySelector('.banner-slide.active')?.classList.remove('active');
    document.querySelector('.banner-dot.active')?.classList.remove('active');
    AppState.currentBanner = Math.max(0, Math.min(idx, slides.length - 1));
    slides[AppState.currentBanner]?.classList.add('active');
    document.querySelectorAll('.banner-dot')[AppState.currentBanner]?.classList.add('active');
    clearInterval(AppState.bannerInterval);
    AppState.bannerInterval = setInterval(() => nextBanner(1), 5000);
}

// ==========================================
// 3. RENDER SẢN PHẨM, LỌC & SẮP XẾP
// ==========================================
function render() {
    if (typeof updateCartCount === 'function') updateCartCount();
    if (typeof updateWishlistCount === 'function') updateWishlistCount();
    updateStockAlertBadge();

    if (location.hash === '#wishlist') return renderWishlistPage();
    if (location.hash.startsWith('#product-')) return showDetail();
    if (location.hash === '#cart' && typeof showCart === 'function') return showCart();
    if (location.hash === '#orders' && typeof showOrders === 'function') return showOrders();
    if ((location.hash === '#support' || location.hash.startsWith('#support?')) && typeof showSupportPage === 'function') return showSupportPage();
    if (location.hash === '#profile' && typeof showCustomerProfile === 'function') return showCustomerProfile();
    if (location.hash === '#policy') return showInfoPage('policy');
    if (location.hash === '#shipping') return showInfoPage('shipping');
    if (location.hash === '#privacy') return showInfoPage('privacy');
    if (location.hash === '#contact') return showInfoPage('contact');
    if (location.hash === '#address') return showInfoPage('address');

    document.getElementById('product-list')?.classList.remove('hidden');
    document.getElementById('pagination')?.classList.remove('hidden');
    document.getElementById('intro-panel')?.classList.add('hidden');

    const bannerDiv = document.getElementById('home-banner');
    const toolbarDiv = document.getElementById('toolbar');
    const categoryVal = document.getElementById('category')?.value || 'all';
    const searchVal = document.getElementById('search')?.value || '';
    const sortVal = document.getElementById('sort')?.value || 'default';

    const isHome = categoryVal === 'all' && searchVal === '';
    if (bannerDiv) bannerDiv.style.display = isHome ? 'block' : 'none';
    if (toolbarDiv) toolbarDiv.style.display = 'flex';
    const detailEl = document.getElementById('detail');
    if (detailEl) detailEl.innerHTML = '';

    const priceFilter = document.getElementById('price-filter')?.value || 'all';
    const statusFilter = document.getElementById('status-filter')?.value || 'all';
    const activeCount = (priceFilter !== 'all' ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0);
    const badgeEl = document.getElementById('filter-active-badge');
    const toggleBtn = document.getElementById('filter-toggle-btn');
    if (badgeEl) {
        badgeEl.textContent = String(activeCount);
        badgeEl.style.display = activeCount > 0 ? 'inline-block' : 'none';
    }
    if (toggleBtn) {
        toggleBtn.classList.toggle('has-filter', activeCount > 0);
    }
    const resetBtn = document.getElementById('reset-filters-btn');
    if (resetBtn) {
        const hasFilter = searchVal !== '' || priceFilter !== 'all' || statusFilter !== 'all' || sortVal !== 'default';
        resetBtn.style.display = hasFilter ? 'inline-block' : 'none';
    }

    const searchNorm = removeVietnameseTones(searchVal);
    let filtered = (AppState.products || []).filter(p => {
        if (!searchNorm) return true;
        return removeVietnameseTones(p.name).includes(searchNorm)
            || removeVietnameseTones(p.category).includes(searchNorm)
            || removeVietnameseTones(p.desc).includes(searchNorm);
    });
    if (categoryVal !== 'all') filtered = filtered.filter(p => p.category === categoryVal);
    if (statusFilter !== 'all') {
        filtered = filtered.filter(p => (statusFilter === 'preorder' ? p.status === 'preorder' : p.status !== 'preorder'));
    }
    if (priceFilter === 'under-500') filtered = filtered.filter(p => (Number(p.price) || 0) < 500000);
    else if (priceFilter === '500-1500') filtered = filtered.filter(p => (Number(p.price) || 0) >= 500000 && (Number(p.price) || 0) <= 1500000);
    else if (priceFilter === 'over-1500') filtered = filtered.filter(p => (Number(p.price) || 0) > 1500000);

    if (sortVal === 'price-asc') {
        filtered.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    } else if (sortVal === 'price-desc') {
        filtered.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    } else if (sortVal === 'name-asc') {
        filtered.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'vi'));
    }

    const totalPages = Math.ceil(filtered.length / AppState.perPage) || 1;
    if (AppState.currentPage > totalPages) AppState.currentPage = 1;

    const start = (AppState.currentPage - 1) * AppState.perPage;
    const pageItems = filtered.slice(start, start + AppState.perPage);

    const container = document.getElementById('product-list');
    if (!container) return;
    container.innerHTML = '';

    if (pageItems.length === 0) {
        container.innerHTML = '<p style="text-align:center; width:100%; padding:20px; font-size:16px;">Không tìm thấy sản phẩm nào.</p>';
        const pagEl = document.getElementById('pagination');
        if (pagEl) pagEl.innerHTML = '';
        return;
    }

    pageItems.forEach(p => {
        const safeName = escapeHTML(p.name || '');
        const price = Number(p.price) || 0;
        const origPrice = Number(p.originalPrice) || 0;
        const stock = Number(p.stock) || 0;
        const mainImg = escapeHTML(Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : (p.image || p.images || 'https://placehold.co/300x300?text=No+Img'));
        let priceHtml = `<span class="price">${price.toLocaleString('vi-VN')} ₫</span>`;
        let badgeHtml = '';
        let btnHtml = `<button onclick="addToCart(${p.id})">THÊM VÀO GIỎ</button>`;

        if (origPrice > price) {
            priceHtml = `<span class="price">${price.toLocaleString('vi-VN')} ₫ <span class="old-price">${origPrice.toLocaleString('vi-VN')} ₫</span></span>`;
            badgeHtml += `<div class="sale-badge">Giảm ${Math.round((1 - price / origPrice) * 100)}%</div>`;
        }
        if (p.status === 'preorder') {
            badgeHtml += `<div class="preorder-badge">ĐẶT TRƯỚC</div>`;
            btnHtml = `<button onclick="addToCart(${p.id})" style="border-color:#2563eb; color:#2563eb">ĐẶT TRƯỚC</button>`;
        } else if (stock <= 0) {
            btnHtml = `<button disabled>HẾT HÀNG</button>`;
        }

        const isWished = getWishlist().map(String).includes(String(p.id));
        container.innerHTML += `
        <div class="card" style="position:relative;">
            <button onclick="toggleWishlist(${p.id}, event)" title="${isWished ? 'Bỏ yêu thích' : 'Yêu thích'}" style="position:absolute; top:10px; right:10px; z-index:4; width:34px; height:34px; border-radius:50%; border:none; background:rgba(255,255,255,0.92); color:${isWished ? '#ef4444' : '#64748b'}; font-size:17px; cursor:pointer; box-shadow:0 2px 6px rgba(0,0,0,0.15);">${isWished ? '♥' : '♡'}</button>
            ${badgeHtml}
            <a href="#product-${p.id}"><img src="${mainImg}" loading="lazy" alt="${safeName}"></a>
            <div class="card-content">
                <h3 style="font-size: 16px; margin-bottom:10px;"><a href="#product-${p.id}" style="color:var(--dark); text-decoration:none">${safeName}</a></h3>
                ${priceHtml}
                <div class="card-actions" style="margin-top:10px;">${btnHtml}</div>
            </div>
        </div>`;
    });

    let pag = '';
    for (let i = 1; i <= totalPages; i++) {
        pag += `<button class="${AppState.currentPage === i ? 'active' : ''}" onclick="AppState.currentPage=${i}; window.scrollTo({top: 0, behavior: 'smooth'}); render()">${i}</button>`;
    }
    const pagEl = document.getElementById('pagination');
    if (pagEl) pagEl.innerHTML = pag;
}

// ==========================================
// 4. CHI TIẾT SẢN PHẨM & GALLERY
// ==========================================
function extractYoutubeId(input) {
    const raw = String(input || '').trim();
    if (!raw) return '';
    const match = raw.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
    return match ? match[1] : raw;
}

function showDetail() {
    const rawId = decodeURIComponent(location.hash.replace('#product-', ''));
    const p = (AppState.products || []).find(x => String(x.id) === String(rawId));
    if (!p) { location.hash = ''; return; }

    document.getElementById('product-list')?.classList.add('hidden');
    document.getElementById('pagination')?.classList.add('hidden');
    if (document.getElementById('home-banner')) document.getElementById('home-banner').style.display = 'none';
    if (document.getElementById('toolbar')) document.getElementById('toolbar').style.display = 'none';
    document.getElementById('intro-panel')?.classList.add('hidden');

    const safeName = escapeHTML(p.name || '');
    const safeDesc = escapeHTML(p.desc || '');
    const price = Number(p.price) || 0;
    const origPrice = Number(p.originalPrice) || 0;
    const stock = Number(p.stock) || 0;

    let imgList = Array.isArray(p.images) && p.images.length > 0 ? p.images : (p.image ? [p.image] : []);
    if (imgList.length === 0) imgList = ['https://placehold.co/400x400?text=No+Img'];

    AppState.currentGalleryImages = imgList;
    AppState.currentGalleryIndex = 0;

    let thumbs = '';
    imgList.forEach((img, index) => {
        thumbs += `<img src="${escapeHTML(img)}" data-src="${escapeHTML(img)}" class="thumb-item ${index === 0 ? 'active' : ''}" onclick="changeMedia(this, this.dataset.src, 'image')">`;
    });
    const videoId = extractYoutubeId(p.video);
    if (videoId) {
        thumbs += `<div class="thumb-item thumb-video" data-src="${escapeHTML(videoId)}" onclick="changeMedia(this, this.dataset.src, 'video')"><img src="https://img.youtube.com/vi/${encodeURIComponent(videoId)}/0.jpg" style="width:100%;height:100%;object-fit:cover;"></div>`;
    }

    let stockStatus = p.status === 'preorder'
        ? `<span style="color:#2563eb; font-weight:bold">Hàng đặt trước</span>`
        : (stock > 0
            ? `<span style="color:green; font-weight:bold">Còn ${stock} sản phẩm</span>`
            : `<span style="color:red; font-weight:bold">Hết hàng</span>`);

    let detailPriceHtml = `${price.toLocaleString('vi-VN')} ₫`;
    if (origPrice > price) {
        detailPriceHtml = `${price.toLocaleString('vi-VN')} ₫ <span style="text-decoration:line-through; color:#999; font-size:0.6em">${origPrice.toLocaleString('vi-VN')} ₫</span>`;
    }

    let mainBtnHtml = `<button class="btn-submit" onclick="addToCart(${p.id})" style="background: #f59e0b; padding: 12px 20px;">🛒 Thêm vào giỏ</button>
                       <button class="btn-submit" onclick="buyNow(${p.id})" style="padding: 12px 20px;">🔥 Mua ngay</button>`;
    if (p.status === 'preorder') {
        mainBtnHtml = `<button class="btn-submit" onclick="addToCart(${p.id})" style="background: #2563eb; padding: 12px 20px;">📅 Đặt trước ngay</button>`;
    } else if (stock <= 0) {
        mainBtnHtml = `<button class="btn-submit" disabled style="background: #ccc; cursor:not-allowed; padding: 12px 20px;">🚫 Hết hàng</button>`;
    }

    let detailHtml = `
    <div class="card" style="padding: 30px; max-width: 1000px; margin: 0 auto; border: none; box-shadow: 0 4px 15px rgba(0,0,0,0.05); border-radius:10px;">
        <div style="display: flex; gap: 40px; flex-wrap: wrap;">

            <div class="gallery-container" style="max-width: 450px; flex: 1;">
                <div id="main-media-view" class="main-media" onmousemove="zoomImage(event)" onmouseleave="resetZoom(event)">
                    <div class="nav-arrow prev" onclick="navigateGallery(-1)">&#10094;</div>
                    <img src="${escapeHTML(imgList[0])}" id="main-img">
                    <div class="nav-arrow next" onclick="navigateGallery(1)">&#10095;</div>
                </div>
                <div class="thumb-list" style="margin-top:15px">${thumbs}</div>
            </div>

            <div style="flex: 1; min-width: 300px;">
                <h2 style="color: #0f172a; margin-top: 0; font-size:28px">${safeName}</h2>
                <p style="font-size:15px; color:#666"><strong>Mã SP:</strong> #${p.id} | <strong>Cấp độ:</strong> <span style="background: #e2e8f0; padding: 2px 8px; border-radius: 4px; color:#333">${escapeHTML(p.category)}</span></p>
                <p style="font-size:15px;"><strong>Tình trạng:</strong> ${stockStatus}</p>
                <div class="price" style="font-size: 2.2em; margin: 20px 0; color: var(--primary);">${detailPriceHtml}</div>
                <div style="line-height: 1.6; background:#f8fafc; padding:15px; border-radius:8px; font-size:14px; border:1px solid #e2e8f0">
                    <div style="font-weight:800; margin-bottom:10px; color:#0f172a;">📋 Thông số kỹ thuật &amp; Mô tả:</div>
                    ${renderSpecTable(p.desc)}
                </div>

                <div style="margin-top: 30px; display: flex; gap: 10px; flex-wrap: wrap;">
                    ${mainBtnHtml}
                    <button class="btn-submit" onclick="toggleWishlist(${p.id}, event)" style="background:#fff; color:${getWishlist().map(String).includes(String(p.id)) ? '#ef4444' : '#334155'}; border:1px solid #cbd5e1; width:auto; padding: 12px 16px;">${getWishlist().map(String).includes(String(p.id)) ? '♥ Đã thích' : '♡ Yêu thích'}</button>
                    <button class="btn-submit" onclick="location.hash=''" style="background: #64748b; width:auto; padding: 12px 20px;">⬅ Quay lại</button>
                </div>
            </div>
        </div>
    </div>`;

    const suggested = (AppState.products || []).filter(prod => prod.category === p.category && String(prod.id) !== String(p.id)).slice(0, 4);
    if (suggested.length > 0) {
        detailHtml += `<div style="max-width: 1000px; margin: 40px auto 0;">
            <h3 style="border-bottom: 2px solid var(--primary); padding-bottom: 10px; margin-bottom: 20px; text-transform: uppercase;">Sản phẩm liên quan</h3>
            <div class="grid">`;
        suggested.forEach(s => {
            const sImg = escapeHTML(Array.isArray(s.images) && s.images.length > 0 ? s.images[0] : (s.image || s.images || 'https://placehold.co/300x300?text=No+Img'));
            const sStock = Number(s.stock) || 0;
            const sBtn = s.status === 'preorder'
                ? `<button onclick="addToCart(${s.id})" style="border-color:#2563eb; color:#2563eb">ĐẶT TRƯỚC</button>`
                : (sStock <= 0 ? `<button disabled>HẾT HÀNG</button>` : `<button onclick="addToCart(${s.id})">THÊM VÀO GIỎ</button>`);
            detailHtml += `
            <div class="card">
                <a href="#product-${s.id}"><img src="${sImg}"></a>
                <div class="card-content">
                    <h3 style="font-size:14px; height: 35px; overflow:hidden"><a href="#product-${s.id}" style="color:var(--dark); text-decoration:none">${escapeHTML(s.name || '')}</a></h3>
                    <span class="price">${(Number(s.price) || 0).toLocaleString('vi-VN')} ₫</span>
                    <div class="card-actions" style="margin-top:10px">${sBtn}</div>
                </div>
            </div>`;
        });
        detailHtml += `</div></div>`;
    }
    detailHtml += renderReviewsSection(p.id);
    document.getElementById('detail').innerHTML = detailHtml;
}

function zoomImage(e) {
    const container = e.currentTarget;
    const img = container.querySelector('img');
    if (!img || !container.offsetWidth || !container.offsetHeight) return;
    const xPercent = (e.offsetX / container.offsetWidth) * 100;
    const yPercent = (e.offsetY / container.offsetHeight) * 100;
    img.style.transformOrigin = `${xPercent}% ${yPercent}%`;
}

function resetZoom(e) {
    const img = e.currentTarget.querySelector('img');
    if (img) img.style.transformOrigin = "center center";
}

function navigateGallery(direction) {
    if (!AppState.currentGalleryImages || !AppState.currentGalleryImages.length) return;
    AppState.currentGalleryIndex += direction;
    if (AppState.currentGalleryIndex >= AppState.currentGalleryImages.length) AppState.currentGalleryIndex = 0;
    if (AppState.currentGalleryIndex < 0) AppState.currentGalleryIndex = AppState.currentGalleryImages.length - 1;

    const newSrc = AppState.currentGalleryImages[AppState.currentGalleryIndex];
    const view = document.getElementById('main-media-view');
    if (!view) return;
    view.innerHTML = `
        <div class="nav-arrow prev" onclick="navigateGallery(-1)">&#10094;</div>
        <img src="${escapeHTML(newSrc)}" id="main-img" style="animation:fadeIn 0.3s">
        <div class="nav-arrow next" onclick="navigateGallery(1)">&#10095;</div>
    `;
    document.querySelectorAll('.thumb-item').forEach((item, index) => {
        item.classList.toggle('active', index === AppState.currentGalleryIndex);
    });
}

function changeMedia(el, src, type) {
    document.querySelectorAll('.thumb-item').forEach(i => i.classList.remove('active'));
    if (el) el.classList.add('active');

    if (type === 'image') {
        const idx = AppState.currentGalleryImages.indexOf(src);
        AppState.currentGalleryIndex = idx >= 0 ? idx : 0;
    }

    const view = document.getElementById('main-media-view');
    if (!view) return;
    if (type === 'image') {
        view.innerHTML = `
            <div class="nav-arrow prev" onclick="navigateGallery(-1)">&#10094;</div>
            <img src="${escapeHTML(src)}" style="width:100%;height:100%;object-fit:contain;animation:fadeIn 0.3s">
            <div class="nav-arrow next" onclick="navigateGallery(1)">&#10095;</div>
        `;
    } else if (type === 'video') {
        const vid = extractYoutubeId(src);
        view.innerHTML = `<iframe width="100%" height="100%" src="https://www.youtube.com/embed/${encodeURIComponent(vid)}?autoplay=1" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    }
}

// ==========================================
// ADMIN TOOLBAR TOGGLE (SIDEBAR MODE)
// ==========================================
function toggleAdminConfigToolbar() {
    const toolbar = document.getElementById('admin-config-toolbar');
    if (!toolbar) return;
    const isHidden = toolbar.style.right === '-450px' || toolbar.style.right === '';
    toolbar.style.right = isHidden ? '0px' : '-450px';
}

function switchAdminTab(tabName, activeBtn) {
    document.querySelectorAll('.admin-config-tab-content').forEach(el => el.style.display = 'none');
    document.querySelectorAll('.admin-config-tab').forEach(el => {
        el.classList.remove('active');
        el.style.borderBottomColor = 'transparent';
    });

    const targetTab = document.getElementById(`admin-tab-${tabName}`);
    if (targetTab) targetTab.style.display = 'block';
    const btn = activeBtn || document.querySelector(`.admin-config-tab[data-tab="${tabName}"]`);
    if (btn) {
        btn.classList.add('active');
        btn.style.borderBottomColor = 'var(--primary)';
    }
}

// ==========================================
// 5. ĐIỀU HƯỚNG TỪ MENU
// ==========================================
function showIntro(element) {
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    if (element) element.classList.add('active');

    document.getElementById('product-list')?.classList.add('hidden');
    document.getElementById('pagination')?.classList.add('hidden');
    const detailEl = document.getElementById('detail');
    if (detailEl) detailEl.innerHTML = '';
    if (document.getElementById('home-banner')) document.getElementById('home-banner').style.display = 'none';
    if (document.getElementById('toolbar')) document.getElementById('toolbar').style.display = 'none';

    const introPanel = document.getElementById('intro-panel');
    if (introPanel) {
        if (defaultIntroHtml) introPanel.innerHTML = defaultIntroHtml;
        introPanel.classList.remove('hidden');
    }

    document.getElementById('main-nav')?.classList.remove('open');
}

function showInfoPage(key) {
    document.getElementById('product-list')?.classList.add('hidden');
    document.getElementById('pagination')?.classList.add('hidden');
    const detailEl = document.getElementById('detail');
    if (detailEl) detailEl.innerHTML = '';
    if (document.getElementById('home-banner')) document.getElementById('home-banner').style.display = 'none';
    if (document.getElementById('toolbar')) document.getElementById('toolbar').style.display = 'none';
    const introPanel = document.getElementById('intro-panel');
    if (!introPanel) return;
    introPanel.classList.remove('hidden');

    let title = 'Thông tin';
    let body = '';

    if (key === 'policy') {
        title = 'Chính sách đổi trả';
        body = `
          <p><strong>Điều kiện đổi trả:</strong> sản phẩm còn nguyên tem/box/phụ kiện, chưa qua sử dụng.</p>
          <p><strong>Thời gian:</strong> 3-7 ngày kể từ khi nhận hàng (tuỳ loại sản phẩm).</p>
          <p><strong>Lưu ý:</strong> vui lòng quay video mở hộp để được hỗ trợ nhanh khi có lỗi.</p>
        `;
    } else if (key === 'shipping') {
        title = 'Chính sách vận chuyển';
        body = `
          <p><strong>Phí vận chuyển:</strong> hiện đang áp dụng mặc định 30,000 ₫/đơn (hiển thị khi checkout).</p>
          <p><strong>Thời gian giao:</strong> nội thành 1-2 ngày, ngoại thành/tỉnh 2-5 ngày (tuỳ khu vực).</p>
          <p><strong>Trạng thái đơn:</strong> Chờ xác nhận → Đã xác nhận → Đóng gói → Đang giao → Đã giao.</p>
        `;
    } else if (key === 'privacy') {
        title = 'Chính sách bảo mật';
        body = `
          <p>Chúng tôi chỉ sử dụng thông tin khách hàng để xử lý đơn hàng và hỗ trợ sau bán.</p>
          <p>Thông tin gồm: họ tên, số điện thoại, địa chỉ nhận hàng và lịch sử đơn.</p>
          <p>Khách hàng có thể cập nhật hồ sơ tại mục <strong>“👤 Hồ sơ”</strong>.</p>
        `;
    } else if (key === 'contact') {
        title = 'Liên hệ';
        const email = document.getElementById('footer-email')?.innerText || 'contact@gundamstore.vn';
        const phone = document.getElementById('footer-phone')?.innerText || '09xx xxx xxx';
        body = `
          <p><strong>Email:</strong> ${escapeHTML(email)}</p>
          <p><strong>Hotline:</strong> ${escapeHTML(phone)}</p>
          <p>Nếu cần hỗ trợ nhanh, bạn có thể dùng nút <strong>Chat</strong> ở góc màn hình để hỏi về đơn hàng, thanh toán, vận chuyển.</p>
        `;
    } else if (key === 'address') {
        title = 'Địa chỉ cửa hàng';
        const addr = document.getElementById('footer-address')?.innerText || 'Hải Phòng, Kiến An';
        body = `
          <p><strong>Địa chỉ:</strong> ${escapeHTML(addr)}</p>
          <p><strong>Giờ làm việc:</strong> 09:00 - 21:00 (T2 - CN)</p>
          <p><strong>Lưu ý:</strong> bạn có thể đặt hàng online và theo dõi tiến độ trong mục “📦 Quản lý đơn hàng”.</p>
        `;
    } else {
        body = `<p>Nội dung đang được cập nhật.</p>`;
    }

    introPanel.innerHTML = `
      <h2 style="color: var(--primary); border-bottom: 2px solid #eee; padding-bottom: 15px; margin-top: 0;">${escapeHTML(title)}</h2>
      <div style="margin-top: 10px; line-height: 1.8;">${body}</div>
      <div style="margin-top: 18px;">
        <button class="btn-submit" style="width:auto; padding:10px 14px; background:#64748b" onclick="location.hash=''">⬅ Về trang chủ</button>
      </div>
    `;

    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
}

function selectCategory(cat, element) {
    if (document.getElementById('category')) document.getElementById('category').value = cat;
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    if (element) element.classList.add('active');

    if (document.getElementById('sort')) document.getElementById('sort').value = 'default';
    AppState.currentPage = 1;

    if (location.hash !== '') {
        location.hash = '';
    } else {
        render();
    }

    document.getElementById('main-nav')?.classList.remove('open');
}

// ==========================================
// 6. KHỞI CHẠY KHI TẢI TRANG
// ==========================================
window.onhashchange = render;
applySiteConfig();
render();

// ==========================================
// HÀM ẨN / HIỆN MẬT KHẨU (CON MẮT)
// ==========================================
function togglePassword(inputId, iconElement) {
    const input = document.getElementById(inputId);
    if (!input || !iconElement) return;
    if (input.type === 'password') {
        input.type = 'text';
        iconElement.innerText = '🙈';
    } else {
        input.type = 'password';
        iconElement.innerText = '👁️';
    }
}

window.escapeHTML = escapeHTML;
window.showToast = showToast;
window.render = render;
window.showInfoPage = showInfoPage;
window.updateStockAlertBadge = updateStockAlertBadge;
window.togglePassword = togglePassword;
window.toggleAdminConfigToolbar = toggleAdminConfigToolbar;
window.switchAdminTab = switchAdminTab;
