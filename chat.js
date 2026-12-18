// ============================================================
// GUNDAM STORE ASSISTANT
// Local-first chatbot. No AI API key / Backend required.
// AI-ready: intent handling is isolated in buildAssistantReply();
// a future provider can be added without changing the chat UI.
// ============================================================

const CHAT_CONFIG = Object.freeze({
  provider: 'local', // reserved: 'ai' can be introduced through a secure backend later
  maxHistory: 120,
  maxMessageLength: 500,
  minSendIntervalMs: 650,
  rateWindowMs: 15000,
  maxMessagesPerWindow: 7,
  shippingFee: 30000,
});

const CHAT_LEGACY_KEY = 'supportChatHistory';
const CHAT_STORAGE_PREFIX = 'supportChatHistory:v2:';
const CHAT_STATUS_LABELS = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  packing: 'Đóng gói',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã hủy',
};

let chatCurrentIdentity = null;
let chatSending = false;
let chatLastSentAt = 0;
let chatSendTimestamps = [];
let chatTypingNode = null;
let chatSession = {
  flow: null,
  lastOrderCode: null,
  pendingCancelOrderId: null,
  lastProductIds: [],
};

function chatSafeParse(value, fallback) {
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
}

function getChatAppState() {
  try {
    // data.js declares AppState as a top-level const, not window.AppState.
    if (typeof AppState !== 'undefined') return AppState;
  } catch {}
  return window.AppState || {};
}

function chatUsername() {
  return String(getChatAppState().currentUser?.username || '').trim().toLowerCase();
}

function chatIdentity() {
  return chatUsername() || 'guest';
}

function chatStorageKey() {
  return CHAT_STORAGE_PREFIX + encodeURIComponent(chatIdentity());
}

function loadChatHistory() {
  const value = chatSafeParse(localStorage.getItem(chatStorageKey()), []);
  return Array.isArray(value) ? value.slice(-CHAT_CONFIG.maxHistory) : [];
}

function saveChatHistory(history) {
  try {
    localStorage.setItem(chatStorageKey(), JSON.stringify(history.slice(-CHAT_CONFIG.maxHistory)));
  } catch (error) {
    console.warn('Không thể lưu lịch sử chatbot:', error);
  }
}

function normText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9/.,%+\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function chatIncludes(text, terms) {
  return terms.some(term => text.includes(term));
}

function chatMoney(value) {
  const amount = Number(value) || 0;
  return amount.toLocaleString('vi-VN') + ' ₫';
}

function chatEscapeText(value) {
  return String(value ?? '');
}

