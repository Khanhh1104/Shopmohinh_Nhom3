// ==========================================================
// FIRESTORE SYNC BRIDGE (ES Module -> window.FirestoreSync)
// Đồng bộ dữ liệu products, orders, config giữa AppState/localStorage & Cloud Firestore
// ==========================================================
import { auth, db } from './firebase-config.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  onSnapshot,
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const ADMIN_EMAILS = new Set(['admin@gmail.com']);
const ORDER_SYNC_PENDING_KEY = 'orderSyncPending';

let ordersUnsubscribe = null;
let subscribedUserKey = null;
let warnedAdminUnverified = false;
let lastHashSyncAt = 0;

function isCurrentUserAdmin() {
  const email = auth?.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(email && ADMIN_EMAILS.has(email));
}

function isAdminEmailVerified() {
  return Boolean(isCurrentUserAdmin() && auth?.currentUser?.emailVerified === true);
}

function getCurrentUid() {
  return auth?.currentUser?.uid || null;
}

function notify(msg, type = 'info') {
  if (typeof window.showToast === 'function') window.showToast(msg, type);
}

function stripUndefined(value) {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item));
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    Object.keys(value).forEach((k) => {
      if (value[k] !== undefined) out[k] = stripUndefined(value[k]);
    });
    return out;
  }
  return value;
}

function setAdminSyncWarning(message) {
  const el = document.getElementById('admin-sync-warning');
  if (!el) return;
  if (!message) {
    el.textContent = '';
    el.classList.add('hidden');
  } else {
    el.textContent = message;
    el.classList.remove('hidden');
  }
}

function formatSyncErrorHint(err, actionLabel) {
  const code = err?.code || '';
  if (code === 'permission-denied') {
    if (isCurrentUserAdmin() && !auth?.currentUser?.emailVerified) {
      return `${actionLabel}: Tài khoản admin@gmail.com chưa xác thực email (email_verified = false) nên Cloud Firestore từ chối ghi dữ liệu. Đã lưu tạm trên máy này.`;
    }
    return `${actionLabel}: Cloud Firestore từ chối quyền (permission-denied). Hãy kiểm tra lại firestore.rules đã Publish và trạng thái xác thực tài khoản. Đã lưu tạm trên máy này.`;
  }
  return `${actionLabel}: Không thể đồng bộ lên Cloud Firestore (${code || err?.message || 'lỗi mạng'}). Đã lưu tạm trên máy này.`;
}

// ----------------------------------------------------------
// PENDING ORDER SYNC QUEUE (tránh mất cập nhật khi Firestore bị chặn/offline)
// ----------------------------------------------------------
function getPendingOrderSyncMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(ORDER_SYNC_PENDING_KEY) || '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
}

function savePendingOrderSyncMap(map) {
  try {
    if (!map || Object.keys(map).length === 0) {
      localStorage.removeItem(ORDER_SYNC_PENDING_KEY);
    } else {
      localStorage.setItem(ORDER_SYNC_PENDING_KEY, JSON.stringify(map));
    }
  } catch {}
}

function markOrderPendingSync(order) {
  if (!order || order.id === undefined || order.id === null) return;
  const map = getPendingOrderSyncMap();
  map[String(order.id)] = stripUndefined({
    ...order,
    updatedAt: Number(order.updatedAt || Date.now()),
  });
  savePendingOrderSyncMap(map);
}

function clearOrderPendingSync(orderId) {
  if (orderId === undefined || orderId === null) return;
  const map = getPendingOrderSyncMap();
  const key = String(orderId);
  if (key in map) {
    delete map[key];
    savePendingOrderSyncMap(map);
  }
}

function isOrderVisibleToUser(order, user, adminFlag) {
  if (!order || !user) return false;
  if (adminFlag) return true;
  if (order.userId && user.uid && String(order.userId) === String(user.uid)) return true;
  const userEmail = String(user.email || '').trim().toLowerCase();
  const orderUsername = String(order.user?.username || '').trim().toLowerCase();
  return Boolean(userEmail && orderUsername && orderUsername === userEmail);
}

