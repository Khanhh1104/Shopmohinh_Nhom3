# Hướng dẫn kích hoạt Bảo mật & Firebase Firestore

## 1. Bật Cloud Firestore trên Firebase Console
1. Truy cập https://console.firebase.google.com/ và chọn dự án **shop-mo-hinh**.
2. Ở menu trái, chọn **Build → Firestore Database → Create database**.
3. Chọn khu vực gần nhất (khuyến nghị `asia-southeast1` - Singapore) và chọn **Start in production mode**.

## 2. Áp dụng Security Rules
1. Trong **Firestore Database**, chuyển sang tab **Rules**.
2. Sao chép toàn bộ nội dung file `firestore.rules` trong thư mục này và dán đè vào khung Rules.
3. Nhấn **Publish** để áp dụng quy tắc bảo mật phía máy chủ.

## 3. Xác thực email tài khoản Admin
Quy tắc bảo mật trong `firestore.rules` kiểm tra `request.auth.token.email_verified == true`.
- Đảm bảo tài khoản `admin@gmail.com` đã xác thực email (hoặc trong **Authentication → Users**, kiểm tra trạng thái email của tài khoản).

## 4. Thay đổi đã áp dụng sẵn trong mã nguồn v8
- `firebase-config.js`: Khởi tạo và xuất thêm `db` (Firestore) dùng chung toàn dự án.
- `js/auth/role.js`:
  - Loại bỏ kiểm tra lỏng lẻo `user.role === 'admin'` và `ADMIN_USERNAMES` từ `localStorage`.
  - Bổ sung xác minh phiên đăng nhập thật từ Firebase Auth (`onAuthStateChanged`) trên các trang `admin-*.html`.
- `firestore.rules`: Phân quyền chặt chẽ cho 4 collection: `products`, `orders`, `customers`, `config`.
