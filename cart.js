// ==========================================================
// MÃ GIẢM GIÁ (VOUCHER) & MIỄN PHÍ VẬN CHUYỂN
// ==========================================================
const STORE_VOUCHERS = {
    FREESHIP: { label: 'Miễn phí vận chuyển', type: 'freeship', value: 0, minOrder: 0 },
    GUNDAM10: { label: 'Giảm 10% (tối đa 150.000₫)', type: 'percent', value: 10, maxDiscount: 150000, minOrder: 0 },
    GUNDAM50K: { label: 'Giảm 50.000₫ (đơn từ 500.000₫)', type: 'fixed', value: 50000, minOrder: 500000 },
};

function getAppliedVoucherCode() {
    try { return (localStorage.getItem('appliedVoucher') || '').toUpperCase(); } catch { return ''; }
}

function calcCheckoutTotals(subtotal) {
    const baseShipping = subtotal >= 1000000 ? 0 : 30000;
    const code = getAppliedVoucherCode();
    const v = STORE_VOUCHERS[code];
    let shippingFee = baseShipping;
    let discount = 0;
    let appliedCode = '';
    if (v && subtotal >= (v.minOrder || 0)) {
        appliedCode = code;
        if (v.type === 'freeship') {
            shippingFee = 0;
        } else if (v.type === 'percent') {
            discount = Math.round(subtotal * v.value / 100);
            if (v.maxDiscount) discount = Math.min(discount, v.maxDiscount);
        } else if (v.type === 'fixed') {
            discount = Math.min(subtotal, v.value);
        }
    }
    return {
        subtotal,
        shippingFee,
        discount,
        appliedCode,
        total: Math.max(0, subtotal - discount + shippingFee),
    };
}

function applyVoucherCode() {
    const input = document.getElementById('voucher-input');
    const code = (input?.value || '').trim().toUpperCase();
    if (!code) {
        localStorage.removeItem('appliedVoucher');
        showToast('Đã gỡ mã giảm giá.', 'info');
        showCart();
        return;
    }
    const v = STORE_VOUCHERS[code];
    if (!v) return showToast('Mã giảm giá không hợp lệ!', 'error');
    const subtotal = (AppState.cart || []).reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.quantity) || 0), 0);
    if (subtotal < (v.minOrder || 0)) {
        return showToast(`Mã ${code} yêu cầu đơn tối thiểu ${v.minOrder.toLocaleString('vi-VN')} ₫`, 'error');
    }
    localStorage.setItem('appliedVoucher', code);
    showToast(`Đã áp dụng mã ${code}: ${v.label}`, 'success');
    showCart();
}

function removeVoucherCode() {
    localStorage.removeItem('appliedVoucher');
    showToast('Đã gỡ mã giảm giá.', 'info');
    showCart();
}

// Khởi tạo dữ liệu giỏ hàng an toàn
if (!Array.isArray(AppState.cart)) {
    AppState.cart = typeof safeLoadStorage === 'function' ? safeLoadStorage('cart', []) : [];
}

function updateCartCount() {
    const count = (AppState.cart || []).reduce((acc, item) => acc + (Number(item.quantity) || 0), 0);
    const countBadge = document.getElementById('cart-count');
    if (countBadge) countBadge.innerText = count;
}

function addToCart(id) {
    const p = AppState.products.find(x => String(x.id) === String(id));
    if (!p) return false;

    const item = AppState.cart.find(x => String(x.id) === String(id));
    const maxQty = (p.status === 'preorder') ? Infinity : (parseInt(p.stock, 10) || 0);
    if (maxQty <= 0 && p.status !== 'preorder') {
        showToast('Sản phẩm đã hết hàng!', 'error');
        return false;
    }

    if (item) {
        if (item.quantity + 1 > maxQty) {
            showToast('Vượt quá số lượng tồn kho!', 'error');
            return false;
        }
        item.quantity++;
        item.price = Number(p.price) || item.price;
        item.name = p.name;
    } else {
        AppState.cart.push({ ...p, price: Number(p.price) || 0, quantity: 1 });
    }

    localStorage.setItem('cart', JSON.stringify(AppState.cart));
    showToast('Đã thêm ' + p.name + ' vào giỏ!', 'success');
    updateCartCount();
    return true;
}