function chatImageUrl(product) {
  const candidate = Array.isArray(product?.images)
    ? product.images[0]
    : (product?.image || product?.images || '');
  try {
    const url = new URL(candidate, window.location.href);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function getChatProducts() {
  const stateProducts = getChatAppState().products;
  return Array.isArray(stateProducts) ? stateProducts.filter(p => p && p.id != null) : [];
}

function getChatCart() {
  const stateCart = getChatAppState().cart;
  if (Array.isArray(stateCart)) return stateCart.filter(item => item && item.id != null);
  return chatSafeParse(localStorage.getItem('cart'), []).filter(item => item && item.id != null);
}

function getChatOrders() {
  const orders = chatSafeParse(localStorage.getItem('orders'), []);
  return Array.isArray(orders) ? orders : [];
}

function getChatCurrentUsername() {
  return chatUsername();
}

function formatChatStatus(status) {
  return CHAT_STATUS_LABELS[status] || String(status || 'Không xác định');
}

function parseChatMoney(text) {
  const normalized = normText(text);
  const patterns = [
    /(?:duoi|nho hon|toi da|khong qua|tam|khoang|tren|hon|tu)\s*(\d+(?:[.,]\d+)?)\s*(trieu|tr|nghin|ngan|k)?/,
    /(\d+(?:[.,]\d+)?)\s*(trieu|tr|nghin|ngan|k)\b/,
  ];
  let match = normalized.match(patterns[0]) || normalized.match(patterns[1]);
  if (!match) return null;

  const raw = Number(String(match[1]).replace(',', '.'));
  if (!Number.isFinite(raw)) return null;
  const suffix = match[2] || '';
  let amount = raw;
  if (['trieu', 'tr'].includes(suffix)) amount *= 1000000;
  else if (['nghin', 'ngan', 'k'].includes(suffix)) amount *= 1000;
  else if (raw > 0 && raw <= 1000) amount *= 1000;
  return Math.round(amount);
}

function parseChatPriceFilter(text) {
  const normalized = normText(text);
  const amount = parseChatMoney(normalized);
  if (!amount) return {};
  if (chatIncludes(normalized, ['duoi', 'nho hon', 'toi da', 'khong qua', 're hon'])) return { maxPrice: amount };
  if (chatIncludes(normalized, ['tren', 'hon', 'tu'])) return { minPrice: amount };
  return { maxPrice: amount };
}

function chatEditDistance(a, b) {
  a = String(a || ''); b = String(b || '');
  if (Math.abs(a.length - b.length) > 2) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

function chatFuzzyTokenMatch(queryToken, productToken) {
  if (queryToken === productToken) return true;
  if (queryToken.length < 4 || productToken.length < 4) return false;
  const distance = chatEditDistance(queryToken, productToken);
  return distance <= (Math.max(queryToken.length, productToken.length) >= 8 ? 2 : 1);
}

function classifyChatIntent(message) {
  const text = normText(message);
  const intents = [
    ['cancel', ['huy don', 'huy don hang', 'muon huy']],
    ['order', ['tra cuu don', 'kiem tra don', 'don hang cua toi', 'trang thai don']],
    ['compare', ['so sanh', 'khac nhau', 'nen chon mau nao']],
    ['cart', ['gio hang', 'cart', 'san pham trong gio']],
    ['checkout', ['dat hang', 'checkout', 'thanh toan', 'cod', 'chuyen khoan']],
    ['recommend', ['tu van', 'goi y', 'nen mua', 'nguoi moi', 'moi choi']],
    ['product-search', ['tim', 'gia', 'bao nhieu', 'con hang', 'het hang', 'gundam']],
    ['support', ['bi hong', 'mop hop', 'vo hop', 'giao cham', 'giao tre', 'cham tre', 'thieu phu kien', 'sai phu kien', 'bao su co', 'khieu nai', 'phieu ho tro', 'trung tam ho tro']],
    ['policy', ['doi tra', 'hoan tien', 'bao hanh', 'chinh sach']],
  ];
  const found = intents.find(([, terms]) => chatIncludes(text, terms));
  return found?.[0] || 'unknown';
}

function getRelatedProducts(product, limit = 3) {
  if (!product) return [];
  return getChatProducts().filter(item => String(item.id) !== String(product.id))
    .map(item => {
      let score = 0;
      if (String(item.category || '').toUpperCase() === String(product.category || '').toUpperCase()) score += 3;
      const priceA = Number(product.price) || 0;
      const priceB = Number(item.price) || 0;
      if (priceA && priceB && Math.abs(priceA - priceB) / priceA <= 0.3) score += 2;
      if (item.status === 'preorder' || Number(item.stock) > 0) score += 1;
      return { item, score, gap: Math.abs(priceA - priceB) };
    }).sort((a, b) => b.score - a.score || a.gap - b.gap)
    .slice(0, limit).map(entry => entry.item);
}

function getFollowUpSuggestions(message, reply) {
  const intent = classifyChatIntent(message);
  if (reply?.kind === 'products' && reply.productIds?.length) return ['So sánh các mẫu này', 'Tìm mẫu cùng dòng', 'Lọc theo giá thấp hơn'];
  if (reply?.kind === 'compare') return ['Tìm mẫu tương tự', 'Xem giỏ hàng', 'Tư vấn mẫu cho người mới'];
  if (reply?.kind === 'order' || intent === 'order') return ['Giải thích trạng thái đơn', 'Hướng dẫn hủy đơn', 'Phí vận chuyển'];
  if (reply?.kind === 'cart' || intent === 'cart') return ['Hướng dẫn đặt hàng', 'Hướng dẫn thanh toán QR', 'Tìm thêm Gundam'];
  if (intent === 'recommend') return ['Tìm Gundam HG', 'Tìm Gundam dưới 500k', 'So sánh hai mẫu'];
  if (reply?.kind === 'support-ticket' || intent === 'support') return ['Tra cứu đơn hàng', 'Xem giỏ hàng', 'Về trang chủ'];
  if (intent === 'policy') return ['Báo sự cố / Hỗ trợ', 'Tra cứu đơn hàng', 'Hướng dẫn đặt hàng'];
  return ['Tìm Gundam dưới 500k', 'Tư vấn cho người mới', 'Xem giỏ hàng'];
}

function getMentionedProducts(text) {
  const normalized = normText(text);
  const products = getChatProducts();
  const foundWithPosition = [];
  const tokenFrequency = new Map();
  products.forEach(product => {
    const tokens = new Set(normText(product.name).split(' ').filter(token => token.length > 3 && token !== 'gundam'));
    tokens.forEach(token => tokenFrequency.set(token, (tokenFrequency.get(token) || 0) + 1));
  });

  products.forEach(product => {
    const name = normText(product.name);
    const aliases = [name, name.replace(/\bgundam\b/g, '').replace(/\s+/g, ' ').trim()]
      .filter(alias => alias.length > 2);
    let position = -1;
    aliases.forEach(alias => {
      const index = normalized.indexOf(alias);
      if (index >= 0 && (position < 0 || index < position)) position = index;
    });
    // Allow the distinctive part of a model name (e.g. "Freedom" / "Unicorn").
    if (position < 0) {
      const distinctive = name.split(' ').filter(token => token.length > 3 && token !== 'gundam' && tokenFrequency.get(token) === 1);
      const hits = distinctive.map(token => normalized.indexOf(token)).filter(index => index >= 0);
      if (hits.length === 1) position = hits[0];
    }
    if (position >= 0) foundWithPosition.push({ product, position });
  });

  // Also accept a product ID such as "mã sản phẩm 12" or "sp 12".
  const idMatches = normalized.matchAll(/(?:san pham|sp|ma)\s*(\d+)/g);
  for (const match of idMatches) {
    const product = products.find(p => String(p.id) === match[1]);
    if (product && !foundWithPosition.some(item => String(item.product.id) === String(product.id))) {
      foundWithPosition.push({ product, position: match.index ?? normalized.length });
    }
  }
  // Fuzzy fallback: tolerate one/two-character typos in distinctive model tokens.
  if (!foundWithPosition.length) {
    const queryTokens = normalized.split(' ').filter(token => token.length >= 4 && !['gundam', 'model', 'hang', 'mau', 'san', 'pham'].includes(token));
    products.forEach(product => {
      const tokens = normText(product.name).split(' ').filter(token => token.length >= 4 && token !== 'gundam');
      const matched = queryTokens.find(queryToken => tokens.some(productToken => chatFuzzyTokenMatch(queryToken, productToken)));
      if (matched) foundWithPosition.push({ product, position: Math.max(0, normalized.indexOf(matched)), fuzzy: true });
    });
  }
  return foundWithPosition.sort((a, b) => a.position - b.position).map(item => item.product);
}

function findProducts(query, options = {}) {
  const products = getChatProducts();
  const text = normText(query);
  const filters = {
    ...parseChatPriceFilter(text),
    category: (text.match(/\b(hg|rg|mg|pg|sd)\b/) || [])[1]?.toUpperCase() || null,
    ...options,
  };

  const mentioned = getMentionedProducts(text);
  let results = mentioned.length ? mentioned : products.slice();

  if (filters.category) results = results.filter(p => String(p.category || '').toUpperCase() === filters.category);
  if (Number.isFinite(filters.maxPrice)) results = results.filter(p => Number(p.price) <= filters.maxPrice);
  if (Number.isFinite(filters.minPrice)) results = results.filter(p => Number(p.price) >= filters.minPrice);

  if (chatIncludes(text, ['preorder', 'dat truoc', 'hang dat truoc'])) {
    results = results.filter(p => p.status === 'preorder');
  } else if (chatIncludes(text, ['het hang', 'khong con hang', 'out of stock'])) {
    results = results.filter(p => Number(p.stock) <= 0 && p.status !== 'preorder');
  } else if (chatIncludes(text, ['con hang', 'san sang', 'co hang'])) {
    results = results.filter(p => Number(p.stock) > 0 && p.status !== 'preorder');
  }

  if (chatIncludes(text, ['giam gia', 'khuyen mai', 'sale', 'dang giam'])) {
    results = results.filter(p => Number(p.originalPrice) > Number(p.price));
  }

  return results.sort((a, b) => Number(a.price) - Number(b.price));
}

function productStockLabel(product) {
  if (product.status === 'preorder') return 'Cho phép đặt trước';
  const stock = Math.max(0, Number(product.stock) || 0);
  return stock > 0 ? `Còn ${stock} sản phẩm` : 'Hết hàng';
}

function productPriceLabel(product) {
  const original = Number(product.originalPrice) || 0;
  const current = Number(product.price) || 0;
  if (original > current) {
    const discount = Math.round((1 - current / original) * 100);
    return `${chatMoney(current)} (giảm ${discount}%)`;
  }
  return chatMoney(current);
}

function createProductReply(products, heading, text = '') {
  const ids = products.slice(0, 6).map(p => p.id);
  if (ids.length) chatSession.lastProductIds = ids;
  return {
    text: text || `${heading}. Mình tìm thấy ${products.length} sản phẩm phù hợp:`,
    productIds: ids,
    kind: 'products',
    heading,
  };
}

function getCurrentUserOrders() {
  const username = getChatCurrentUsername();
  if (!username) return [];
  return getChatOrders().filter(order => String(order.user?.username || '').toLowerCase() === username);
}

function findCurrentUserOrderByCode(code) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode || !getChatCurrentUsername()) return null;
  return getCurrentUserOrders().find(order => String(order.code || '').toUpperCase() === normalizedCode) || null;
}

function orderSummaryForChat(order) {
  return {
    code: order.code,
    status: order.status,
    createdAt: order.createdAt,
    paymentMethod: order.paymentMethod,
    items: (order.items || []).map(item => ({
      name: item.name,
      quantity: Number(item.quantity) || 0,
      price: Number(item.price) || 0,
    })),
    totals: {
      subtotal: Number(order.totals?.subtotal) || 0,
      shippingFee: Number(order.totals?.shippingFee) || 0,
      total: Number(order.totals?.total) || 0,
    },
    history: (order.history || []).map(entry => ({ status: entry.status, at: entry.at, note: entry.note })),
  };
}

function isChatOrderCode(text) {
  return String(text || '').match(/\bOD\s*\d{5,}\b/i)?.[0]?.replace(/\s+/g, '').toUpperCase() || null;
}
// ==========================================================
// HỖ TRỢ KHÁCH HÀNG & GHI NHỚ NGỮ CẢNH (MULTI-TURN)
// ==========================================================
function isChatTicketCode(text) {
  return String(text || '').match(/\bHT\s*\d{4,}\b/i)?.[0]?.replace(/\s+/g, '').toUpperCase() || null;
}

function getChatSupportTickets() {
  if (typeof getSupportTickets === 'function') return getSupportTickets();
  return chatSafeParse(localStorage.getItem('supportTickets'), []);
}

function findCurrentUserSupportTicketByCode(code) {
  const norm = String(code || '').replace(/\s+/g, '').toUpperCase();
  if (!norm) return null;
  const all = getChatSupportTickets();
  const ticket = all.find(t => String(t.code || '').toUpperCase() === norm || String(t.id) === norm);
  if (!ticket) return null;

  const user = getChatAppState().currentUser;
  const uid = window.FirestoreSync?.getCurrentUid?.() || user?.uid || null;
  const username = String(user?.username || user?.email || '').trim().toLowerCase();

  if (user && (user.role === 'admin' || username === 'admin@gmail.com')) return ticket;
  if (uid || username) {
    if (uid && ticket.userId && String(ticket.userId) === String(uid)) return ticket;
    if (username && String(ticket.email || '').trim().toLowerCase() === username) return ticket;
    if (username && String(ticket.username || '').trim().toLowerCase() === username) return ticket;
    return null;
  }
  return (!ticket.userId && !ticket.username) ? ticket : null;
}

function formatSupportStatusLabel(status) {
  const map = { open: 'Mới gửi', in_progress: 'Đang xử lý', resolved: 'Đã giải quyết', closed: 'Đã đóng' };
  return map[status] || status || 'Mới gửi';
}

function createSupportTicketCard(ticket) {
  const card = document.createElement('div');
  card.className = 'chat-order-card';
  const dateStr = ticket.createdAt ? new Date(ticket.createdAt).toLocaleString('vi-VN') : '';
  const replyBlock = ticket.adminReply
    ? `<div style="margin-top:8px; padding:8px 10px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; font-size:12.5px; color:#14532d;"><strong>Phản hồi từ shop:</strong> ${chatEscapeText(ticket.adminReply)}</div>`
    : `<div style="margin-top:6px; font-size:12px; color:#64748b; font-style:italic;">Shop đã tiếp nhận và sẽ phản hồi sớm nhất.</div>`;
  card.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
      <strong>Phiếu #${chatEscapeText(ticket.code || ticket.id)}</strong>
      <span style="font-size:11.5px; font-weight:700; padding:2px 8px; border-radius:999px; background:#eff6ff; color:#1d4ed8;">${chatEscapeText(formatSupportStatusLabel(ticket.status))}</span>
    </div>
    <div style="font-size:12.5px; color:#334155;"><strong>Vấn đề:</strong> ${chatEscapeText(ticket.categoryLabel || ticket.category || 'Hỗ trợ')}</div>
    ${ticket.orderCode ? `<div style="font-size:12.5px; color:#334155;"><strong>Mã đơn:</strong> ${chatEscapeText(ticket.orderCode)}</div>` : ''}
    <div style="font-size:12px; color:#64748b; margin-top:2px;">Gửi lúc: ${chatEscapeText(dateStr)}</div>
    <div style="font-size:12.5px; color:#1e293b; margin-top:6px; background:#f8fafc; padding:6px 8px; border-radius:6px;">${chatEscapeText(ticket.description || '')}</div>
    ${replyBlock}
  `;
  return card;
}

function getLastRecommendedProducts() {
  const ids = Array.isArray(chatSession.lastProductIds) ? chatSession.lastProductIds : [];
  if (!ids.length) return [];
  const all = getChatProducts();
  return ids.map(id => all.find(p => String(p.id) === String(id))).filter(Boolean);
}

function resolveProductReferences(textRaw) {
  const last = getLastRecommendedProducts();
  if (!last.length) return [];
  const text = normText(textRaw);

  const hits = [];
  const pushAt = (idx, pos) => {
    if (idx >= 0 && idx < last.length && !hits.some(h => String(h.product.id) === String(last[idx].id))) {
      hits.push({ product: last[idx], pos });
    }
  };

  const patterns = [
    { re: /\b(mau|cai|con|san pham|sp|so|thu)\s*(dau tien|dau|thu nhat|nhat|1|mot)\b/g, idx: 0 },
    { re: /\b(mau|cai|con|san pham|sp|so|thu)\s*(thu hai|thu 2|2|hai)\b/g, idx: 1 },
    { re: /\b(mau|cai|con|san pham|sp|so|thu)\s*(thu ba|thu 3|3|ba)\b/g, idx: 2 },
    { re: /\b(mau|cai|con|san pham|sp|so|thu)\s*(thu tu|thu 4|4|bon)\b/g, idx: 3 },
    { re: /\b(mau|cai|con|san pham|sp|so|thu)\s*(thu nam|thu 5|5|nam)\b/g, idx: 4 },
    { re: /\b(mau|cai|con|san pham|sp|so|thu)\s*(thu sau|thu 6|6|sau)\b/g, idx: 5 },
    { re: /\b(mau|cai|con|san pham|sp)\s*(cuoi cung|cuoi)\b/g, idx: last.length - 1 },
  ];
  patterns.forEach(({ re, idx }) => {
    let m;
    while ((m = re.exec(text)) !== null) {
      pushAt(idx, m.index);
    }
  });

  if (!hits.length && chatIncludes(text, ['mau do', 'mau nay', 'cai nay', 'san pham nay', 'con nay', 'em nay'])) {
    if (last.length === 1) pushAt(0, 0);
  }
  return hits.sort((a, b) => a.pos - b.pos).map(h => h.product);
}



// ==========================================================
// NÂNG CẤP CHATBOT v14: Voucher, Freeship, Kích thước, Wishlist, Đánh giá
// ==========================================================
const CHAT_FREE_SHIP_THRESHOLD = 1000000;
const CHAT_DEFAULT_VOUCHERS = {
  FREESHIP: { label: 'Miễn phí vận chuyển', type: 'freeship', value: 0, minOrder: 0 },
  GUNDAM10: { label: 'Giảm 10% (tối đa 150.000₫)', type: 'percent', value: 10, maxDiscount: 150000, minOrder: 0 },
  GUNDAM50K: { label: 'Giảm 50.000₫ (đơn từ 500.000₫)', type: 'fixed', value: 50000, minOrder: 500000 },
};

function getChatVouchers() {
  return (typeof STORE_VOUCHERS === 'object' && STORE_VOUCHERS) ? STORE_VOUCHERS : CHAT_DEFAULT_VOUCHERS;
}

function getChatAppliedVoucher() {
  try { return String(localStorage.getItem('appliedVoucher') || '').trim().toUpperCase(); } catch { return ''; }
}

function evaluateVoucherForSubtotal(code, subtotal) {
  const vouchers = getChatVouchers();
  const v = vouchers[code];
  if (!v || subtotal <= 0) return null;
  const baseShipping = subtotal >= CHAT_FREE_SHIP_THRESHOLD ? 0 : (CHAT_CONFIG.shippingFee || 30000);
  const eligible = subtotal >= (v.minOrder || 0);
  if (!eligible) {
    return { code, voucher: v, eligible: false, saving: 0, discount: 0, shippingFee: baseShipping, total: subtotal + baseShipping };
  }
  let discount = 0;
  let shippingFee = baseShipping;
  if (v.type === 'freeship') {
    shippingFee = 0;
  } else if (v.type === 'percent') {
    discount = Math.round((subtotal * v.value) / 100);
    if (v.maxDiscount) discount = Math.min(discount, v.maxDiscount);
  } else if (v.type === 'fixed') {
    discount = Math.min(subtotal, v.value);
  }
  const saving = (subtotal + baseShipping) - Math.max(0, subtotal - discount + shippingFee);
  return { code, voucher: v, eligible: true, saving, discount, shippingFee, total: Math.max(0, subtotal - discount + shippingFee) };
}

function findBestVoucherForSubtotal(subtotal) {
  if (subtotal <= 0) return null;
  const results = Object.keys(getChatVouchers())
    .map(code => evaluateVoucherForSubtotal(code, subtotal))
    .filter(r => r && r.eligible && r.saving > 0)
    .sort((a, b) => b.saving - a.saving);
  return results[0] || null;
}

function getChatWishlistIds() {
  if (typeof getWishlist === 'function') {
    try { return getWishlist().map(String); } catch {}
  }
  try {
    const raw = JSON.parse(localStorage.getItem('wishlist') || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}

function getChatWishlistProducts() {
  const ids = new Set(getChatWishlistIds());
  return getChatProducts().filter(p => ids.has(String(p.id)));
}

function toggleChatWishlist(productId) {
  if (typeof window.toggleWishlist === 'function') {
    window.toggleWishlist(productId);
    return getChatWishlistIds().includes(String(productId));
  }
  const idStr = String(productId);
  let list = getChatWishlistIds();
  let added = false;
  if (list.includes(idStr)) {
    list = list.filter(x => x !== idStr);
  } else {
    list.push(idStr);
    added = true;
  }
  try { localStorage.setItem('wishlist', JSON.stringify(list)); } catch {}
  const el = document.getElementById('wishlist-count');
  if (el) el.textContent = String(list.length);
  if (typeof showToast === 'function') {
    showToast(added ? 'Đã thêm vào danh sách yêu thích! ❤️' : 'Đã xóa khỏi danh sách yêu thích.', added ? 'success' : 'info');
  }
  return added;
}

function getChatProductReviewSummary(productId) {
  let all = {};
  if (typeof getAllReviews === 'function') {
    try { all = getAllReviews() || {}; } catch {}
  } else {
    try { all = JSON.parse(localStorage.getItem('productReviews') || '{}') || {}; } catch {}
  }
  const list = Array.isArray(all[String(productId)]) ? all[String(productId)] : [];
  if (!list.length) return { count: 0, avg: null, list: [] };
  const avg = (list.reduce((s, r) => s + (Number(r.rating) || 0), 0) / list.length).toFixed(1);
  return { count: list.length, avg, list };
}

function parseProductDimensions(product) {
  const desc = String(product?.desc || '');
  const hMatch = desc.match(/Chiều cao:\s*~?\s*(\d+(?:[.,]\d+)?)\s*cm/i);
  const wMatch = desc.match(/Chiều ngang:\s*~?\s*(\d+(?:[.,]\d+)?)\s*cm/i);
  const recMatch = desc.match(/Kích thước trưng bày khuyến nghị:\s*([^\n•]+)/i);
  const height = hMatch ? parseFloat(hMatch[1].replace(',', '.')) : null;
  const width = wMatch ? parseFloat(wMatch[1].replace(',', '.')) : null;
  const recommended = recMatch ? recMatch[1].trim() : null;
  return { height, width, recommended };
}

function parseHeightLimitCm(text) {
  const m = String(text || '').match(/(?:cao|duoi|toi da|khong qua|nho hon|<=?|tam|khoang)?\s*(\d+(?:[.,]\d+)?)\s*cm\b/i);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

function describeBestVoucher() {
  const summary = getCartTotals();
  const vouchers = getChatVouchers();
  if (!summary.items.length) {
    const lines = Object.entries(vouchers).map(([code, v]) => `• ${code}: ${v.label}`);
    return {
      text: `Cửa hàng đang có chính sách miễn phí vận chuyển cho đơn từ ${chatMoney(CHAT_FREE_SHIP_THRESHOLD)} (dưới mức này phí ship ${chatMoney(CHAT_CONFIG.shippingFee || 30000)}) và 3 mã giảm giá:\n${lines.join('\n')}\n\nBạn thêm sản phẩm vào giỏ hàng rồi hỏi lại để mình tính giúp mã nào tiết kiệm nhất nhé!`,
      actions: [{ label: 'Xem sản phẩm', action: 'home' }],
    };
  }
  const best = findBestVoucherForSubtotal(summary.subtotal);
  const lines = Object.keys(vouchers).map(code => {
    const res = evaluateVoucherForSubtotal(code, summary.subtotal);
    if (!res) return '';
    if (!res.eligible) return `• ${code}: chưa đủ điều kiện (tối thiểu ${chatMoney(res.voucher.minOrder)})`;
    return `• ${code}: tiết kiệm ${chatMoney(res.saving)} → còn ${chatMoney(res.total)}`;
  }).filter(Boolean);

  if (!best) {
    return {
      text: `Với tạm tính ${chatMoney(summary.subtotal)} (đã được miễn phí ship nếu từ ${chatMoney(CHAT_FREE_SHIP_THRESHOLD)}), hiện chưa có mã nào giảm thêm.\n${lines.join('\n')}`,
      actions: [{ label: 'Mở giỏ hàng', action: 'open-cart', primary: true }],
    };
  }
  const freeshipNote = summary.subtotal >= CHAT_FREE_SHIP_THRESHOLD
    ? `\n(Đơn của bạn đã đạt mốc miễn phí vận chuyển ${chatMoney(CHAT_FREE_SHIP_THRESHOLD)}.)`
    : `\n(Mua thêm ${chatMoney(CHAT_FREE_SHIP_THRESHOLD - summary.subtotal)} để được miễn phí vận chuyển.)`;
  return {
    text: `Với giỏ hàng tạm tính ${chatMoney(summary.subtotal)}, mã lời nhất là **${best.code}** — tiết kiệm ${chatMoney(best.saving)} (tổng còn ${chatMoney(best.total)}).${freeshipNote}\n\nSo sánh các mã:\n${lines.join('\n')}`,
    actions: [
      { label: `Áp mã ${best.code}`, action: `apply-voucher:${best.code}`, primary: true },
      { label: 'Mở giỏ hàng', action: 'open-cart' },
    ],
  };
}

function getCartTotals() {
  const items = getChatCart();
  const subtotal = items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 0), 0);
  if (!items.length) return { items, subtotal: 0, shippingFee: 0, discount: 0, appliedCode: '', total: 0 };
  if (typeof calcCheckoutTotals === 'function') {
    const ct = calcCheckoutTotals(subtotal);
    return { items, subtotal: ct.subtotal, shippingFee: ct.shippingFee, discount: ct.discount, appliedCode: ct.appliedCode, total: ct.total };
  }
  const baseShipping = subtotal >= CHAT_FREE_SHIP_THRESHOLD ? 0 : (CHAT_CONFIG.shippingFee || 30000);
  const code = getChatAppliedVoucher();
  const res = code ? evaluateVoucherForSubtotal(code, subtotal) : null;
  if (res && res.eligible) {
    return { items, subtotal, shippingFee: res.shippingFee, discount: res.discount, appliedCode: code, total: res.total };
  }
  return { items, subtotal, shippingFee: baseShipping, discount: 0, appliedCode: '', total: subtotal + baseShipping };
}

function describeCart() {
  const summary = getCartTotals();
  if (!summary.items.length) {
    return { text: 'Giỏ hàng của bạn hiện đang trống. Bạn có thể chọn sản phẩm trên cửa hàng hoặc nhờ mình tìm mẫu Gundam phù hợp.', kind: 'cart' };
  }
  const lines = summary.items.map((item, index) => `${index + 1}. ${item.name} × ${Number(item.quantity) || 0} — ${chatMoney((Number(item.price) || 0) * (Number(item.quantity) || 0))}`);
  const discountLine = summary.discount > 0 ? `\nGiảm giá (${summary.appliedCode}): -${chatMoney(summary.discount)}` : '';
  const shipLabel = summary.shippingFee === 0 ? 'Miễn phí' : chatMoney(summary.shippingFee);
  const best = !summary.appliedCode ? findBestVoucherForSubtotal(summary.subtotal) : null;
  const voucherHint = best ? `\n\n💡 Gợi ý mã lời nhất: ${best.code} (tiết kiệm thêm ${chatMoney(best.saving)}).` : '';
  const actions = [{ label: 'Mở giỏ hàng', action: 'open-cart', primary: true }];
  if (best) actions.unshift({ label: `Áp mã ${best.code}`, action: `apply-voucher:${best.code}`, primary: true });
  return {
    kind: 'cart',
    text: `Giỏ hàng hiện có ${summary.items.length} loại sản phẩm:\n${lines.join('\n')}\n\nTạm tính: ${chatMoney(summary.subtotal)}\nPhí vận chuyển: ${shipLabel}${discountLine}\nTổng cộng: ${chatMoney(summary.total)}${voucherHint}`,
    actions,
  };
}

function getProductRecommendation(text) {
  const normalized = normText(text);
  const budget = parseChatMoney(normalized);
  const category = (normalized.match(/\b(hg|rg|mg|pg|sd)\b/) || [])[1]?.toUpperCase() || null;
  const beginner = chatIncludes(normalized, ['nguoi moi', 'moi choi', 'lan dau', 'de lap rap', 'de choi']);
  const criteria = { maxPrice: budget || undefined, category: category || (beginner ? 'HG' : undefined) };
  let candidates = getChatProducts().filter(p => p.status === 'preorder' || Number(p.stock) > 0);
  if (criteria.maxPrice) candidates = candidates.filter(p => Number(p.price) <= criteria.maxPrice);
  if (criteria.category) candidates = candidates.filter(p => String(p.category || '').toUpperCase() === criteria.category);
  candidates.sort((a, b) => Number(a.price) - Number(b.price));

  const constraints = [];
  if (criteria.category) constraints.push(`dòng ${criteria.category}`);
  if (criteria.maxPrice) constraints.push(`dưới ${chatMoney(criteria.maxPrice)}`);
  if (beginner) constraints.push('phù hợp người mới bắt đầu');
  const label = constraints.length ? constraints.join(', ') : 'theo mức giá dễ tiếp cận';
  return {
    candidates: candidates.slice(0, 4),
    text: candidates.length
      ? `Dựa trên nhu cầu ${label}, mình đề xuất các mẫu sau. Bạn có thể mở chi tiết từng sản phẩm để xem mô tả trước khi mua.`
      : `Mình chưa tìm thấy sản phẩm còn hàng phù hợp với ${label}. Bạn có thể tăng ngân sách hoặc chọn cấp độ khác.`,
  };
}

function findComparisonPair(text) {
  const mentioned = getMentionedProducts(text);
  if (mentioned.length >= 2) return mentioned.slice(0, 2);
  if (chatSession.flow?.type === 'compare' && chatSession.flow.firstProductId) {
    const first = getChatProducts().find(p => String(p.id) === String(chatSession.flow.firstProductId));
    const second = mentioned.find(p => String(p.id) !== String(first?.id));
    if (first && second) return [first, second];
  }
  return mentioned;
}

function buildComparisonReply(first, second) {
  return {
    kind: 'compare',
    text: `So sánh ${first.name} và ${second.name} theo dữ liệu hiện có trên cửa hàng:`,
    productIds: [first.id, second.id],
  };
}

function getAssistantSuggestions() {
  return [
    'Mã giảm giá nào lời nhất?',
    'Kệ cao 20cm để vừa mẫu nào?',
    'Xem sản phẩm yêu thích',
    'Tư vấn Gundam cho người mới',
    'Tra cứu đơn hàng',
  ];
}

function buildAssistantReply(messageRaw) {
  const text = normText(messageRaw);
  const code = isChatOrderCode(messageRaw);

  if (!text) return { text: 'Bạn hãy nhập câu hỏi để mình hỗ trợ nhé.' };

  // Handle explicit multi-turn flows first.
  if (chatSession.flow?.type === 'recommend') {
    const newTopic = getMentionedProducts(messageRaw).length > 0 || chatIncludes(text, ['huy don', 'so sanh', 'don hang', 'gio hang', 'cart', 'thanh toan', 'phi ship', 'van chuyen', 'tra cuu', 'tim san pham', 'tim ']);
    const merged = `${chatSession.flow.original || ''} ${messageRaw}`.trim();
    const mergedText = normText(merged);
    const hasBudget = Boolean(parseChatMoney(merged));
    const hasGrade = Boolean((mergedText.match(/\b(hg|rg|mg|pg|sd)\b/) || [])[1]);
    const isBeginner = chatIncludes(mergedText, ['nguoi moi', 'moi choi', 'lan dau']);
    if (!newTopic && (hasBudget || hasGrade || isBeginner)) {
      const recommendation = getProductRecommendation(merged);
      chatSession.flow = null;
      return createProductReply(recommendation.candidates, 'Gợi ý sản phẩm', recommendation.text);
    }
    if (!newTopic) {
      chatSession.flow.original = merged;
      return { text: 'Bạn muốn chi khoảng bao nhiêu và thích dòng nào (HG, RG, MG hay PG)? Ví dụ: “dưới 500k, dòng HG”.' };
    }
    chatSession.flow = null;
  }

  if (chatSession.flow?.type === 'compare') {
    const pair = findComparisonPair(messageRaw);
    if (pair.length >= 2) {
      chatSession.flow = null;
      return buildComparisonReply(pair[0], pair[1]);
    }
    const mentioned = getMentionedProducts(messageRaw);
    if (mentioned.length === 1 && !chatSession.flow.firstProductId) {
      chatSession.flow.firstProductId = mentioned[0].id;
      return { text: `Mình đã chọn ${mentioned[0].name}. Bạn gửi tên sản phẩm thứ hai để mình so sánh nhé.` };
    }
    const startsAnotherTopic = chatIncludes(text, ['gio hang', 'cart', 'don hang', 'tra cuu', 'huy don', 'thanh toan', 'phi ship', 'van chuyen', 'huong dan dat hang', 'tu van', 'goi y', 'tim ', 'gia', 'con hang', 'het hang']);
    if (startsAnotherTopic) chatSession.flow = null;
    else return { text: 'Bạn gửi tên hai mẫu Gundam muốn so sánh, ví dụ: “So sánh Freedom Gundam và Unicorn Gundam”.' };
  }

  // Support ticket lookup (HTxxxxxx).
  const ticketCode = isChatTicketCode(messageRaw);
  if (ticketCode) {
    const ticket = findCurrentUserSupportTicketByCode(ticketCode);
    if (!ticket) {
      return {
        text: `Mình không tìm thấy phiếu hỗ trợ ${ticketCode} thuộc tài khoản hiện tại. Bạn kiểm tra lại mã phiếu hoặc mở Trung tâm Hỗ trợ nhé.`,
        actions: [{ label: '🛠️ Mở trang Hỗ trợ', action: 'open-support', primary: true }],
      };
    }
    return {
      kind: 'support-ticket',
      ticket,
      text: `Đây là thông tin phiếu hỗ trợ ${ticket.code || ticket.id} của bạn.`,
      actions: [{ label: '🛠️ Mở trang Hỗ trợ', action: 'open-support' }],
    };
  }

  // Report delivery/product issue -> link directly to #support (prefill orderCode if present).
  if (chatIncludes(text, [
    'bi hong', 'hang hong', 'hang bi hong', 'mop hop', 'vo hop', 'gay chi tiet',
    'giao cham', 'giao tre', 'cham tre', 'chua nhan duoc hang', 'chua thay giao',
    'thieu phu kien', 'sai phu kien', 'giao nham', 'giao sai', 'bao su co',
    'khieu nai', 'phieu ho tro', 'trung tam ho tro', 'ho tro khach hang', 'muon doi tra', 'doi tra', 'hoan tien',
  ])) {
    const targetOrder = code || chatSession.lastOrderCode || '';
    const actionId = targetOrder ? `open-support:${targetOrder}` : 'open-support';
    const orderNote = targetOrder
      ? ` Mình đã chuẩn bị sẵn mã đơn ${targetOrder} khi bạn bấm mở trang.`
      : ' Bạn có thể chọn nhanh đơn hàng hoặc nhập mã đơn trong biểu mẫu.';
    return {
      text: `Rất tiếc về trải nghiệm chưa tốt của bạn! Bạn hãy gửi phiếu tại Trung tâm Hỗ trợ Khách hàng để shop tiếp nhận và xử lý nhanh (đổi mới, kiểm tra vận chuyển hoặc hoàn tiền).${orderNote}`,
      actions: [
        { label: targetOrder ? `🛠️ Báo sự cố đơn ${targetOrder}` : '🛠️ Mở trang Báo sự cố', action: actionId, primary: true },
        { label: 'Xem đơn hàng', action: 'open-orders' },
      ],
    };
  }

  // Multi-turn compare & ordinal references ("so sánh các mẫu này", "so sánh mẫu 1 với mẫu 2").
  if (chatIncludes(text, ['so sanh', 'khac nhau', 'nen chon mau nao', 'mau nao tot hon'])) {
    const refPair = resolveProductReferences(messageRaw);
    const pair = findComparisonPair(messageRaw);
    if (pair.length >= 2) return buildComparisonReply(pair[0], pair[1]);
    if (refPair.length >= 2) return buildComparisonReply(refPair[0], refPair[1]);
    if (chatIncludes(text, ['cac mau nay', 'hai mau nay', '2 mau nay', 'mau vua goi y'])) {
      const last = getLastRecommendedProducts();
      if (last.length >= 2) return buildComparisonReply(last[0], last[1]);
    }
    if (pair.length === 1 && refPair.length === 1 && String(pair[0].id) !== String(refPair[0].id)) {
      return buildComparisonReply(pair[0], refPair[0]);
    }
    if (pair.length === 1) {
      chatSession.flow = { type: 'compare', firstProductId: pair[0].id };
      return { text: `Mình đã tìm thấy ${pair[0].name}. Bạn cho mình tên mẫu thứ hai để so sánh nhé.` };
    }
    if (refPair.length === 1) {
      chatSession.flow = { type: 'compare', firstProductId: refPair[0].id };
      return { text: `Mình đã chọn ${refPair[0].name}. Bạn muốn so sánh với mẫu nào tiếp theo?` };
    }
    chatSession.flow = { type: 'compare', firstProductId: null };
    return { text: 'Bạn muốn so sánh hai mẫu nào? Hãy gửi tên cả hai sản phẩm, ví dụ: “So sánh Freedom Gundam và Unicorn Gundam”.' };
  }

  // Multi-turn follow-up on previously suggested products ("mẫu đầu tiên còn hàng không?", "mẫu 2 giá bao nhiêu?", "tìm mẫu cùng dòng").
  if (chatIncludes(text, ['mau cung dong', 'mau tuong tu', 'tim mau tuong tu'])) {
    const last = getLastRecommendedProducts();
    if (last.length) {
      const related = getRelatedProducts(last[0], 4);
      if (related.length) return createProductReply(related, `Mẫu tương tự ${last[0].name}`);
    }
  }
  const refProducts = resolveProductReferences(messageRaw);
  if (refProducts.length === 1) {
    const target = refProducts[0];
    if (chatIncludes(text, ['con hang', 'het hang', 'ton kho', 'con khong', 'co san'])) {
      return createProductReply([target], 'Kiểm tra tồn kho', `${target.name} hiện ${productStockLabel(target)}. Giá bán: ${productPriceLabel(target)}.`);
    }
    if (chatIncludes(text, ['gia', 'bao nhieu', 'giam gia', 'khuyen mai', 'thong tin', 'chi tiet'])) {
      return createProductReply([target], 'Thông tin sản phẩm', `${target.name} (${target.category || 'Chưa phân loại'}) hiện có giá ${productPriceLabel(target)}. Tình trạng: ${productStockLabel(target)}.`);
    }
    return createProductReply([target], 'Sản phẩm bạn đang hỏi', `${target.name} (${target.category || 'Chưa phân loại'}) — Giá: ${productPriceLabel(target)} • Tình trạng: ${productStockLabel(target)}.`);
  }

  // Order cancellation with a confirmation step.
  if (chatIncludes(text, ['huy don', 'huy don hang', 'cancel order', 'muon huy'])) {
    if (!getChatCurrentUsername()) {
      return { text: 'Bạn cần đăng nhập bằng tài khoản đã đặt đơn để chatbot kiểm tra quyền hủy đơn.', actions: [{ label: 'Đăng nhập', action: 'login', primary: true }] };
    }
    if (code) {
      const order = findCurrentUserOrderByCode(code);
      if (!order) return { text: `Mình không tìm thấy đơn ${code} thuộc tài khoản đang đăng nhập. Bạn kiểm tra lại mã đơn nhé.` };
      const canCancel = typeof canCustomerCancel === 'function' ? canCustomerCancel(order.status) : ['pending', 'confirmed'].includes(order.status);
      if (!canCancel) {
        return { text: `Đơn ${order.code} hiện ở trạng thái “${formatChatStatus(order.status)}” nên không thể hủy trực tiếp. Theo quy tắc hiện tại, khách chỉ được hủy khi đơn đang chờ xác nhận hoặc đã xác nhận.` };
      }
      chatSession.pendingCancelOrderId = order.id;
      return {
        kind: 'cancel-confirm',
        order: orderSummaryForChat(order),
        text: `Bạn xác nhận muốn hủy đơn ${order.code}? Thao tác này sẽ cập nhật trạng thái đơn thành “Đã hủy”.`,
      };
    }
    return { text: 'Bạn gửi mã đơn hàng (ví dụ OD12345678) để mình kiểm tra điều kiện hủy. Bạn cần đăng nhập bằng đúng tài khoản đã đặt đơn.' };
  }

  // Explain order status labels even when the customer has not supplied a code.
  const statusHelp = [
    { keys: ['cho xac nhan', 'pending'], label: 'Chờ xác nhận', detail: 'Đơn đã được tạo và đang chờ người quản trị kiểm tra, xác nhận.' },
    { keys: ['da xac nhan', 'confirmed'], label: 'Đã xác nhận', detail: 'Cửa hàng đã xác nhận đơn và sẽ tiếp tục chuẩn bị hàng.' },
    { keys: ['dong goi', 'packing'], label: 'Đóng gói', detail: 'Đơn đang được chuẩn bị và đóng gói trước khi bàn giao vận chuyển.' },
    { keys: ['dang giao', 'shipping'], label: 'Đang giao', detail: 'Đơn đã chuyển sang giai đoạn giao hàng. Website hiện không cung cấp vị trí shipper theo thời gian thực.' },
    { keys: ['da giao', 'delivered'], label: 'Đã giao', detail: 'Đơn được ghi nhận là đã giao hoàn tất.' },
    { keys: ['da huy', 'cancelled'], label: 'Đã hủy', detail: 'Đơn đã được hủy và không tiếp tục xử lý giao hàng.' },
  ];
  if (chatIncludes(text, ['nghia la gi', 'la gi', 'y nghia', 'trang thai']) && !code) {
    const match = statusHelp.find(item => chatIncludes(text, item.keys));
    if (match) return { text: `Trạng thái “${match.label}”: ${match.detail}` };
  }

  // Order lookup and status.
  if (code || chatIncludes(text, ['tra cuu don', 'kiem tra don', 'don hang cua toi', 'trang thai don', 'don cua toi', 'theo doi don', 'don hang'])) {
    if (!getChatCurrentUsername()) {
      return { text: 'Bạn cần đăng nhập để tra cứu đơn hàng. Chatbot chỉ hiển thị đơn thuộc tài khoản hiện tại.', actions: [{ label: 'Đăng nhập', action: 'login', primary: true }] };
    }
    if (!code && !chatSession.lastOrderCode) {
      return { text: 'Bạn gửi mã đơn hàng (ví dụ OD12345678) để mình tra cứu nhé. Mã đơn có trong thông báo đặt hàng thành công.' };
    }
    const lookupCode = code || chatSession.lastOrderCode;
    const order = findCurrentUserOrderByCode(lookupCode);
    if (!order) return { text: `Mình không tìm thấy đơn ${lookupCode} thuộc tài khoản đang đăng nhập. Hãy kiểm tra mã đơn hoặc đăng nhập đúng tài khoản đã đặt.` };
    chatSession.lastOrderCode = order.code;
    return { kind: 'order', order: orderSummaryForChat(order), text: `Đây là thông tin đơn ${order.code} của bạn.` };
  }

  // Cart and totals.
  if (chatIncludes(text, ['gio hang', 'cart', 'san pham trong gio', 'tong tien gio', 'tong cong gio'])) {
    return describeCart();
  }
  if (chatIncludes(text, ['tong tien', 'het bao nhieu', 'tinh tien', 'tam tinh', 'thanh tien'])) {
    const summary = getCartTotals();
    if (!summary.items.length) return { text: 'Giỏ hàng đang trống nên chưa có tổng tiền. Bạn hãy thêm sản phẩm rồi mình sẽ tính giúp nhé.', actions: [{ label: 'Mở cửa hàng', action: 'home' }] };
    return { text: `Mình đã tính theo giỏ hàng hiện tại:\nTạm tính: ${chatMoney(summary.subtotal)}\nPhí vận chuyển: ${chatMoney(summary.shippingFee)}\nTổng cộng: ${chatMoney(summary.total)}.`, kind: 'cart', actions: [{ label: 'Mở giỏ hàng', action: 'open-cart', primary: true }] };
  }

  // Guided checkout.
  if (chatIncludes(text, ['huong dan dat hang', 'cach dat hang', 'dat hang nhu the nao', 'muon dat hang', 'bat dau dat hang', 'dat hang', 'checkout', 'mua hang nhu the nao'])) {
    const summary = getCartTotals();
    const opening = summary.items.length
      ? `Giỏ hàng của bạn đang có ${summary.items.length} loại sản phẩm, tổng thanh toán dự kiến ${chatMoney(summary.total)}.`
      : 'Trước tiên, bạn hãy thêm sản phẩm vào giỏ hàng.';
    return {
      kind: 'checkout-guide',
      text: `${opening}\n\nCác bước đặt hàng:\n1. Mở giỏ hàng và kiểm tra sản phẩm, số lượng.\n2. Nhập họ tên, số điện thoại và địa chỉ nhận hàng.\n3. Chọn COD hoặc Chuyển khoản ngân hàng (QR).\n4. Nhấn “XÁC NHẬN ĐẶT HÀNG”. Nếu chọn QR, website sẽ hiển thị mã QR để bạn quét.\n5. Sau khi tạo đơn thành công, ghi lại mã đơn và vào mục Đơn hàng để theo dõi.\n\nVì thông tin cá nhân không nên gửi trong khung chat, bạn hãy nhập trực tiếp tại trang thanh toán.`,
      actions: [{ label: 'Mở giỏ hàng / thanh toán', action: 'open-cart', primary: true }],
    };
  }

  // Payment and shipping help.
  if (chatIncludes(text, ['ma giam gia', 'voucher', 'khuyen mai', 'freeship', 'mien phi ship', 'mien phi van chuyen', 'ma nao loi'])) {
    return describeBestVoucher();
  }
  if (chatIncludes(text, ['phi ship', 'phi van chuyen', 'ship bao nhieu', 'giao hang mat bao lau', 'van chuyen'])) {
    const summary = getCartTotals();
    const extra = summary.subtotal > 0
      ? (summary.subtotal >= CHAT_FREE_SHIP_THRESHOLD
        ? `\nĐơn hàng hiện tại (${chatMoney(summary.subtotal)}) đã được miễn phí vận chuyển!`
        : `\nBạn chỉ cần mua thêm ${chatMoney(CHAT_FREE_SHIP_THRESHOLD - summary.subtotal)} để được miễn phí vận chuyển hoặc nhập mã FREESHIP.`)
      : '';
    return {
      text: `Phí vận chuyển là ${chatMoney(CHAT_CONFIG.shippingFee || 30000)} cho đơn dưới ${chatMoney(CHAT_FREE_SHIP_THRESHOLD)}, và **miễn phí vận chuyển** cho đơn từ ${chatMoney(CHAT_FREE_SHIP_THRESHOLD)} trở lên (hoặc khi dùng mã FREESHIP).${extra}`,
      actions: [{ label: 'Áp mã FREESHIP', action: 'apply-voucher:FREESHIP', primary: true }, { label: 'Mở giỏ hàng', action: 'open-cart' }],
    };
  }
  if (chatIncludes(text, ['thanh toan', 'cod', 'chuyen khoan', 'qr', 'ma qr'])) {
    const bank = getChatAppState().bankInfo || {};
    return {
      text: `Website hiện hỗ trợ hai phương thức:\n• COD: thanh toán khi nhận hàng.\n• Chuyển khoản ngân hàng (QR): chọn phương thức chuyển khoản tại trang thanh toán, website hiển thị mã QR theo thông tin ngân hàng đã cấu hình.\n\nLưu ý: QR hiện là bước hiển thị thông tin chuyển khoản; chatbot không thể tự xác nhận biến động số dư. Bạn cần thực hiện và xác nhận theo hướng dẫn hiển thị trên website.${bank.name ? `\nNgân hàng đang cấu hình: ${bank.name}.` : ''}`,
      actions: [{ label: 'Mở giỏ hàng', action: 'open-cart', primary: true }],
    };
  }

  // Wishlist (yêu thích)
  if (chatIncludes(text, ['yeu thich', 'wishlist', 'da thich', 'da luu', 'tha tim'])) {
    const wished = getChatWishlistProducts();
    if (!wished.length) {
      return {
        text: 'Danh sách yêu thích của bạn hiện đang trống. Bạn có thể bấm nút ♡ Thích ngay trên thẻ sản phẩm hoặc trong cửa hàng để lưu lại các mẫu Gundam ưng ý nhé.',
        actions: [{ label: 'Khám phá sản phẩm', action: 'home' }],
      };
    }
    return {
      ...createProductReply(wished.slice(0, 6), `Sản phẩm yêu thích (${wished.length})`, `Bạn đang lưu ${wished.length} mẫu Gundam trong danh sách yêu thích:`),
      actions: [{ label: 'Mở trang Yêu thích', action: 'open-wishlist', primary: true }],
    };
  }

  // Reviews / ratings (đánh giá sao)
  if (chatIncludes(text, ['danh gia', 'may sao', 'review', 'binh luan', 'diem sao', 'nhan xet'])) {
    const mentioned = getMentionedProducts(messageRaw);
    if (mentioned.length >= 1) {
      const p = mentioned[0];
      const info = getChatProductReviewSummary(p.id);
      if (!info.count) {
        return createProductReply([p], 'Đánh giá sản phẩm', `${p.name} hiện chưa có đánh giá nào. Bạn có thể mở trang chi tiết để là người đầu tiên nhận xét!`);
      }
      const latest = info.list[0];
      return createProductReply([p], `Đánh giá ${p.name}`, `${p.name} đang đạt **${info.avg} / 5 ★** từ ${info.count} đánh giá.\nMới nhất (${latest.author}): “${latest.text}”`);
    }
    return { text: 'Bạn gửi tên mẫu Gundam muốn xem đánh giá nhé, ví dụ: “Đánh giá Freedom Gundam”.' };
  }

  // Dimensions / display cabinet / shelf advice
  if (chatIncludes(text, ['kich thuoc', 'chieu cao', 'chieu ngang', 'cao bao nhieu', 'rong bao nhieu', 'ke cao', 'tu kinh', 'trung bay', 'vua ke', 'de vua', 'co vua'])) {
    const mentioned = getMentionedProducts(messageRaw);
    if (mentioned.length >= 2) {
      const d1 = parseProductDimensions(mentioned[0]);
      const d2 = parseProductDimensions(mentioned[1]);
      return {
        text: `So sánh kích thước:\n• ${mentioned[0].name}: cao ${d1.height ? d1.height + ' cm' : 'chưa rõ'}, ngang ${d1.width ? d1.width + ' cm' : 'chưa rõ'}${d1.recommended ? ` (${d1.recommended})` : ''}\n• ${mentioned[1].name}: cao ${d2.height ? d2.height + ' cm' : 'chưa rõ'}, ngang ${d2.width ? d2.width + ' cm' : 'chưa rõ'}${d2.recommended ? ` (${d2.recommended})` : ''}`,
      };
    }
    if (mentioned.length === 1) {
      const p = mentioned[0];
      const d = parseProductDimensions(p);
      return createProductReply(
        [p],
        `Kích thước ${p.name}`,
        `Thông số trưng bày của ${p.name}:\n• Chiều cao: ${d.height ? '~' + d.height + ' cm' : 'chưa ghi rõ'}\n• Chiều ngang: ${d.width ? '~' + d.width + ' cm' : 'chưa ghi rõ'}${d.recommended ? `\n• Khuyến nghị: ${d.recommended}` : ''}`
      );
    }
    const maxH = parseHeightLimitCm(messageRaw);
    if (maxH) {
      const fitted = getChatProducts()
        .map(p => ({ p, dim: parseProductDimensions(p) }))
        .filter(x => x.dim.height !== null && x.dim.height <= maxH)
        .sort((a, b) => b.dim.height - a.dim.height)
        .map(x => x.p);
      if (!fitted.length) {
        return { text: `Mình chưa tìm thấy mẫu nào có chiều cao dưới ${maxH} cm trong dữ liệu hiện tại. Bạn thử tăng chiều cao kệ (ví dụ 15–20 cm) nhé.` };
      }
      return createProductReply(fitted.slice(0, 6), `Mẫu vừa kệ cao ${maxH} cm`, `Có ${fitted.length} mẫu Gundam cao từ ${maxH} cm trở xuống (đang hiển thị các mẫu sát kích thước kệ nhất):`);
    }
    return { text: 'Bạn cho mình biết chiều cao kệ/tủ kính (ví dụ: “kệ cao 20 cm để vừa mẫu nào?”) hoặc tên mẫu Gundam muốn xem kích thước nhé!' };
  }

  // Product stock availability.
  if (chatIncludes(text, ['con hang', 'het hang', 'ton kho', 'preorder', 'dat truoc'])) {
    const mentioned = getMentionedProducts(messageRaw);
    if (mentioned.length) {
      const p = mentioned[0];
      return createProductReply([p], 'Tình trạng sản phẩm', `${p.name}: ${productStockLabel(p)}. Giá hiện tại: ${productPriceLabel(p)}.`);
    }
    const products = findProducts(messageRaw);
    if (products.length) return createProductReply(products, 'Danh sách theo tình trạng kho');
    return { text: 'Bạn gửi tên sản phẩm để mình kiểm tra tồn kho hoặc trạng thái đặt trước nhé.' };
  }

  // Recommendation intent.
  if (chatIncludes(text, ['tu van', 'goi y', 'nen mua', 'chon mau', 'mau nao phu hop', 'nguoi moi', 'moi choi'])) {
    const recommendation = getProductRecommendation(messageRaw);
    const hasBudget = Boolean(parseChatMoney(text));
    const hasGrade = Boolean((text.match(/\b(hg|rg|mg|pg|sd)\b/) || [])[1]);
    const beginner = chatIncludes(text, ['nguoi moi', 'moi choi', 'lan dau']);
    if (!hasBudget && !hasGrade && !beginner) {
      chatSession.flow = { type: 'recommend', original: messageRaw };
      return { text: 'Mình có thể tư vấn theo ngân sách và cấp độ. Bạn muốn chi khoảng bao nhiêu? Bạn thích dòng HG, RG, MG hay PG? Ví dụ: “dưới 500k, HG”.' };
    }
    return createProductReply(recommendation.candidates, 'Gợi ý sản phẩm', recommendation.text);
  }

  // Natural-language product search.
  const mentioned = getMentionedProducts(messageRaw);
  const looksLikeProductQuery = mentioned.length > 0 || chatIncludes(text, [
    'tim san pham', 'tim gundam', 'co mau', 'san pham nao', 'gia', 'bao nhieu', 'duoi ', 'tren ',
    'hang giam gia', 'gundam', 'mau hg', 'mau rg', 'mau mg', 'mau pg', 'danh sach san pham',
  ]);
  if (looksLikeProductQuery) {
    if (!mentioned.length && chatIncludes(text, ['gia', 'bao nhieu']) && !parseChatMoney(text) && !/\b(hg|rg|mg|pg|sd)\b/.test(text)) {
      return { text: 'Bạn muốn hỏi giá sản phẩm nào? Hãy gửi tên mẫu Gundam hoặc cấp độ/giới hạn ngân sách để mình tìm chính xác nhé.' };
    }
    if (mentioned.length === 1 && chatIncludes(text, ['gia', 'bao nhieu', 'thong tin', 'chi tiet'])) {
      return createProductReply(mentioned, 'Thông tin sản phẩm', `${mentioned[0].name} (${mentioned[0].category || 'Chưa phân loại'}) hiện có giá ${productPriceLabel(mentioned[0])}. Tình trạng: ${productStockLabel(mentioned[0])}.`);
    }
    const results = findProducts(messageRaw);
    if (!results.length) return { text: 'Mình chưa tìm thấy sản phẩm phù hợp với điều kiện bạn đưa ra. Bạn thử tên khác, thay đổi cấp độ hoặc ngân sách nhé.' };
    return createProductReply(results, 'Kết quả tìm kiếm sản phẩm');
  }

  // Existing FAQ support retained and made more specific.
  if (chatIncludes(text, ['doi tra', 'hoan tien', 'bao hanh', 'chinh sach'])) {
    return { text: 'Bạn có thể xem nội dung chính sách tại mục “Chính sách” ở cuối website. Chatbot hiện chưa có chức năng tự phê duyệt đổi trả/hoàn tiền; trường hợp cụ thể cần được nhân viên xác nhận.' };
  }
  if (chatIncludes(text, ['xin chao', 'chao shop', 'hello', 'hi', 'alo', 'chao'])) {
    return { text: 'Chào bạn! Mình là Gundam Assistant. Mình có thể tìm và tư vấn sản phẩm, so sánh mô hình, kiểm tra giỏ hàng, hướng dẫn thanh toán hoặc tra cứu đơn hàng.' };
  }

  return {
    text: 'Mình chưa hiểu rõ yêu cầu này. Bạn có thể chọn một chủ đề bên dưới hoặc hỏi theo cách tự nhiên, ví dụ: “Tìm Gundam dưới 500k”, “So sánh Freedom và Unicorn”, “Xem giỏ hàng” hoặc “Tra cứu đơn OD12345678”.',
    suggestions: getAssistantSuggestions(),
  };
}

function ensureChatDom() {
  if (document.getElementById('support-chat-launcher')) return;

  const launcher = document.createElement('button');
  launcher.id = 'support-chat-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'Mở trợ lý Gundam Store');
  launcher.innerHTML = '<span class="chat-launcher-icon">✦</span><span class="chat-launcher-label">Chat</span>';
  launcher.addEventListener('click', () => toggleChat(true));

  const panel = document.createElement('section');
  panel.id = 'support-chat-panel';
  panel.className = 'hidden';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Gundam Store Assistant');
  panel.innerHTML = `
    <div class="chat-head">
      <div class="chat-brand-mark" aria-hidden="true">G</div>
      <div class="chat-head-copy">
        <div class="chat-title">Gundam Assistant</div>
        <div class="chat-sub"><span class="chat-online-dot"></span> Trợ lý mua sắm Gundam Store</div>
      </div>
      <div class="chat-head-actions">
        <button class="chat-icon-button" id="support-chat-clear" type="button" title="Xóa lịch sử" aria-label="Xóa lịch sử">⌫</button>
        <button class="chat-icon-button" id="support-chat-close" type="button" title="Đóng chat" aria-label="Đóng chat">×</button>
      </div>
    </div>
    <div class="chat-welcome" id="support-chat-welcome">
      <div class="chat-welcome-kicker">GUNDAM STORE · CUSTOMER CARE</div>
      <div class="chat-welcome-title">Xin chào! Mình có thể giúp gì cho bạn?</div>
      <div class="chat-welcome-text">Tìm mô hình, xem giá, tư vấn lựa chọn hoặc hỗ trợ đơn hàng ngay tại đây.</div>
      <div class="chat-quick-grid" id="support-chat-quick"></div>
    </div>
    <div class="chat-body" id="support-chat-body" aria-live="polite"></div>
    <div class="chat-foot">
      <div class="chat-input-wrap">
        <input id="support-chat-input" type="text" maxlength="${CHAT_CONFIG.maxMessageLength}" placeholder="Nhập câu hỏi của bạn..." autocomplete="off" />
        <button id="support-chat-send" type="button" aria-label="Gửi tin nhắn"><span>➤</span></button>
      </div>
      <div class="chat-foot-note">Không gửi mật khẩu hoặc thông tin thanh toán trong khung chat.</div>
    </div>
  `;

  document.body.appendChild(launcher);
  document.body.appendChild(panel);

  panel.querySelector('#support-chat-close').addEventListener('click', () => toggleChat(false));
  panel.querySelector('#support-chat-clear').addEventListener('click', clearChatHistory);
  const input = panel.querySelector('#support-chat-input');
  panel.querySelector('#support-chat-send').addEventListener('click', sendChatMessage);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendChatMessage();
    }
  });

  renderQuickSuggestions();
  renderChatHistory();
}

function renderQuickSuggestions() {
  const container = document.getElementById('support-chat-quick');
  if (!container) return;
  const choices = [
    { label: 'Tư vấn Gundam', message: 'Tư vấn sản phẩm Gundam cho tôi', icon: '✦' },
    { label: 'Tìm theo giá', message: 'Tìm Gundam dưới 500k', icon: '⌕' },
    { label: 'Đơn hàng', message: 'Tra cứu đơn hàng của tôi', icon: '▣' },
    { label: 'Giỏ hàng', message: 'Xem giỏ hàng của tôi', icon: '▤' },
    { label: 'So sánh mẫu', message: 'Tôi muốn so sánh hai mẫu Gundam', icon: '⇄' },
    { label: 'Kiểm tra tồn kho', message: 'Kiểm tra sản phẩm còn hàng', icon: '✓' },
  ];
  container.replaceChildren();
  choices.forEach(choice => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-quick-chip';
    button.innerHTML = `<span aria-hidden="true">${choice.icon}</span>`;
    const label = document.createElement('span');
    label.textContent = choice.label;
    button.appendChild(label);
    button.addEventListener('click', () => sendChatMessage(choice.message));
    container.appendChild(button);
  });
}

function renderChatHistory() {
  const body = document.getElementById('support-chat-body');
  if (!body) return;
  body.replaceChildren();
  const history = loadChatHistory();
  if (!history.length) {
    const welcome = {
      role: 'bot',
      text: 'Chào bạn! Mình có thể tìm kiếm sản phẩm, tư vấn theo ngân sách, so sánh mô hình, kiểm tra giỏ hàng và hỗ trợ đơn hàng.',
      at: Date.now(),
    };
    // Keep the greeting ephemeral so the user can truly clear conversation history.
    appendChatItem(welcome);
  } else {
    history.forEach(appendChatItem);
  }
  scrollChatToBottom();
}

function appendChatItem(item) {
  const body = document.getElementById('support-chat-body');
  if (!body) return;

  const row = document.createElement('div');
  row.className = `chat-row ${item.role === 'user' ? 'is-user' : 'is-bot'}`;
  if (item.role !== 'user') {
    const avatar = document.createElement('div');
    avatar.className = 'chat-avatar';
    avatar.textContent = 'G';
    row.appendChild(avatar);
  }

  const content = document.createElement('div');
  content.className = 'chat-message-content';
  const bubble = document.createElement('div');
  bubble.className = `chat-msg ${item.role === 'user' ? 'user' : 'bot'}`;
  bubble.textContent = chatSafeParse(JSON.stringify(item.text ?? ''), '');
  content.appendChild(bubble);

  if (item.kind === 'products' && Array.isArray(item.productIds)) {
    const productContainer = document.createElement('div');
    productContainer.className = 'chat-product-list';
    const products = item.productIds.map(id => getChatProducts().find(p => String(p.id) === String(id))).filter(Boolean);
    products.forEach(product => productContainer.appendChild(createChatProductCard(product)));
    if (products.length) content.appendChild(productContainer);
  }

  if (item.kind === 'compare' && Array.isArray(item.productIds)) {
    const products = item.productIds.map(id => getChatProducts().find(p => String(p.id) === String(id))).filter(Boolean);
    if (products.length === 2) content.appendChild(createComparisonCard(products[0], products[1]));
  }

  if (item.kind === 'order' && item.order) content.appendChild(createOrderCard(item.order));
  if (item.kind === 'support-ticket' && item.ticket) content.appendChild(createSupportTicketCard(item.ticket));
  if (item.kind === 'cancel-confirm' && item.order) content.appendChild(createCancelConfirmation(item.order));
  if (item.kind === 'cart') content.appendChild(createCartActionCard());
  if (Array.isArray(item.actions)) content.appendChild(createChatActions(item.actions));
  if (Array.isArray(item.suggestions)) content.appendChild(createChatSuggestionButtons(item.suggestions));
  if (item.role !== 'user' && item.feedback !== false) content.appendChild(createChatFeedback(item.feedbackValue));

  const time = document.createElement('div');
  time.className = 'chat-message-time';
  time.textContent = item.at ? new Date(item.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
  content.appendChild(time);

  row.appendChild(content);
  body.appendChild(row);
}

function createChatProductCard(product) {
  const card = document.createElement('article');
  card.className = 'chat-product-card';
  const img = document.createElement('img');
  img.className = 'chat-product-image';
  img.alt = product.name || 'Gundam';
  img.loading = 'lazy';
  img.src = chatImageUrl(product) || 'https://placehold.co/120x120?text=Gundam';
  img.onerror = () => { img.onerror = null; img.src = 'https://placehold.co/120x120?text=Gundam'; };

  const info = document.createElement('div');
  info.className = 'chat-product-info';
  const name = document.createElement('div');
  name.className = 'chat-product-name';
  name.textContent = product.name || 'Sản phẩm Gundam';
  const meta = document.createElement('div');
  meta.className = 'chat-product-meta';
  const revInfo = getChatProductReviewSummary(product.id);
  const revSuffix = revInfo.count ? ` · ★ ${revInfo.avg} (${revInfo.count})` : '';
  meta.textContent = `${product.category || 'Gundam'} · ${productStockLabel(product)}${revSuffix}`;
  const price = document.createElement('div');
  price.className = 'chat-product-price';
  price.textContent = productPriceLabel(product);
  const actions = document.createElement('div');
  actions.className = 'chat-product-actions';
  const view = document.createElement('button');
  view.type = 'button';
  view.textContent = 'Chi tiết';
  view.addEventListener('click', () => {
    toggleChat(false);
    window.location.hash = `#product-${encodeURIComponent(product.id)}`;
  });
  actions.appendChild(view);
  const canAdd = product.status === 'preorder' || Number(product.stock) > 0;
  if (canAdd && typeof window.addToCart === 'function') {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'is-primary';
    add.textContent = product.status === 'preorder' ? 'Đặt trước' : 'Thêm giỏ';
    add.addEventListener('click', () => window.addToCart(product.id));
    actions.appendChild(add);
  }
  const wishBtn = document.createElement('button');
  wishBtn.type = 'button';
  const updateWishBtn = () => {
    const wished = getChatWishlistIds().includes(String(product.id));
    wishBtn.textContent = wished ? '♥ Đã thích' : '♡ Thích';
    wishBtn.style.color = wished ? '#ef4444' : '';
  };
  updateWishBtn();
  wishBtn.addEventListener('click', () => {
    toggleChatWishlist(product.id);
    updateWishBtn();
  });
  actions.appendChild(wishBtn);
  info.append(name, meta, price, actions);
  card.append(img, info);
  return card;
}

