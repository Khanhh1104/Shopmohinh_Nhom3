# Gundam Store Assistant – phiên bản nâng cấp

## 1. Những tệp đã thay đổi

- `chat.js`: thay chatbot FAQ đơn giản bằng trợ lý mua sắm và hỗ trợ đơn hàng.
- `style.css`: thiết kế lại widget chat, thẻ sản phẩm, bảng so sánh, thẻ đơn hàng, nút gợi ý và giao diện điện thoại.
- `auth.js`: phát sự kiện `app:user-changed` sau khi đăng nhập để chatbot chuyển sang lịch sử hội thoại của tài khoản tương ứng.

Các trang bán hàng, quản trị, giỏ hàng, đơn hàng, Firebase Authentication và các tệp dữ liệu khác được giữ nguyên.

## 2. Chức năng đã triển khai

1. Tìm kiếm sản phẩm theo tên, cấp độ HG/RG/MG/PG/SD, khoảng giá, tình trạng kho và khuyến mãi.
2. Tư vấn sản phẩm theo ngân sách, cấp độ và nhu cầu người mới.
3. So sánh hai sản phẩm theo phân loại, giá hiện tại, giá gốc và tình trạng.
4. Tra cứu đơn hàng theo mã; chỉ trả kết quả cho tài khoản đang đăng nhập và sở hữu đơn.
5. Giải thích các trạng thái đơn hàng: Chờ xác nhận, Đã xác nhận, Đóng gói, Đang giao, Đã giao, Đã hủy.
6. Hỗ trợ hủy đơn với bước xác nhận rõ ràng; quyền hủy và trạng thái được kiểm tra lại bằng hàm nghiệp vụ hiện có trong `orders.js`.
7. Xem giỏ hàng và tính tạm tính, phí vận chuyển, tổng tiền.
8. Hướng dẫn thanh toán COD hoặc QR theo cơ chế hiện có trên website.
9. Hướng dẫn đặt hàng từng bước, không yêu cầu khách gửi dữ liệu cá nhân trong hội thoại.
10. Kiểm tra tình trạng còn hàng, hết hàng hoặc cho phép đặt trước.
11. Giao diện chat mới, gợi ý nhanh, trạng thái đang trả lời, thẻ sản phẩm và bảng so sánh.
12. Lịch sử hội thoại tách theo tài khoản đăng nhập trên trình duyệt hiện tại.
13. Xóa lịch sử hội thoại của tài khoản hiện tại.
14. Giới hạn tần suất gửi: tối đa 7 tin nhắn trong 15 giây, đồng thời có khoảng cách tối thiểu giữa hai lần gửi.

## 3. Cách lưu lịch sử

Lịch sử được lưu bằng LocalStorage với khóa dạng `supportChatHistory:v2:<account>`. Khách chưa đăng nhập dùng vùng `guest`; mỗi username có một khóa riêng. Lịch sử hiện chỉ nằm trên trình duyệt đang sử dụng, không đồng bộ giữa thiết bị và không phải cơ chế bảo mật phía máy chủ.

## 4. Giới hạn cần biết

- Website hiện dùng LocalStorage cho giỏ hàng và đơn hàng; chatbot chỉ tra cứu dữ liệu có trên trình duyệt hiện tại.
- Tra cứu đơn hàng yêu cầu đăng nhập và đối chiếu `order.user.username` với tài khoản đang dùng.
- Hủy đơn tuân theo hàm hiện có trong `orders.js`: chỉ `pending` và `confirmed` được hủy. Chatbot không tự ý thay đổi quy tắc nghiệp vụ.
- Cơ chế QR vẫn là hiển thị thông tin chuyển khoản; chatbot không xác minh biến động số dư.
- Chống spam hiện là giới hạn phía trình duyệt, không thể thay thế rate limiting phía máy chủ.
- Hỗ trợ AI chưa được bật. Không đặt API key AI trong JavaScript phía trình duyệt. Khi triển khai AI, cần bổ sung Backend/Serverless endpoint để giữ bí mật khóa API và kiểm soát dữ liệu người dùng.

## 5. Điểm mở rộng AI sau này