function mergeCloudOrdersWithPending(cloudOrders, user, adminFlag) {
  const pendingMap = getPendingOrderSyncMap();
  const merged = new Map();
  let pendingChanged = false;

  (cloudOrders || []).forEach((o) => {
    const normalized = { ...o, id: o.id ?? '' };
    merged.set(String(normalized.id), normalized);
  });

  Object.entries(pendingMap).forEach(([idKey, pendingOrder]) => {
    if (!isOrderVisibleToUser(pendingOrder, user, adminFlag)) return;
    const cloudOrder = merged.get(idKey);
    const pendingUpdated = Number(pendingOrder?.updatedAt || pendingOrder?.createdAt || 0);
    const cloudUpdated = Number(cloudOrder?.updatedAt || cloudOrder?.createdAt || 0);

    if (!cloudOrder) {
      merged.set(idKey, pendingOrder);
      return;
    }

    if (cloudUpdated > pendingUpdated || (cloudUpdated === pendingUpdated && cloudOrder.status === pendingOrder.status)) {
      // Cloud đã có bản mới hơn hoặc bằng bản pending -> dọn queue
      delete pendingMap[idKey];
      pendingChanged = true;
    } else {
      merged.set(idKey, { ...cloudOrder, ...pendingOrder });
    }
  });

  if (pendingChanged) {
    savePendingOrderSyncMap(pendingMap);
  }

  return Array.from(merged.values()).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
}

function refreshOrderViews() {
  if (typeof window.renderAdminOrders === 'function') window.renderAdminOrders();
  if (typeof window.renderAdminReports === 'function') window.renderAdminReports();

  if (window.selectedAdminOrderId && typeof window.showAdminOrderDetail === 'function') {
    const detailBox = document.getElementById('admin-order-detail');
    if (detailBox) window.showAdminOrderDetail(window.selectedAdminOrderId);
  }

  if (location.hash === '#orders') {
    if (window._currentOrderDetailId && typeof window.viewOrderDetail === 'function') {
      window.viewOrderDetail(window._currentOrderDetailId);
    } else if (typeof window.showOrders === 'function') {
      window.showOrders();
    }
  }
}

function applyOrdersList(orders) {
  const prevRaw = localStorage.getItem('orders') || '';
  const nextRaw = JSON.stringify(orders);
  localStorage.setItem('orders', nextRaw);
  if (prevRaw !== nextRaw || location.hash === '#orders') {
    refreshOrderViews();
  }
}

function readLocalOrdersFallback() {
  try {
    return JSON.parse(localStorage.getItem('orders')) || [];
  } catch {
    return [];
  }
}

async function flushPendingOrderSync() {
  const user = auth?.currentUser;
  if (!user) return 0;
  const adminFlag = isCurrentUserAdmin();
  if (adminFlag && !user.emailVerified) return 0;

  const pendingMap = getPendingOrderSyncMap();
  const entries = Object.entries(pendingMap).filter(([, order]) => isOrderVisibleToUser(order, user, adminFlag));
  if (entries.length === 0) return 0;

  let synced = 0;
  for (const [idKey, order] of entries) {
    try {
      const payload = stripUndefined({
        ...order,
        userId: order.userId || (adminFlag ? order.userId : user.uid),
        updatedAt: Number(order.updatedAt || Date.now()),
      });
      await setDoc(doc(db, 'orders', idKey), payload, { merge: true });
      delete pendingMap[idKey];
      synced++;
    } catch (err) {
      console.warn('[FirestoreSync] flushPendingOrderSync failed for', idKey, err?.code || err);
    }
  }
  savePendingOrderSyncMap(pendingMap);
  return synced;
}