function createComparisonCard(first, second) {
  const wrapper = document.createElement('div');
  wrapper.className = 'chat-compare-card';
  const table = document.createElement('table');
  const rows = [
    ['Tiêu chí', first.name, second.name],
    ['Phân loại', first.category || '—', second.category || '—'],
    ['Giá hiện tại', chatMoney(first.price), chatMoney(second.price)],
    ['Giá gốc', chatMoney(first.originalPrice || first.price), chatMoney(second.originalPrice || second.price)],
    ['Tình trạng', productStockLabel(first), productStockLabel(second)],
  ];
  rows.forEach((values, index) => {
    const tr = document.createElement('tr');
    values.forEach((value, cellIndex) => {
      const cell = document.createElement(index === 0 || cellIndex === 0 ? 'th' : 'td');
      cell.textContent = String(value);
      tr.appendChild(cell);
    });
    table.appendChild(tr);
  });
  wrapper.appendChild(table);
  return wrapper;
}

function createOrderCard(order) {
  const card = document.createElement('div');
  card.className = 'chat-order-card';
  const title = document.createElement('div');
  title.className = 'chat-order-title';
  title.textContent = `Đơn ${order.code || ''}`;
  const status = document.createElement('span');
  status.className = `chat-order-status status-${order.status || 'unknown'}`;
  status.textContent = formatChatStatus(order.status);
  const total = document.createElement('div');
  total.className = 'chat-order-total';
  total.textContent = `Tổng thanh toán: ${chatMoney(order.totals?.total)}`;
  const method = document.createElement('div');
  method.className = 'chat-order-meta';
  method.textContent = `Thanh toán: ${order.paymentMethod || 'Chưa rõ'} · ${order.createdAt ? new Date(order.createdAt).toLocaleString('vi-VN') : ''}`;
  const items = document.createElement('div');
  items.className = 'chat-order-items';
  (order.items || []).forEach(item => {
    const line = document.createElement('div');
    line.textContent = `${item.name} × ${item.quantity} — ${chatMoney(item.price * item.quantity)}`;
    items.appendChild(line);
  });
  card.append(title, status, total, method, items);
  return card;
}

