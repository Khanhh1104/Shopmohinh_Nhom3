import { auth } from './firebase-config.js';
import { isAdminUser, normalizeUserRole, saveCurrentUser } from './js/auth/role.js';
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    updateProfile,
    GoogleAuthProvider,
    signInWithPopup
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

function safeEscape(str) {
    if (typeof window.escapeHTML === 'function') return window.escapeHTML(String(str ?? ''));
    return String(str ?? '').replace(/[&<>'"]/g, tag => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[tag] || tag));
}

// --- CÁC HÀM GIAO DIỆN (UI) ---
export function openModal() {
    document.getElementById('login-modal')?.classList.add('open');
}

export function closeModal() {
    document.getElementById('login-modal')?.classList.remove('open');
}

export function switchTab(tab) {
    document.getElementById('tab-login')?.classList.remove('active');
    document.getElementById('tab-register')?.classList.remove('active');

    if (tab === 'login' || tab === 'register') {
        document.getElementById('tab-' + tab)?.classList.add('active');
    }

    document.getElementById('login-form')?.classList.add('hidden');
    document.getElementById('register-form')?.classList.add('hidden');
    document.getElementById('forgot-form')?.classList.add('hidden');

    document.getElementById(tab + '-form')?.classList.remove('hidden');
}

export function showForgotPassword() {
    switchTab('forgot');
}

// --- HÀM CẬP NHẬT GIAO DIỆN & PHÂN QUYỀN ADMIN ---
export function updateAuthBtn() {
    const authBtnContainer = document.getElementById('auth-btn');
    const adminPanel = document.getElementById('admin-panel');
    const adminLink = document.getElementById('admin-link');
    const adminNavItem = document.getElementById('admin-nav-item');
    const productMgmtBtn = document.getElementById('product-mgmt-btn');

    if (!authBtnContainer) return;
    if (productMgmtBtn) productMgmtBtn.style.display = 'none';

    if (AppState.currentUser) {
        const previousRole = AppState.currentUser.role;
        AppState.currentUser = normalizeUserRole(AppState.currentUser);
        if (AppState.currentUser.role !== previousRole) {
            saveCurrentUser(AppState.currentUser);
        }

        authBtnContainer.innerHTML = `
            <div style="display: flex; align-items: center; gap: 12px; background: #f8fafc; padding: 5px 15px; border-radius: 50px; border: 1px solid #eee; box-shadow: 0 2px 4px rgba(0,0,0,0.05);">
                <span style="font-weight: 600; color: var(--primary); font-size: 14px;">
                    Hi, ${safeEscape(AppState.currentUser.fullname || AppState.currentUser.username)}
                </span>
                <button onclick="logout()" style="background: none; border: none; color: #64748b; cursor: pointer; font-size: 12px; padding: 0; text-decoration: underline;">
                    Thoát
                </button>
            </div>
        `;

        if (isAdminUser(AppState.currentUser)) {
            if (adminPanel) {
                adminPanel.classList.remove('hidden');
                if (typeof renderAdmin === 'function') renderAdmin();
            }
            if (adminLink) {
                adminLink.innerHTML = `<a href="admin.html" style="margin-left:10px; padding:8px 12px; border-radius:999px; border:1px solid var(--primary); color:var(--primary); background:#fff; font-weight:600; text-decoration:none;">⚙ Admin</a>`;
            }
            if (adminNavItem) adminNavItem.classList.remove('hidden');
        } else {
            if (adminPanel) adminPanel.classList.add('hidden');
            if (adminLink) adminLink.innerHTML = '';
            if (adminNavItem) adminNavItem.classList.add('hidden');
        }
    } else {
        authBtnContainer.innerHTML = `<button onclick="openModal()">👤 Đăng nhập</button>`;
        if (adminPanel) adminPanel.classList.add('hidden');
        if (adminLink) adminLink.innerHTML = '';
        if (adminNavItem) adminNavItem.classList.add('hidden');
    }

    if (typeof window.updateStockAlertBadge === 'function') {
        window.updateStockAlertBadge();
    }
}

// --- LOGIC ĐĂNG KÝ ---
export async function handleRegister() {
    const fullname = document.getElementById('reg-fullname')?.value.trim() || '';
    const email = document.getElementById('reg-email')?.value.trim() || '';
    const pass = document.getElementById('reg-password')?.value || '';

    if (!email || !pass || !fullname) return showToast("Vui lòng điền đủ thông tin!", "error");
    if (pass.length < 6) return showToast("Mật khẩu phải có ít nhất 6 ký tự!", "error");

    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
        await updateProfile(userCredential.user, { displayName: fullname });
        showToast("Đăng ký thành công!", "success");
        switchTab('login');
    } catch (error) {
        showToast("Lỗi: " + error.message, "error");
    }
}

// --- LOGIC ĐĂNG NHẬP ---
export async function handleLogin() {
    const email = document.getElementById('login-username')?.value.trim() || '';
    const pass = document.getElementById('login-password')?.value || '';

    if (!email || !pass) return showToast("Vui lòng nhập email và mật khẩu!", "error");

    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, pass);
        const user = userCredential.user;
        loginSuccess({
            uid: user.uid,
            username: user.email,
            fullname: user.displayName || user.email.split('@')[0]
        });
    } catch {
        showToast("Sai tài khoản hoặc mật khẩu!", "error");
    }
}