function removeFromCart(i) {
    AppState.cart.splice(i, 1);
    localStorage.setItem('cart', JSON.stringify(AppState.cart));
    updateCartCount();
    showCart();
}

function buyNow(id) {
    if (addToCart(id)) {
        location.hash = '#cart';
    }
}

function showCart() {
    document.getElementById('product-list')?.classList.add('hidden');
    document.getElementById('pagination')?.classList.add('hidden');
    document.getElementById('intro-panel')?.classList.add('hidden');
    if (document.getElementById('home-banner')) document.getElementById('home-banner').style.display = 'none';
    if (document.getElementById('toolbar')) document.getElementById('toolbar').style.display = 'none';

    if (AppState.cart.length === 0) {
        document.getElementById('detail').innerHTML = `<div class="card" style="padding:40px;text-align:center"><h2>Giỏ hàng trống</h2><p>Bạn chưa chọn sản phẩm nào.</p><button class="btn-submit" style="width:auto;margin-top:20px; padding: 10px 20px" onclick="location.hash=''">Quay lại mua sắm</button></div>`;
        return;
    }

    let total = 0;
    let itemsHtml = '';
    AppState.cart.forEach((p, i) => {
        const price = Number(p.price) || 0;
        const qty = Number(p.quantity) || 1;
        total += price * qty;
        const img = escapeHTML(Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : (p.image || p.images || 'https://placehold.co/70x70?text=No+Img'));
        const safeName = escapeHTML(p.name);
        const stockP = AppState.products.find(x => String(x.id) === String(p.id));
        const maxQty = (stockP && stockP.status === 'preorder') ? Infinity : (parseInt(stockP?.stock, 10) || 0);
        const canInc = qty + 1 <= maxQty;
        const canDec = qty - 1 >= 1;

        itemsHtml += `
        <div style="display:flex; gap:15px; margin-bottom:15px; padding-bottom:15px; border-bottom:1px solid #f1f5f9; align-items:center;">
            <div style="position:relative;">
                <img src="${img}" style="width:70px; height:70px; object-fit:cover; border-radius:12px; border:1px solid #f1f5f9;">
                <span style="position:absolute; top:-8px; right:-8px; background:var(--primary); color:white; width:22px; height:22px; border-radius:50%; font-size:11px; display:flex; align-items:center; justify-content:center; border:2px solid white;">${qty}</span>
            </div>
            <div style="flex:1">
                <div style="font-weight:600; font-size:14px; color:#1e293b; margin-bottom:4px; line-height:1.4">${safeName}</div>
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <button onclick="decCartQty(${i})" ${canDec ? '' : 'disabled'} style="width:24px; height:24px; border-radius:4px; border:1px solid #e2e8f0; background:#fff; cursor:pointer; color:#64748b;">-</button>
                    <button onclick="incCartQty(${i})" ${canInc ? '' : 'disabled'} style="width:24px; height:24px; border-radius:4px; border:1px solid #e2e8f0; background:#fff; cursor:pointer; color:#64748b;">+</button>
                    <span style="font-size:13px; color:#777">x ${price.toLocaleString('vi-VN')}₫</span>
                </div>
                ${maxQty !== Infinity ? `<div style="font-size:12px; color:#94a3b8; margin-top:4px;">Tồn kho: ${maxQty}</div>` : `<div style="font-size:12px; color:#94a3b8; margin-top:4px;">Pre-order</div>`}
            </div>
            <div style="font-weight:bold; font-size:16px">${(price * qty).toLocaleString('vi-VN')}₫</div>
            <button onclick="removeFromCart(${i})" style="border:none; background:#fee2e2; color:#ef4444; border-radius:4px; padding:5px 10px; cursor:pointer; font-weight:bold">×</button>
        </div>`;
    });

    const nameStr = AppState.currentUser ? escapeHTML(AppState.currentUser.fullname || '') : '';

    let html = `<div class="checkout-container" style="display: grid; grid-template-columns: 1.2fr 1fr; gap: 30px; align-items: start; max-width: 1100px; margin: 20px auto; padding: 0 15px;">
        <div class="checkout-left">
            <div class="checkout-section" style="background: white; padding: 30px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #f1f5f9;">
                <div class="checkout-header" style="font-size: 18px; font-weight: 800; margin-bottom: 25px; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                    <span style="background: var(--primary); color: white; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px;">1</span>
                    THÔNG TIN GIAO HÀNG
                </div>
                <div class="form-group" style="margin-bottom: 20px;"><label style="display:block; margin-bottom:8px; font-size:13px; font-weight:600; color:#64748b;">Họ và tên</label><input id="cName" value="${nameStr}" placeholder="Nhập tên người nhận" style="width:100%; padding:12px 15px; border:1px solid #e2e8f0; border-radius:10px; font-size:15px; outline:none; transition:0.2s;" onfocus="this.style.borderColor='var(--primary)'" onblur="this.style.borderColor='#e2e8f0'"></div>
                <div style="display:grid; grid-template-columns: 1fr; gap: 20px;">
                    <div class="form-group" style="margin-bottom: 20px;"><label style="display:block; margin-bottom:8px; font-size:13px; font-weight:600; color:#64748b;">Số điện thoại</label><input id="cPhone" placeholder="VD: 0912345678" style="width:100%; padding:12px 15px; border:1px solid #e2e8f0; border-radius:10px; font-size:15px; outline:none;"></div>
                </div>
                <div class="form-group"><label style="display:block; margin-bottom:8px; font-size:13px; font-weight:600; color:#64748b;">Địa chỉ nhận hàng</label><textarea id="cAddr" placeholder="Số nhà, tên đường, phường/xã..." rows="2" style="width:100%; padding:12px 15px; border:1px solid #e2e8f0; border-radius:10px; font-size:15px; outline:none; resize:none;"></textarea></div>
            </div>

            <div class="checkout-section" style="background: white; padding: 30px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #f1f5f9; margin-top: 25px;">
                <div class="checkout-header" style="font-size: 18px; font-weight: 800; margin-bottom: 25px; color: #0f172a; display: flex; align-items: center; gap: 10px;">
                    <span style="background: var(--primary); color: white; width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px;">2</span>
                    PHƯƠNG THỨC THANH TOÁN
                </div>
                <div style="display: grid; gap: 12px;">
                    <div class="payment-option selected" id="pay-cod" onclick="selectPayment('cod')" style="border:2px solid var(--primary); background:#fff5f5; padding:18px; border-radius:12px; cursor:pointer; display:flex; align-items:center; transition:0.2s;">
                        <div style="background:white; width:45px; height:45px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:15px; font-size:24px; box-shadow:0 2px 5px rgba(0,0,0,0.05)">💵</div>
                        <div style="flex:1"><strong style="display:block; color:#1e293b;">Thanh toán khi nhận hàng (COD)</strong><small style="color:#64748b">Trả tiền khi shipper giao mô hình tới</small></div>
                    </div>
                    <div class="payment-option" id="pay-bank" onclick="selectPayment('bank')" style="border:2px solid #f1f5f9; padding:18px; border-radius:12px; cursor:pointer; display:flex; align-items:center; transition:0.2s;">
                        <div style="background:white; width:45px; height:45px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:15px; font-size:24px; box-shadow:0 2px 5px rgba(0,0,0,0.05)">🏦</div>
                        <div style="flex:1"><strong style="display:block; color:#1e293b;">Chuyển khoản Ngân hàng (QR)</strong><small style="color:#64748b">Quét mã QR để xác nhận đơn hàng nhanh hơn</small></div>
                    </div>
                </div>
                <input type="hidden" id="selected-payment" value="cod">
            </div>
        </div>

        <div class="checkout-right" style="position: sticky; top: 100px;">
            <div class="checkout-section" style="background: white; padding: 25px; border-radius: 16px; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #f1f5f9;">
                <div class="checkout-header" style="font-size: 16px; font-weight: 800; margin-bottom: 20px; color: #0f172a;">ĐƠN HÀNG CỦA BẠN</div>
                <div style="max-height: 350px; overflow-y: auto; padding-right: 5px; margin-bottom: 20px;" class="custom-scroll">${itemsHtml}</div>

                <div style="background:#f8fafc; padding:20px; border-radius:12px;">
                    ${(() => {
                        const ct = calcCheckoutTotals(total);
                        return `
                        <div style="margin-bottom:14px; padding-bottom:14px; border-bottom:1px dashed #cbd5e1;">
                            <div style="display:flex; gap:8px;">
                                <input id="voucher-input" value="${escapeHTML(ct.appliedCode)}" placeholder="Nhập mã giảm giá" style="flex:1; padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:13px;">
                                <button type="button" onclick="applyVoucherCode()" style="padding:8px 12px; border:none; border-radius:8px; background:#0f172a; color:#fff; font-weight:700; font-size:13px; cursor:pointer;">Áp dụng</button>
                            </div>
                            ${ct.appliedCode ? `<div style="font-size:11.5px; color:#64748b; margin-top:6px;">Đang áp dụng: <strong>${escapeHTML(ct.appliedCode)}</strong> | <a href="javascript:void(0)" onclick="removeVoucherCode()" style="color:#ef4444;">Gỡ mã</a></div>` : ''}
                        </div>
                        <div style="display:flex; justify-content:space-between; margin-bottom:10px; font-size:14px; color:#64748b;"><span>Tạm tính:</span> <span style="font-weight:600; color:#1e293b;">${ct.subtotal.toLocaleString('vi-VN')} ₫</span></div>
                        <div style="display:flex; justify-content:space-between; margin-bottom:10px; font-size:14px; color:#64748b;"><span>Phí vận chuyển ${ct.subtotal >= 1000000 ? '<small style="color:#16a34a;">(Miễn phí từ 1tr)</small>' : ''}:</span> <span style="font-weight:600; color:${ct.shippingFee === 0 ? '#16a34a' : '#1e293b'};">${ct.shippingFee === 0 ? 'Miễn phí' : ct.shippingFee.toLocaleString('vi-VN') + ' ₫'}</span></div>
                        ${ct.discount > 0 ? `<div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:14px; color:#16a34a;"><span>Giảm giá (${escapeHTML(ct.appliedCode)}):</span> <span style="font-weight:700;">-${ct.discount.toLocaleString('vi-VN')} ₫</span></div>` : ''}
                        <div style="display:flex; justify-content:space-between; align-items:center; padding-top:15px; border-top:2px dashed #e2e8f0;">
                            <span style="font-weight:700; color:#0f172a;">TỔNG CỘNG:</span>
                            <span style="font-size:22px; font-weight:800; color:var(--primary);">${ct.total.toLocaleString('vi-VN')} ₫</span>
                        </div>`;
                    })()}
                </div>

                <button onclick="processOrder()" class="btn-submit" style="width:100%; padding:18px; font-size:16px; font-weight:800; background:var(--primary); color:white; border:none; border-radius:12px; margin-top:25px; cursor:pointer; box-shadow: 0 8px 15px rgba(227, 0, 27, 0.2); transition:0.3s;" onmouseover="this.style.transform='translateY(-2px)'" onmouseout="this.style.transform='translateY(0)'">XÁC NHẬN ĐẶT HÀNG</button>
                <p style="text-align:center; font-size:12px; color:#94a3b8; margin-top:15px;">(Vui lòng kiểm tra kỹ thông tin trước khi đặt)</p>
            </div>
        </div>
    </div>`;
    document.getElementById('detail').innerHTML = html;
}