// ----------------------------------------------------------
// PRODUCTS
// ----------------------------------------------------------
async function syncProductsFromCloud() {
  try {
    const snap = await getDocs(collection(db, 'products'));
    if (!snap.empty) {
      const cloudProducts = snap.docs
        .map((d) => ({ ...d.data(), id: d.data().id ?? d.id }))
        .sort((a, b) => Number(a.id) - Number(b.id));

      if (window.AppState) {
        window.AppState.products = cloudProducts;
      }
      localStorage.setItem('products', JSON.stringify(cloudProducts));

      if (typeof window.render === 'function') window.render();
      if (typeof window.renderAdmin === 'function') window.renderAdmin();
      if (typeof window.updateStockAlertBadge === 'function') window.updateStockAlertBadge();
      return cloudProducts;
    }

    if (isCurrentUserAdmin() && Array.isArray(window.defaultProducts) && window.defaultProducts.length > 0) {
      await seedDefaultProducts({ silent: true });
    }
    return [];
  } catch (err) {
    console.warn('[FirestoreSync] syncProductsFromCloud error:', err);
    return null;
  }
}

async function saveProduct(product) {
  if (!product || product.id === undefined || product.id === null) return false;
  try {
    const ref = doc(db, 'products', String(product.id));
    await setDoc(ref, stripUndefined({ ...product, updatedAt: Date.now() }), { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveProduct error:', err);
    notify('Không thể đồng bộ sản phẩm lên Firestore (kiểm tra quyền Admin).', 'error');
    return false;
  }
}

async function deleteProduct(productId) {
  if (productId === undefined || productId === null) return false;
  try {
    await deleteDoc(doc(db, 'products', String(productId)));
    return true;
  } catch (err) {
    console.error('[FirestoreSync] deleteProduct error:', err);
    notify('Không thể xóa sản phẩm trên Firestore.', 'error');
    return false;
  }
}

async function seedDefaultProducts({ silent = false } = {}) {
  const list = window.AppState?.products?.length ? window.AppState.products : (window.defaultProducts || []);
  if (!Array.isArray(list) || list.length === 0) return false;
  if (!isCurrentUserAdmin()) {
    if (!silent) notify('Bạn cần đăng nhập bằng tài khoản Admin đã xác thực email để đồng bộ.', 'error');
    return false;
  }
  try {
    const batch = writeBatch(db);
    list.forEach((p) => {
      const ref = doc(db, 'products', String(p.id));
      batch.set(ref, stripUndefined({ ...p, updatedAt: Date.now() }), { merge: true });
    });
    await batch.commit();
    if (!silent) notify(`Đã đồng bộ ${list.length} sản phẩm lên Cloud Firestore!`, 'success');
    return true;
  } catch (err) {
    console.error('[FirestoreSync] seedDefaultProducts error:', err);
    if (!silent) notify('Lỗi khi đồng bộ sản phẩm lên Firestore: ' + (err.message || err), 'error');
    return false;
  }
}

// ----------------------------------------------------------
// CONFIG (siteConfig & bankInfo)
// ----------------------------------------------------------
async function syncConfigFromCloud() {
  try {
    const [siteSnap, bankSnap] = await Promise.all([
      getDoc(doc(db, 'config', 'site')),
      getDoc(doc(db, 'config', 'bank')),
    ]);

    if (siteSnap.exists()) {
      const siteData = siteSnap.data();
      if (window.AppState) window.AppState.siteConfig = { ...window.AppState.siteConfig, ...siteData };
      localStorage.setItem('siteConfig', JSON.stringify(window.AppState?.siteConfig || siteData));
      if (typeof window.applySiteConfig === 'function') window.applySiteConfig();
    }

    if (bankSnap.exists()) {
      const bankData = bankSnap.data();
      const bankNum = String(bankData.num || '').replace(/\s+/g, '');
      const bankOwner = String(bankData.owner || '').trim().toUpperCase();
      const isLegacyDefaultBank = bankNum === '0334831376' && bankOwner === 'PHAM HUY HIEP';
      if (!isLegacyDefaultBank) {
        if (window.AppState) window.AppState.bankInfo = { ...window.AppState.bankInfo, ...bankData };
        localStorage.setItem('bankInfo', JSON.stringify(window.AppState?.bankInfo || bankData));
      } else {
        console.info('[FirestoreSync] Bỏ qua cấu hình MB Bank cũ trên Firestore; hãy vào Admin -> Cấu hình Chuyển khoản và bấm Lưu để cập nhật cloud.');
      }
    }

    if (typeof window.initAdminForms === 'function') window.initAdminForms();
    return true;
  } catch (err) {
    console.warn('[FirestoreSync] syncConfigFromCloud error:', err);
    return false;
  }
}

async function saveSiteConfig(config) {
  try {
    await setDoc(doc(db, 'config', 'site'), stripUndefined({ ...config, updatedAt: Date.now() }), { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveSiteConfig error:', err);
    notify('Không thể lưu giao diện lên Firestore.', 'error');
    return false;
  }
}

async function saveBankConfig(config) {
  try {
    await setDoc(doc(db, 'config', 'bank'), stripUndefined({ ...config, updatedAt: Date.now() }), { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveBankConfig error:', err);
    notify('Không thể lưu thông tin ngân hàng lên Firestore.', 'error');
    return false;
  }
}

// ----------------------------------------------------------
// ORDERS (Sync + Real-time onSnapshot + Pending Merge)
// ----------------------------------------------------------
function buildOrdersQuery(user, adminFlag) {
  const ordersRef = collection(db, 'orders');
  return adminFlag ? ordersRef : query(ordersRef, where('userId', '==', user.uid));
}

function unsubscribeOrdersRealtime() {
  if (typeof ordersUnsubscribe === 'function') {
    ordersUnsubscribe();
    ordersUnsubscribe = null;
  }
  subscribedUserKey = null;
}

function subscribeOrdersRealtime() {
  const user = auth?.currentUser;
  if (!user) {
    unsubscribeOrdersRealtime();
    return;
  }
  const adminFlag = isCurrentUserAdmin();
  const key = `${user.uid}:${adminFlag ? 'admin' : 'user'}`;
  if (subscribedUserKey === key && ordersUnsubscribe) return;

  unsubscribeOrdersRealtime();
  subscribedUserKey = key;

  try {
    const q = buildOrdersQuery(user, adminFlag);
    ordersUnsubscribe = onSnapshot(
      q,
      (snap) => {
        const cloudOrders = snap.docs.map((d) => ({ ...d.data(), id: d.data().id ?? d.id }));
        const merged = mergeCloudOrdersWithPending(cloudOrders, user, adminFlag);
        applyOrdersList(merged);
        if (adminFlag && user.emailVerified) {
          setAdminSyncWarning('');
        }
      },
      (err) => {
        console.warn('[FirestoreSync] orders realtime error:', err);
        if (adminFlag) {
          const hint = formatSyncErrorHint(err, 'Không thể nghe cập nhật đơn hàng');
          setAdminSyncWarning(hint);
        }
        // Giữ nguyên dữ liệu cục bộ + pending thay vì xóa trắng
        const fallback = mergeCloudOrdersWithPending(readLocalOrdersFallback(), user, adminFlag);
        applyOrdersList(fallback);
      }
    );
  } catch (err) {
    console.warn('[FirestoreSync] subscribeOrdersRealtime failed:', err);
  }
}

async function syncOrdersFromCloud({ silent = false } = {}) {
  const user = auth?.currentUser;
  if (!user) return [];
  const adminFlag = isCurrentUserAdmin();
  try {
    const q = buildOrdersQuery(user, adminFlag);
    const snap = await getDocs(q);
    const cloudOrders = snap.docs.map((d) => ({ ...d.data(), id: d.data().id ?? d.id }));
    const merged = mergeCloudOrdersWithPending(cloudOrders, user, adminFlag);
    applyOrdersList(merged);
    if (adminFlag && user.emailVerified) {
      setAdminSyncWarning('');
    }
    return merged;
  } catch (err) {
    console.warn('[FirestoreSync] syncOrdersFromCloud error:', err);
    if (adminFlag) {
      const hint = formatSyncErrorHint(err, 'Không thể tải đơn hàng từ Cloud');
      setAdminSyncWarning(hint);
      if (!silent) notify(hint, 'error');
    }
    // Giữ lại các đơn/trạng thái đã có trong localStorage & hàng đợi pending
    const fallback = mergeCloudOrdersWithPending(readLocalOrdersFallback(), user, adminFlag);
    applyOrdersList(fallback);
    return null;
  }
}

async function saveOrder(order) {
  const uid = getCurrentUid();
  if (!order) return false;
  const payload = stripUndefined({
    ...order,
    userId: order.userId || uid || null,
    updatedAt: Number(order.updatedAt || order.createdAt || Date.now()),
  });

  if (!uid) {
    markOrderPendingSync(payload);
    notify('Đơn đã lưu tạm trên máy (chưa nhận phiên Firebase Auth để đồng bộ Cloud).', 'error');
    return false;
  }

  try {
    await setDoc(doc(db, 'orders', String(order.id)), payload, { merge: true });
    clearOrderPendingSync(order.id);
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveOrder error:', err);
    markOrderPendingSync(payload);
    notify(formatSyncErrorHint(err, 'Lưu đơn hàng'), 'error');
    return false;
  }
}

async function updateOrder(orderId, patch) {
  if (!orderId || !patch) return false;
  const payload = stripUndefined({
    ...patch,
    id: patch.id ?? orderId,
    updatedAt: Number(patch.updatedAt || Date.now()),
  });
  try {
    await setDoc(doc(db, 'orders', String(orderId)), payload, { merge: true });
    clearOrderPendingSync(orderId);
    return true;
  } catch (err) {
    console.error('[FirestoreSync] updateOrder error:', err);
    markOrderPendingSync(payload);
    const msg = formatSyncErrorHint(err, 'Cập nhật trạng thái đơn');
    setAdminSyncWarning(msg);
    notify(msg, 'error');
    return false;
  }
}

async function deleteOrder(orderId) {
  if (!orderId) return false;
  try {
    await deleteDoc(doc(db, 'orders', String(orderId)));
    clearOrderPendingSync(orderId);
    return true;
  } catch (err) {
    console.error('[FirestoreSync] deleteOrder error:', err);
    notify(formatSyncErrorHint(err, 'Xóa đơn hàng'), 'error');
    return false;
  }
}

// ----------------------------------------------------------
// EXPOSE GLOBAL BRIDGE & AUTO-SYNC
// ----------------------------------------------------------
// ----------------------------------------------------------
// SUPPORT TICKETS (Hỗ trợ khách hàng)
// ----------------------------------------------------------
async function syncSupportTicketsFromCloud() {
  if (!auth?.currentUser) return false;
  try {
    const colRef = collection(db, 'support_tickets');
    const q = isCurrentUserAdmin()
      ? query(colRef)
      : query(colRef, where('userId', '==', auth.currentUser.uid));
    const snap = await getDocs(q);
    const cloudTickets = [];
    snap.forEach((d) => cloudTickets.push({ ...d.data(), id: d.data().id || d.id }));

    const localRaw = localStorage.getItem('supportTickets');
    const localTickets = localRaw ? JSON.parse(localRaw) : [];
    const mergedMap = new Map();
    (Array.isArray(localTickets) ? localTickets : []).forEach((t) => mergedMap.set(String(t.id), t));
    cloudTickets.forEach((t) => {
      const prev = mergedMap.get(String(t.id));
      if (!prev || (t.updatedAt || 0) >= (prev.updatedAt || 0)) mergedMap.set(String(t.id), t);
    });
    const merged = Array.from(mergedMap.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    localStorage.setItem('supportTickets', JSON.stringify(merged));

    if (typeof window.renderAdminSupport === 'function') window.renderAdminSupport();
    if ((location.hash === '#support' || location.hash.startsWith('#support?')) && typeof window.showSupportPage === 'function') {
      window.showSupportPage();
    }
    return true;
  } catch (err) {
    console.warn('[FirestoreSync] syncSupportTicketsFromCloud:', err?.message || err);
    return false;
  }
}

async function saveSupportTicket(ticket) {
  if (!ticket || !auth?.currentUser) return false;
  try {
    const payload = stripUndefined({ ...ticket, userId: ticket.userId || auth.currentUser.uid });
    await setDoc(doc(db, 'support_tickets', String(ticket.id)), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('[FirestoreSync] saveSupportTicket:', err?.message || err);
    return false;
  }
}

async function updateSupportTicket(ticketId, patch) {
  if (!ticketId || !auth?.currentUser) return false;
  try {
    await setDoc(doc(db, 'support_tickets', String(ticketId)), stripUndefined({ ...patch, updatedAt: patch.updatedAt || Date.now() }), { merge: true });
    return true;
  } catch (err) {
    console.warn('[FirestoreSync] updateSupportTicket:', err?.message || err);
    return false;
  }
}

async function deleteSupportTicket(ticketId) {
  if (!ticketId || !auth?.currentUser) return false;
  try {
    await deleteDoc(doc(db, 'support_tickets', String(ticketId)));
    return true;
  } catch (err) {
    console.warn('[FirestoreSync] deleteSupportTicket:', err?.message || err);
    return false;
  }
}

window.FirestoreSync = {
  getCurrentUid,
  isCurrentUserAdmin,
  isAdminEmailVerified,
  syncProductsFromCloud,
  saveProduct,
  deleteProduct,
  seedDefaultProducts,
  syncConfigFromCloud,
  saveSiteConfig,
  saveBankConfig,
  syncOrdersFromCloud,
  subscribeOrdersRealtime,
  flushPendingOrderSync,
  saveOrder,
  updateOrder,
  deleteOrder,
  syncSupportTicketsFromCloud,
  saveSupportTicket,
  updateSupportTicket,
  deleteSupportTicket,
};

// Tải dữ liệu công khai (products + config) ngay khi trang mở
syncProductsFromCloud();
syncConfigFromCloud();

// Khi người dùng chuyển sang trang #orders -> đồng bộ mới nhất 1 lần (chống gọi lặp)
window.addEventListener('hashchange', () => {
  if (location.hash === '#orders' && auth?.currentUser) {
    const now = Date.now();
    if (now - lastHashSyncAt > 1500) {
      lastHashSyncAt = now;
      syncOrdersFromCloud({ silent: true });
    }
  }
});

// Khi trạng thái đăng nhập Firebase sẵn sàng -> đồng bộ + bật real-time listener cho orders
onAuthStateChanged(auth, async (user) => {
  if (user) {
    if (window.AppState?.currentUser && !window.AppState.currentUser.uid) {
      window.AppState.currentUser.uid = user.uid;
      localStorage.setItem('currentUser', JSON.stringify(window.AppState.currentUser));
    }

    const adminFlag = isCurrentUserAdmin();
    if (adminFlag && !user.emailVerified) {
      const warnMsg = '⚠️ Tài khoản admin@gmail.com chưa xác thực email (email_verified = false). Theo firestore.rules, thao tác đổi trạng thái đơn sẽ chỉ lưu tạm trên máy này cho đến khi email Admin được xác thực hoặc cập nhật Rules.';
      setAdminSyncWarning(warnMsg);
      if (!warnedAdminUnverified && document.getElementById('admin-orders-content')) {
        warnedAdminUnverified = true;
        notify(warnMsg, 'error');
      }
    } else if (adminFlag) {
      setAdminSyncWarning('');
      await flushPendingOrderSync();
    }

    await syncOrdersFromCloud({ silent: true });
    subscribeOrdersRealtime();
    syncSupportTicketsFromCloud();

    if (adminFlag) {
      syncProductsFromCloud();
    }
  } else {
    unsubscribeOrdersRealtime();
    setAdminSyncWarning('');
    warnedAdminUnverified = false;
  }
});