function createCancelConfirmation(order) {
  const card = document.createElement('div');
  card.className = 'chat-confirm-card';
  const note = document.createElement('div');
  note.textContent = `Xác nhận hủy đơn ${order.code}?`;
  const actions = document.createElement('div');
  actions.className = 'chat-action-row';
  const yes = document.createElement('button');
  yes.type = 'button';
  yes.className = 'chat-action-danger';
  yes.textContent = 'Xác nhận hủy';
  yes.addEventListener('click', () => confirmChatOrderCancellation(order.code));
  const no = document.createElement('button');
  no.type = 'button';
  no.textContent = 'Không hủy';
  no.addEventListener('click', () => {
    chatSession.pendingCancelOrderId = null;
    pushChatMessage('bot', 'Mình đã giữ nguyên đơn hàng của bạn.');
  });
  actions.append(yes, no);
  card.append(note, actions);
  return card;
}

function createCartActionCard() {
  const card = document.createElement('div');
  card.className = 'chat-cart-summary';
  const summary = getCartTotals();
  const line = document.createElement('div');
  line.textContent = `Tạm tính ${chatMoney(summary.subtotal)} · Phí ship ${chatMoney(summary.shippingFee)} · Tổng ${chatMoney(summary.total)}`;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'is-primary';
  button.textContent = 'Mở giỏ hàng';
  button.addEventListener('click', () => runChatAction('open-cart'));
  card.append(line, button);
  return card;
}