function selectPayment(method) {
    document.getElementById('selected-payment').value = method;
    const isCod = method === 'cod';

    const payCod = document.getElementById('pay-cod');
    const payBank = document.getElementById('pay-bank');
    if (!payCod || !payBank) return;

    payCod.className = isCod ? 'payment-option selected' : 'payment-option';
    payCod.style.borderColor = isCod ? 'var(--primary)' : '#ddd';
    payCod.style.background = isCod ? '#fff5f5' : 'transparent';

    payBank.className = !isCod ? 'payment-option selected' : 'payment-option';
    payBank.style.borderColor = !isCod ? 'var(--primary)' : '#ddd';
    payBank.style.background = !isCod ? '#fff5f5' : 'transparent';
}

function validateCartStock() {
    for (const item of AppState.cart) {
        const p = AppState.products.find(x => String(x.id) === String(item.id));
        if (!p) continue;
        if (p.status !== 'preorder') {
            const avail = parseInt(p.stock, 10) || 0;
            if (item.quantity > avail) {
                showToast(`Sản phẩm "${p.name}" chỉ còn ${avail} trong kho!`, 'error');
                return false;
            }
        }
    }
    return true;
}

function showLoginRequiredModal() {
    const modal = document.getElementById('login-required-modal');
    if (modal) {
        modal.classList.add('open');
    } else if (typeof openModal === 'function') {
        showToast('Hãy đăng nhập để mua hàng!', 'error');
        openModal();
    } else {
        alert('Hãy đăng nhập để mua hàng!');
    }
}

