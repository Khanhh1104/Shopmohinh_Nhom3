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
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const ADMIN_EMAILS = new Set(['admin@gmail.com']);

function isCurrentUserAdmin() {
  const email = auth?.currentUser?.email?.trim().toLowerCase() || '';
  return Boolean(email && ADMIN_EMAILS.has(email));
}

function getCurrentUid() {
  return auth?.currentUser?.uid || null;
}

function notify(msg, type = 'info') {
  if (typeof window.showToast === 'function') window.showToast(msg, type);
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

    // Nếu Firestore đang trống và người dùng là Admin -> tự động đẩy dữ liệu mặc định lên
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
    await setDoc(ref, { ...product, updatedAt: Date.now() }, { merge: true });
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
      batch.set(ref, { ...p, updatedAt: Date.now() }, { merge: true });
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
      if (window.AppState) window.AppState.bankInfo = { ...window.AppState.bankInfo, ...bankData };
      localStorage.setItem('bankInfo', JSON.stringify(window.AppState?.bankInfo || bankData));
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
    await setDoc(doc(db, 'config', 'site'), { ...config, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveSiteConfig error:', err);
    notify('Không thể lưu giao diện lên Firestore.', 'error');
    return false;
  }
}

async function saveBankConfig(config) {
  try {
    await setDoc(doc(db, 'config', 'bank'), { ...config, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveBankConfig error:', err);
    notify('Không thể lưu thông tin ngân hàng lên Firestore.', 'error');
    return false;
  }
}

// ----------------------------------------------------------
// ORDERS
// ----------------------------------------------------------
async function syncOrdersFromCloud() {
  const user = auth?.currentUser;
  if (!user) return [];
  try {
    const ordersRef = collection(db, 'orders');
    const q = isCurrentUserAdmin() ? ordersRef : query(ordersRef, where('userId', '==', user.uid));
    const snap = await getDocs(q);
    const cloudOrders = snap.docs
      .map((d) => ({ ...d.data(), id: d.data().id ?? d.id }))
      .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

    localStorage.setItem('orders', JSON.stringify(cloudOrders));

    if (typeof window.renderAdminOrders === 'function') window.renderAdminOrders();
    if (typeof window.renderAdminReports === 'function') window.renderAdminReports();
    if (location.hash === '#orders' && typeof window.showOrders === 'function') window.showOrders();
    return cloudOrders;
  } catch (err) {
    console.warn('[FirestoreSync] syncOrdersFromCloud error:', err);
    return null;
  }
}

async function saveOrder(order) {
  const uid = getCurrentUid();
  if (!uid || !order) return false;
  try {
    const payload = {
      ...order,
      userId: order.userId || uid,
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'orders', String(order.id)), payload, { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] saveOrder error:', err);
    notify('Đơn đã lưu tạm trên máy nhưng chưa đồng bộ được lên Firestore.', 'error');
    return false;
  }
}

async function updateOrder(orderId, patch) {
  if (!orderId || !patch) return false;
  try {
    await setDoc(doc(db, 'orders', String(orderId)), { ...patch, updatedAt: Date.now() }, { merge: true });
    return true;
  } catch (err) {
    console.error('[FirestoreSync] updateOrder error:', err);
    return false;
  }
}

async function deleteOrder(orderId) {
  if (!orderId) return false;
  try {
    await deleteDoc(doc(db, 'orders', String(orderId)));
    return true;
  } catch (err) {
    console.error('[FirestoreSync] deleteOrder error:', err);
    notify('Không thể xóa đơn hàng trên Firestore (kiểm tra quyền Admin).', 'error');
    return false;
  }
}

// ----------------------------------------------------------
// EXPOSE GLOBAL BRIDGE & AUTO-SYNC
// ----------------------------------------------------------
window.FirestoreSync = {
  getCurrentUid,
  isCurrentUserAdmin,
  syncProductsFromCloud,
  saveProduct,
  deleteProduct,
  seedDefaultProducts,
  syncConfigFromCloud,
  saveSiteConfig,
  saveBankConfig,
  syncOrdersFromCloud,
  saveOrder,
  updateOrder,
  deleteOrder,
};

// Tải dữ liệu công khai (products + config) ngay khi trang mở
syncProductsFromCloud();
syncConfigFromCloud();

// Khi trạng thái đăng nhập Firebase sẵn sàng, đồng bộ thêm orders (và seed nếu là admin & kho trống)
onAuthStateChanged(auth, (user) => {
  if (user) {
    if (window.AppState?.currentUser && !window.AppState.currentUser.uid) {
      window.AppState.currentUser.uid = user.uid;
      localStorage.setItem('currentUser', JSON.stringify(window.AppState.currentUser));
    }
    syncOrdersFromCloud();
    if (isCurrentUserAdmin()) {
      syncProductsFromCloud();
    }
  }
});