function createChatActions(actions) {
  const row = document.createElement('div');
  row.className = 'chat-action-row';
  actions.forEach(action => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = action.label || 'Mở';
    if (action.primary) button.classList.add('is-primary');
    button.addEventListener('click', () => runChatAction(action.action));
    row.appendChild(button);
  });
  return row;
}

function createChatFeedback(currentValue) {
  const row = document.createElement('div');
  row.className = 'chat-feedback-row';
  const label = document.createElement('span');
  label.textContent = currentValue ? 'Cảm ơn bạn đã đánh giá!' : 'Câu trả lời này có hữu ích không?';
  row.appendChild(label);
  if (currentValue) return row;
  [['yes', '👍 Hữu ích'], ['no', '👎 Chưa hữu ích']].forEach(([value, text]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      const key = 'gundamChatFeedback:v1';
      const data = chatSafeParse(localStorage.getItem(key), []);
      data.push({ value, at: Date.now(), account: chatIdentity() });
      try { localStorage.setItem(key, JSON.stringify(data.slice(-300))); } catch {}
      label.textContent = 'Cảm ơn bạn đã đánh giá!';
      row.querySelectorAll('button').forEach(item => item.remove());
    });
    row.appendChild(button);
  });
  return row;
}

function createChatSuggestionButtons(suggestions) {
  const row = document.createElement('div');
  row.className = 'chat-suggestion-row';
  suggestions.forEach(suggestion => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-suggestion';
    button.textContent = suggestion;
    button.addEventListener('click', () => sendChatMessage(suggestion));
    row.appendChild(button);
  });
  return row;
}