function closeLoginRequiredModal() {
    document.getElementById('login-required-modal')?.classList.remove('open');
}

function goToLoginFromNotice() {
    closeLoginRequiredModal();
    if (typeof switchTab === 'function') switchTab('login');
    if (typeof openModal === 'function') openModal();
}

// ==========================================================
// VIETQR ĐỘNG (TỰ ĐIỀN SỐ TIỀN & TÊN SẢN PHẨM)
// ==========================================================
function toVietQrAscii(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .replace(/[^a-zA-Z0-9 ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function inferVietQrBankCode(bank) {
    if (bank?.code) return String(bank.code).trim().toUpperCase();
    if (bank?.bin) return String(bank.bin).trim();

    const qrUrl = String(bank?.qr || '');
    const m = qrUrl.match(/img\.vietqr\.io\/image\/([^\-\/]+)-/i);
    if (m && m[1]) return m[1].trim().toUpperCase();

    const name = toVietQrAscii(bank?.name || '').toLowerCase();
    if (name.includes('vietinbank') || name.includes('icb')) return 'ICB';
    if (name.includes('vietcombank') || name.includes('vcb')) return 'VCB';
    if (name.includes('bidv')) return 'BIDV';
    if (name.includes('techcombank') || name.includes('tcb')) return 'TCB';
    if (name.includes('agribank') || name.includes('vba')) return 'VBA';
    if (name.includes('vpbank') || name.includes('vpb')) return 'VPB';
    if (name.includes('tpbank') || name.includes('tpb')) return 'TPB';
    if (name.includes('sacombank') || name.includes('stb')) return 'STB';
    if (name.includes('hdbank') || name.includes('hdb')) return 'HDB';
    if (name.includes('acb')) return 'ACB';
    if (name.includes('ocb')) return 'OCB';
    if (name.includes('msb')) return 'MSB';
    if (name.includes('shb')) return 'SHB';
    if (name.includes('vib')) return 'VIB';
    if (/\bmb\b|\bmbbank\b|\bquan doi\b/.test(name)) return 'MB';
    return 'ICB';
}

function buildOrderProductsSummary(items) {
    if (!Array.isArray(items) || items.length === 0) return 'Đơn hàng';
    return items
        .map(it => `${String(it.name || 'Sản phẩm').trim()} × ${Math.max(1, Number(it.quantity) || 1)}`)
        .join(', ');
}

function buildOrderTransferContent(items, maxLen = 50) {
    if (!Array.isArray(items) || items.length === 0) return 'Thanh toan don hang';

    const parts = items.map(it => {
        const cleanName = toVietQrAscii(it.name || 'San pham');
        const qty = Math.max(1, Number(it.quantity) || 1);
        return qty > 1 ? `${cleanName} x${qty}` : cleanName;
    }).filter(Boolean);

    if (parts.length === 0) return 'Thanh toan don hang';
    if (parts.length === 1) return parts[0].slice(0, maxLen).trim();

    const joined = parts.length === 2
        ? `${parts[0]} va ${parts[1]}`
        : parts.join(' ');
    if (joined.length <= maxLen) return joined;

    const suffix = ` va ${parts.length - 1} SP khac`;
    const headMax = Math.max(0, maxLen - suffix.length);
    const head = parts[0].slice(0, headMax).trim();
    return (head ? `${head}${suffix}` : joined.slice(0, maxLen)).trim();
}

function buildVietQrUrl(bank, amount, addInfo) {
    const code = inferVietQrBankCode(bank);
    const num = String(bank?.num || '').replace(/[^a-zA-Z0-9]/g, '');
    if (!num) return bank?.qr || '';

    const template = String(bank?.template || 'compact2').replace(/[^a-zA-Z0-9_]/g, '') || 'compact2';
    const base = `https://img.vietqr.io/image/${encodeURIComponent(code)}-${encodeURIComponent(num)}-${encodeURIComponent(template)}.svg`;

    const params = new URLSearchParams();
    const cleanAmount = Math.round(Number(amount) || 0);
    if (cleanAmount > 0) params.set('amount', String(cleanAmount));

    const cleanInfo = toVietQrAscii(addInfo).slice(0, 50).trim();
    if (cleanInfo) params.set('addInfo', cleanInfo);

    const cleanOwner = toVietQrAscii(bank?.owner || '').toUpperCase().slice(0, 50).trim();
    if (cleanOwner) params.set('accountName', cleanOwner);

    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
}

function buildVietQrDeeplink(bank, amount, addInfo, appCode) {
    const code = inferVietQrBankCode(bank).toLowerCase();
    const num = String(bank?.num || '').replace(/[^a-zA-Z0-9]/g, '');
    if (!num) return '';

    const params = new URLSearchParams();
    params.set('app', String(appCode || code).toLowerCase());
    params.set('ba', `${num}@${code}`);

    const cleanAmount = Math.round(Number(amount) || 0);
    if (cleanAmount > 0) params.set('am', String(cleanAmount));

    const cleanInfo = toVietQrAscii(addInfo).slice(0, 50).trim();
    if (cleanInfo) params.set('tn', cleanInfo);

    const cleanOwner = toVietQrAscii(bank?.owner || '').toUpperCase().slice(0, 50).trim();
    if (cleanOwner) params.set('bn', cleanOwner);

    if (typeof location !== 'undefined' && /^https?:\/\//i.test(location.href)) {
        params.set('url', location.href);
    }
    return `https://dl.vietqr.io/pay?${params.toString()}`;
}

async function copyQrField(field) {
    const data = window._activeQrPayment;
    if (!data) return;

    const map = {
        num: { value: String(data.num || ''), label: 'số tài khoản' },
        amount: { value: String(data.amount || ''), label: 'số tiền' },
        addInfo: { value: String(data.addInfo || ''), label: 'nội dung chuyển khoản' },
    };
    const item = map[field];
    if (!item || !item.value) return;

    try {
        await navigator.clipboard.writeText(item.value);
        showToast(`Đã sao chép ${item.label}!`, 'success');
    } catch {
        const ta = document.createElement('textarea');
        ta.value = item.value;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(`Đã sao chép ${item.label}!`, 'success');
    }
}

function processOrder() {
    if (!AppState.currentUser) {
        showLoginRequiredModal();
        return;
    }

    const name = document.getElementById('cName')?.value.trim() || '';
    const phone = document.getElementById('cPhone')?.value.trim() || '';
    const addr = document.getElementById('cAddr')?.value.trim() || '';

    if (!name || !phone || !addr) {
        return showToast('Vui lòng điền đủ Họ tên, Số điện thoại và Địa chỉ nhận hàng!', 'error');
    }
    if (phone.replace(/\D/g, '').length < 9) {
        return showToast('Số điện thoại không hợp lệ!', 'error');
    }
    if (!validateCartStock()) return;

    const method = document.getElementById('selected-payment')?.value || 'cod';
    if (method === 'bank') {
        const qrModal = document.getElementById('qr-modal');
        if (qrModal) {
            const bank = AppState.bankInfo || {};
            const subtotal = (AppState.cart || []).reduce(
                (s, it) => s + (Number(it.price) || 0) * (Number(it.quantity) || 0),
                0
            );
            const ct = calcCheckoutTotals(subtotal);
            const amount = Math.max(0, Math.round(Number(ct.total) || 0));
            const addInfo = buildOrderTransferContent(AppState.cart, 50);
            const productsSummary = buildOrderProductsSummary(AppState.cart);
            const qrUrl = buildVietQrUrl(bank, amount, addInfo);
            const bankCode = inferVietQrBankCode(bank);
            const deeplinkUrl = buildVietQrDeeplink(bank, amount, addInfo, bankCode);

            window._activeQrPayment = {
                num: bank.num || '',
                amount,
                addInfo,
                bankCode,
                owner: bank.owner || '',
                qrUrl,
                deeplinkUrl,
            };

            const qrImg = document.getElementById('qr-img');
            const qrErr = document.getElementById('qr-img-error');
            if (qrErr) qrErr.style.display = 'none';
            if (qrImg) {
                qrImg.style.display = 'block';
                qrImg.dataset.fallbackDone = '';
                qrImg.onerror = function () {
                    if (!this.dataset.fallbackDone && bank.qr && this.src !== bank.qr) {
                        this.dataset.fallbackDone = '1';
                        this.src = bank.qr;
                    } else {
                        this.style.display = 'none';
                        if (qrErr) qrErr.style.display = 'block';
                    }
                };
                qrImg.src = qrUrl;
            }

            const setText = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.textContent = val;
            };
            setText('qr-bank-name', bank.name || '');
            setText('qr-bank-num', bank.num || '');
            setText('qr-bank-owner', bank.owner || '');
            setText('qr-amount', `${amount.toLocaleString('vi-VN')} ₫`);
            setText('qr-products-summary', productsSummary);
            setText('qr-transfer-content', addInfo);

            const openLink = document.getElementById('qr-open-link');
            if (openLink) openLink.href = qrUrl || '#';

            const dlBtn = document.getElementById('qr-deeplink-btn');
            if (dlBtn) {
                if (deeplinkUrl) {
                    dlBtn.href = deeplinkUrl;
                    dlBtn.textContent = bankCode === 'ICB' ? 'Mở app VietinBank' : `Mở app ${bankCode}`;
                    dlBtn.style.display = 'inline-block';
                } else {
                    dlBtn.style.display = 'none';
                }
            }

            qrModal.classList.add('open');
        } else {
            showToast('Lỗi: Không tìm thấy khung quét mã QR!', 'error');
        }
    } else {
        window._activeQrPayment = null;
        finishOrder('COD');
    }
}

function finishOrder(method) {
    if (!AppState.currentUser) {
        showLoginRequiredModal();
        return;
    }
    const customer = {
        name: document.getElementById('cName')?.value.trim() || '',
        phone: document.getElementById('cPhone')?.value.trim() || '',
        address: document.getElementById('cAddr')?.value.trim() || ''
    };

    if (typeof upsertCustomerProfile === 'function' && AppState.currentUser) {
        upsertCustomerProfile({
            fullname: customer.name || AppState.currentUser.fullname,
            phone: customer.phone,
            address: customer.address
        });
    }

    if (typeof placeOrder !== 'function') {
        showToast('Lỗi hệ thống đơn hàng. Vui lòng tải lại trang.', 'error');
        return;
    }

    const transferContent = method === 'Chuyển khoản' ? (window._activeQrPayment?.addInfo || '') : '';
    const order = placeOrder({ customer, paymentMethod: method, transferContent });
    if (!order) return;
    window._activeQrPayment = null;

    const invNo = typeof getInvoiceNumber === 'function' ? getInvoiceNumber(order) : (order.invoiceNumber || order.code);
    showToast(`Đặt hàng thành công! Mã đơn: ${order.code} (Hóa đơn: ${invNo})`, 'success');

    AppState.cart = [];
    localStorage.removeItem('cart');
    localStorage.removeItem('appliedVoucher');
    updateCartCount();

    location.hash = AppState.currentUser ? '#orders' : '';
    if (typeof render === 'function') render();

    if (typeof openInvoiceModal === 'function') {
        openInvoiceModal(order.id, { fromCheckout: true, order });
    }
}

function closeQrModal() {
    document.getElementById('qr-modal')?.classList.remove('open');
}

function confirmBankTransfer() {
    if (!AppState.currentUser) {
        closeQrModal();
        showLoginRequiredModal();
        return;
    }
    closeQrModal();
    finishOrder('Chuyển khoản');
}

function incCartQty(i) {
    const item = AppState.cart[i];
    if (!item) return;
    const p = AppState.products.find(x => String(x.id) === String(item.id));
    const maxQty = (p && p.status === 'preorder') ? Infinity : (parseInt(p?.stock, 10) || 0);
    if (maxQty !== Infinity && item.quantity + 1 > maxQty) return showToast('Vượt quá số lượng tồn kho!', 'error');
    item.quantity++;
    localStorage.setItem('cart', JSON.stringify(AppState.cart));
    showCart();
    updateCartCount();
}

function decCartQty(i) {
    const item = AppState.cart[i];
    if (!item) return;
    if (item.quantity - 1 < 1) return;
    item.quantity--;
    localStorage.setItem('cart', JSON.stringify(AppState.cart));
    showCart();
    updateCartCount();
}
