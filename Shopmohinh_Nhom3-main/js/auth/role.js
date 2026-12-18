import { auth } from '../../firebase-config.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

const ADMIN_EMAILS = new Set(['admin@gmail.com']);

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem('currentUser');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function isAdminEmail(email) {
  const normalized = typeof email === 'string' ? email.trim().toLowerCase() : '';
  return Boolean(normalized && ADMIN_EMAILS.has(normalized));
}

// Chỉ kiểm tra theo email đã xác thực trong danh sách quản trị,
// không tin vào trường user.role tự sửa trong localStorage.
export function isAdminUser(user) {
  if (!user) return false;
  const firebaseUser = auth?.currentUser;
  if (firebaseUser?.email) {
    return isAdminEmail(firebaseUser.email);
  }
  const email = typeof user.email === 'string' ? user.email : user.username;
  return isAdminEmail(email);
}

export function normalizeUserRole(user) {
  if (!user || typeof user !== 'object') return user;
  const role = isAdminUser(user) ? 'admin' : 'user';
  return { ...user, role };
}

export function saveCurrentUser(user) {
  const safeUser = normalizeUserRole(user);
  localStorage.setItem('currentUser', JSON.stringify(safeUser));
}

// Dùng cho các trang admin-*.html: chờ Firebase Auth khởi tạo xong mới kiểm tra quyền
export function requireAdminOrRedirect(options = {}) {
  const { redirectTo = 'index.html', message = 'Bạn không có quyền truy cập trang quản trị.' } = options;

  const denyAccess = () => {
    try {
      sessionStorage.setItem('toast', JSON.stringify({ message, type: 'error' }));
    } catch {}
    window.location.replace(redirectTo);
    return false;
  };

  // Kiểm tra nhanh localStorage để tránh nháy giao diện khi chưa đăng nhập
  const current = getCurrentUser();
  if (!current || !isAdminEmail(current.email || current.username)) {
    return denyAccess();
  }

  // Xác minh lại bằng phiên đăng nhập thật của Firebase Auth
  onAuthStateChanged(auth, (firebaseUser) => {
    if (!firebaseUser || !isAdminEmail(firebaseUser.email)) {
      localStorage.removeItem('currentUser');
      denyAccess();
    }
  });

  return true;
}