function runChatAction(action) {
  if (typeof action === 'string' && action.startsWith('open-support')) {
    const orderCode = action.includes(':') ? action.split(':').slice(1).join(':').trim() : '';
    toggleChat(false);
    if (typeof window.openSupportForOrder === 'function') {
      window.openSupportForOrder(orderCode);
    } else {
      window.location.hash = orderCode ? `#support?order=${encodeURIComponent(orderCode)}` : '#support';
      if (typeof render === 'function') render();
    }
    return;
  }
  if (typeof action === 'string' && action.startsWith('apply-voucher:')) {
    const code = action.split(':')[1]?.trim().toUpperCase();
    if (code) {
      try { localStorage.setItem('appliedVoucher', code); } catch {}
      if (typeof showToast === 'function') showToast(`Đã áp dụng mã ${code}!`, 'success');
    }
    toggleChat(false);
    window.location.hash = '#cart';
    if (typeof showCart === 'function') showCart();
    return;
  }
  switch (action) {
    case 'open-wishlist':
      toggleChat(false);
      if (typeof showWishlist === 'function') showWishlist(document.getElementById('wishlist-nav-item'));
      else window.location.hash = '#wishlist';
      break;
    case 'open-cart':
      toggleChat(false);
      window.location.hash = '#cart';
      break;
    case 'open-orders':
      toggleChat(false);
      window.location.hash = '#orders';
      break;
    case 'home':
      toggleChat(false);
      window.location.hash = '';
      break;
    case 'login':
      if (typeof window.openModal === 'function') window.openModal();
      else pushChatMessage('bot', 'Bạn hãy mở nút Đăng nhập trên thanh điều hướng để tiếp tục.');
      break;
    default:
      break;
  }
}

