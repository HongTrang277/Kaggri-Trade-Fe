# UI thanh toán module 6

Nhánh FE: `feature/module-6-payment-ui`, từ `dev` sau module 4–5.
Chỉ tích hợp API module 6 mô phỏng đang chạy tại `http://localhost:3000/api/v1`.
Không thay đổi BE, migration, cấu hình hay provider VNPay đang phát triển riêng.

## Màn hình

- Buyer: `/buyer/orders/:orderId/payment`, liên kết từ chi tiết đơn.
  Đọc thông tin thanh toán, lần thử và giao dịch thu/hoàn từ API.
  Trả trước 100%, đặt trước chờ đủ Vendor xác nhận. Hạn thanh toán lấy từ đơn.
- Admin: `/admin/payments` và `/admin/payments/:paymentId`.
  Bộ lọc mã đơn, trạng thái, UUID Buyer, cờ đối soát và ngày, phân trang server.
  Chi tiết khoản thu, phân bổ Vendor, giao dịch, hoàn tiền, sự kiện và audit.
  Lý do bắt buộc khi hoàn toàn bộ phần còn lại hoặc ghi kết luận đối soát.
  Lệnh hoàn lỗi có nút thử lại; chỉ xác nhận đã hoàn khi BE trả thành công.
- Vendor: tiếp tục dùng màn đơn hàng module 5. Sau thanh toán BE trả PAID,
  Vendor có thể bắt đầu chuẩn bị. Không xây công nợ/chi trả Vendor module 9.

## Hành vi quan trọng

- Client không gửi số tiền thu/hoàn. Không có COD, QR mẫu hoặc chuyển tiền thật.
- Công cụ gửi kết quả mô phỏng nằm trong phần thu gọn, chỉ hiện khi FE development,
  provider MOCK và attempt đang chờ; BE vẫn quyết định quyền và bật/tắt endpoint.
- `Idempotency-Key` khởi tạo lưu theo user/đơn/lần thử thất bại đã biết.
  Timeout giữ nguyên key; lần thử đã thất bại hoặc hết hạn cho phép key mới.
- Yêu cầu hoàn lưu cả key và lý do trong sessionStorage. Refresh/timeout dùng lại
  yêu cầu đó; không tạo key mới chỉ vì chưa nhận được response.
- Cập nhật chi tiết mỗi 30 giây khi tab hiển thị, khi quay lại tab và sau thao tác.
  Đồng hồ chỉ báo hết hạn và GET lại, không tự đổi trạng thái/giải phóng kho.
- Mọi route dữ liệu cá nhân render client và dùng role guard tài khoản thật.
- Không dùng dữ liệu mẫu khi API lỗi. Loading, lỗi, thử lại và busy tách riêng.
- Đối soát chỉ ghi nhận kết luận và gỡ cờ, không tự thu/hoàn tiền.

## Kiểm tra

Node 22.22.3, FE và BE chạy trước khi kiểm tra trình duyệt:

```powershell
npm test -- --watch=false
npm run build
npm run test:trade-ui
npm run test:payment-ui
```

Suite payment UI dùng HTTP fixtures, không ghi DB. Bao gồm retry giữ key,
thanh toán thất bại rồi thử mới thành công, refresh, đặt trước chưa xác nhận,
hết hạn, 403, Admin đối soát và hoàn tiền mất response rồi retry sau refresh,
responsive 360/390/768/1440. Ảnh ở `test-results/payments` (ngoài Git).

Kết quả nghiệm thu: build đạt, 31 test FE đạt; cả suite giỏ/đơn module 4–5
và payment UI đạt. Đã smoke test qua BE thật trên `kaggri_dev_demo` với Buyer
test riêng: thanh toán lỗi → thử lại thành công → Vendor bắt đầu chuẩn bị
qua UI → Admin hủy qua API và hoàn qua UI → Buyer xem trạng thái đã hoàn.
Đơn test đã hủy, tiền mô phỏng đã hoàn, giỏ test đã xóa qua API và kiểm tra
tồn kho được trả đủ; không SQL, migration hay reset. Các lần thử chạy lại do
selector/HMR cũng được dọn bằng cùng luồng hủy/hoàn trong finally.

## Giới hạn và bước tiếp theo

- VNPay chưa được nối; không sử dụng thông tin thẻ/tài khoản thật.
- Chưa thêm công cụ sửa hạn đơn hoặc ép lỗi hoàn tiền vào giao diện nghiệp vụ.
  BE dev endpoints vẫn có thể dùng qua Swagger khi cần.
- Các lỗi nhất quán BE đã review (Vendor allocate/ready-to-ship đồng thời với hủy,
  xóa cờ đối soát khi hoàn đủ và ánh xạ key của attempt đang mở) cần xử lý ở BE.
- Khi thêm provider thật: cập nhật DTO URL thanh toán, redirect và màn quay về;
  trạng thái cuối vẫn đọc BE, không tin query return URL từ trình duyệt.