Cấu hình `CHAT_CONFIG.provider` hiện là `local`. Luồng xử lý được gom trong `buildAssistantReply()` và phần giao diện không phụ thuộc vào một nhà cung cấp AI cụ thể. Khi có Backend an toàn, có thể thêm provider AI làm phương án dự phòng hoặc xử lý câu hỏi tự nhiên, trong khi các thao tác nhạy cảm (tra cứu/hủy đơn) vẫn phải xác thực và chạy qua logic nghiệp vụ hiện tại.

## 6. Cách kiểm tra nhanh

- `Tìm Gundam dưới 500k`
- `Có mẫu HG nào còn hàng không?`
- `Tư vấn Gundam cho người mới`
- `So sánh Freedom và Unicorn`
- `Xem giỏ hàng của tôi`
- `Tổng tiền giỏ hàng bao nhiêu?`
- `Hướng dẫn thanh toán QR`
- `Hướng dẫn đặt hàng`
- `Gundam Barbatos Lupus còn hàng không?`
- Đăng nhập bằng tài khoản có đơn hàng, sau đó nhập `Tra cứu ODxxxxxxxx`.
- Nhập `Tôi muốn hủy đơn ODxxxxxxxx`, rồi nhấn nút xác nhận trong thẻ hội thoại (chỉ thành công nếu trạng thái đơn cho phép hủy).


## 7. Làm mới giao diện website và khung chatbot

- Khung Gundam Assistant trên desktop được tăng lên khoảng 540px chiều rộng, tối đa 660px chiều cao; cỡ chữ, vùng nhập tin nhắn, nút thao tác, ảnh thẻ sản phẩm và nội dung trạng thái đơn hàng được tăng để dễ đọc hơn.
- Trên điện thoại, chatbot chuyển sang dạng cửa sổ gần toàn màn hình, có cuộn nội dung riêng và giữ vùng nhập tin nhắn ở cuối khung.
- Giao diện trang chủ được làm mới theo tông xanh Gundam: header dạng kính mờ, thanh điều hướng gradient, banner bo góc, thẻ sản phẩm có nền sáng, ảnh hiển thị đầy đủ hơn và các nút có vùng bấm lớn hơn.
- Ảnh nền website được phủ một lớp tối nhẹ để tăng tương phản; cấu hình màu chủ đạo do Admin lựa chọn vẫn được giữ.
- Các thay đổi nằm trong `style.css` và hàm `applySiteConfig()` ở `main.js`; không thay đổi cấu trúc dữ liệu sản phẩm, đơn hàng hay quy tắc nghiệp vụ.

## 8. Gundam Assistant 2.0 – nâng cấp không dùng AI

Phiên bản này tiếp tục dùng JavaScript thuần, không gọi API AI và không cần API key.

Các cải tiến bổ sung:
- Nhận diện ý định hội thoại theo nhóm: hủy đơn, tra cứu đơn, so sánh, giỏ hàng, đặt hàng/thanh toán, tư vấn, tìm kiếm sản phẩm và chính sách.
- Tìm tên mô hình gần đúng bằng khoảng cách chỉnh sửa Levenshtein, hỗ trợ một số lỗi gõ phổ biến (mức độ phù hợp phụ thuộc độ dài tên).
- Gợi ý câu hỏi tiếp theo theo ngữ cảnh câu trả lời.
- Nút gợi ý nhanh bổ sung cho so sánh sản phẩm và kiểm tra tồn kho.
- Gợi ý sản phẩm tương tự dựa trên cấp độ, khoảng giá và tình trạng có hàng.
- Thu thập đánh giá hữu ích/chưa hữu ích cho câu trả lời; lưu cục bộ trong trình duyệt bằng khóa `gundamChatFeedback:v1`.

Giới hạn: đây là chatbot theo quy tắc và thuật toán tìm kiếm, không phải mô hình AI. Dò tên gần đúng có thể không nhận diện được mọi lỗi chính tả hoặc tên gọi tắt. Phản hồi đánh giá và lịch sử chỉ lưu trên trình duyệt hiện tại, không đồng bộ lên máy chủ.