function confirmChatOrderCancellation(orderCode) {
  const order = findCurrentUserOrderByCode(orderCode);
  chatSession.pendingCancelOrderId = null;
  const cancelFn = typeof cancelOrderByCustomer === 'function' ? cancelOrderByCustomer : window.cancelOrderByCustomer;
  if (!order || typeof cancelFn !== 'function') {
    pushChatMessage('bot', 'Không thể xác định đơn hàng hoặc bạn không có quyền thao tác. Bạn vui lòng tra cứu lại đơn.');
    return;
  }
  // Re-check ownership and cancellable status in orders.js at the moment of action.
  const result = cancelFn(order.id);
  if (!result?.ok) {
    pushChatMessage('bot', result?.message || 'Không thể hủy đơn ở trạng thái hiện tại.');
    return;
  }
  pushChatMessage('bot', `Đã hủy đơn ${order.code} thành công. Trạng thái hiện tại: Đã hủy. Bạn có thể xem lại trong mục Đơn hàng.`);
  if (window.location.hash === '#orders' && typeof window.showOrders === 'function') window.showOrders();
}

function sendChatMessage(messageOverride) {
  if (chatSending) return;
  const input = document.getElementById('support-chat-input');
  const message = String(messageOverride ?? input?.value ?? '').trim();
  if (!message) return;
  if (message.length > CHAT_CONFIG.maxMessageLength) {
    pushChatMessage('bot', `Tin nhắn quá dài. Bạn vui lòng rút gọn dưới ${CHAT_CONFIG.maxMessageLength} ký tự.`);
    return;
  }

  const now = Date.now();
  if (now - chatLastSentAt < CHAT_CONFIG.minSendIntervalMs) return;
  chatSendTimestamps = chatSendTimestamps.filter(timestamp => now - timestamp < CHAT_CONFIG.rateWindowMs);
  if (chatSendTimestamps.length >= CHAT_CONFIG.maxMessagesPerWindow) {
    pushChatMessage('bot', 'Bạn gửi tin nhắn hơi nhanh. Vui lòng chờ một chút rồi thử lại nhé.');
    return;
  }

  chatLastSentAt = now;
  chatSendTimestamps.push(now);
  const identityAtSend = chatIdentity();
  if (input) input.value = '';
  pushChatMessage('user', message);
  chatSending = true;
  setChatTyping(true);

  window.setTimeout(() => {
    if (identityAtSend !== chatIdentity()) {
      setChatTyping(false);
      chatSending = false;
      return;
    }
    try {
      const reply = buildAssistantReply(message);
      if (!reply.suggestions) reply.suggestions = getFollowUpSuggestions(message, reply);
      reply.feedback = true;
      setChatTyping(false);
      pushChatMessage('bot', reply);
    } catch (error) {
      console.error('Chatbot error:', error);
      setChatTyping(false);
      pushChatMessage('bot', 'Mình gặp sự cố khi xử lý câu hỏi. Bạn thử lại hoặc chuyển sang mục hỗ trợ trên website nhé.');
    } finally {
      chatSending = false;
      document.getElementById('support-chat-input')?.focus();
    }
  }, 320);
}