// --- LOGIC ĐĂNG NHẬP GOOGLE ---
export async function handleGoogleLogin() {
    const provider = new GoogleAuthProvider();
    try {
        const result = await signInWithPopup(auth, provider);
        loginSuccess({
            uid: result.user.uid,
            username: result.user.email,
            fullname: result.user.displayName || result.user.email.split('@')[0]
        });
    } catch (error) {
        showToast("Lỗi Google: " + error.message, "error");
    }
}

// --- QUÊN MẬT KHẨU ---
export async function handleForgotPassword() {
    const userEmail = document.getElementById('forgot-username')?.value.trim() || '';
    if (!userEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
        return showToast("Vui lòng nhập email hợp lệ!", "error");
    }

    try {
        await sendPasswordResetEmail(auth, userEmail);
        showToast("Đã gửi email đặt lại mật khẩu. Vui lòng kiểm tra hộp thư!", "success");
        switchTab('login');
    } catch (error) {
        const msg = error?.code === 'auth/user-not-found'
            ? "Email này chưa được đăng ký."
            : "Không thể gửi email đặt lại mật khẩu: " + (error?.message || "Lỗi hệ thống");
        showToast(msg, "error");
    }
}

function loginSuccess(user) {
    AppState.currentUser = normalizeUserRole(user);
    saveCurrentUser(AppState.currentUser);
    window.dispatchEvent(new CustomEvent('app:user-changed'));
    showToast('Xin chào, ' + (AppState.currentUser.fullname || AppState.currentUser.username), 'success');
    closeModal();
    updateAuthBtn();

    try {
        window.location.hash = '';
        if (typeof window.render === 'function') window.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
}

export function logout() {
    auth.signOut()
        .catch(() => {})
        .finally(() => {
            AppState.currentUser = null;
            localStorage.removeItem('currentUser');
            window.dispatchEvent(new CustomEvent('app:user-changed'));
            location.reload();
        });
}

// --- XUẤT HÀM RA NGOÀI CỬA SỔ TRÌNH DUYỆT ---
window.openModal = openModal;
window.closeModal = closeModal;
window.switchTab = switchTab;
window.showForgotPassword = showForgotPassword;
window.handleRegister = handleRegister;
window.handleLogin = handleLogin;
window.handleGoogleLogin = handleGoogleLogin;
window.handleForgotPassword = handleForgotPassword;
window.logout = logout;
window.updateAuthBtn = updateAuthBtn;
window.isCurrentUserAdmin = isAdminUser;

// Tự động kiểm tra và hiển thị khi vừa mở web
updateAuthBtn();