function setChatTyping(isTyping) {
  const body = document.getElementById('support-chat-body');
  if (!body) return;
  if (!isTyping) {
    chatTypingNode?.remove();
    chatTypingNode = null;
    return;
  }
  if (chatTypingNode) return;
  const row = document.createElement('div');
  row.className = 'chat-row is-bot chat-typing-row';
  const avatar = document.createElement('div');
  avatar.className = 'chat-avatar';
  avatar.textContent = 'G';
  const dots = document.createElement('div');
  dots.className = 'chat-typing';
  dots.innerHTML = '<span></span><span></span><span></span>';
  row.append(avatar, dots);
  body.appendChild(row);
  chatTypingNode = row;
  scrollChatToBottom();
}

function pushChatMessage(role, content) {
  const item = typeof content === 'string'
    ? { role, text: content, at: Date.now() }
    : { role, ...content, at: Date.now() };
  const history = loadChatHistory();
  history.push(item);
  saveChatHistory(history);
  appendChatItem(item);
  scrollChatToBottom();
}

function performClearChatHistory() {
  localStorage.removeItem(chatStorageKey());
  chatSession = { flow: null, lastOrderCode: null, pendingCancelOrderId: null };
  chatSendTimestamps = [];
  renderChatHistory();
}

function showChatConfirmModal(message, onConfirm) {
  let overlay = document.getElementById('chat-confirm-overlay');
  if (overlay) overlay.remove();

  overlay = document.createElement('div');
  overlay.id = 'chat-confirm-overlay';
  overlay.className = 'chat-confirm-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');

  const dialog = document.createElement('div');
  dialog.className = 'chat-confirm-dialog';

  const title = document.createElement('div');
  title.className = 'chat-confirm-title';
  title.textContent = 'Xác nhận xóa lịch sử';

  const desc = document.createElement('p');
  desc.className = 'chat-confirm-message';
  desc.textContent = message;

  const actions = document.createElement('div');
  actions.className = 'chat-confirm-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'chat-confirm-btn is-cancel';
  cancelBtn.textContent = 'Hủy';

  const okBtn = document.createElement('button');
  okBtn.type = 'button';
  okBtn.className = 'chat-confirm-btn is-ok';
  okBtn.textContent = 'Xóa';

  const closeModal = () => {
    document.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') closeModal();
    if (e.key === 'Enter') {
      closeModal();
      if (typeof onConfirm === 'function') onConfirm();
    }
  };

  cancelBtn.addEventListener('click', closeModal);
  okBtn.addEventListener('click', () => {
    closeModal();
    if (typeof onConfirm === 'function') onConfirm();
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeModal();
  });
  document.addEventListener('keydown', onKeyDown);

  actions.append(okBtn, cancelBtn);
  dialog.append(title, desc, actions);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);
  okBtn.focus();
}

function clearChatHistory() {
  showChatConfirmModal(
    'Bạn có chắc muốn xóa toàn bộ lịch sử trò chuyện của tài khoản hiện tại?',
    performClearChatHistory
  );
}

function scrollChatToBottom() {
  const body = document.getElementById('support-chat-body');
  if (body) body.scrollTop = body.scrollHeight;
}

function toggleChat(open) {
  ensureChatDom();
  const panel = document.getElementById('support-chat-panel');
  if (!panel) return;
  panel.classList.toggle('hidden', !open);
  document.getElementById('support-chat-launcher')?.classList.toggle('is-open', Boolean(open));
  if (open) {
    if (chatCurrentIdentity !== chatIdentity()) switchChatIdentity();
    scrollChatToBottom();
    document.getElementById('support-chat-input')?.focus();
  }
}

function switchChatIdentity() {
  const nextIdentity = chatIdentity();
  if (chatCurrentIdentity === nextIdentity) return;
  chatCurrentIdentity = nextIdentity;
  chatSession = { flow: null, lastOrderCode: null, pendingCancelOrderId: null };
  chatSendTimestamps = [];
  chatLastSentAt = 0;
  setChatTyping(false);
  renderChatHistory();
}

function handleChatUserChanged() {
  switchChatIdentity();
}

// Public functions used by the UI and account module.
window.toggleChat = toggleChat;
window.sendChatMessage = sendChatMessage;
window.clearChatHistory = clearChatHistory;
window.handleChatUserChanged = handleChatUserChanged;
window.buildAssistantReply = buildAssistantReply; // exposed for manual functional testing

// Avoid assigning legacy chat history to a signed-in user: old messages did not
// carry an account identity. The old key remains untouched for safe migration.
document.addEventListener('DOMContentLoaded', () => {
  chatCurrentIdentity = chatIdentity();
  ensureChatDom();
  window.addEventListener('app:user-changed', handleChatUserChanged);
  window.addEventListener('storage', event => {
    if (event.key === 'currentUser') switchChatIdentity();
  });
});
