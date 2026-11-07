# UI module 4–5 — 07/11/2026

Nhánh làm việc: `feature/cart-checkout-orders`, xuất phát từ `9f03e1b`.
Chỉ thay đổi FE Angular; BE stable giữ nguyên commit `e922d14`.

## Các màn dùng API thật

| Màn | Đường dẫn |
|---|---|
| Giỏ Buyer | `/buyer/cart` |
| Checkout, tạo/xem lại báo giá | `/buyer/checkout?items=<cartItemIds>` hoặc `?quotes=<quoteIds>` |
| Báo giá đã lưu | `/buyer/quotes` |
| Đơn mua và chi tiết | `/buyer/orders`, `/buyer/orders/:orderId` |
| Đơn Vendor và chi tiết | `/vendor/orders`, `/vendor/orders/:vendorOrderId` |
| Đơn Admin và chi tiết | `/admin/orders`, `/admin/orders/:orderId` |

Các màn nghiệp vụ yêu cầu tài khoản đúng vai trò và render phía client. Vendor
và Admin có workspace đơn hàng dùng danh tính thực, không có bộ chuyển vai trò
demo. Các màn legacy ngoài phạm vi vẫn giữ nguyên; tranh chấp, đơn định kỳ và
tài chính chưa được nối vào đơn hàng thật của module này.

## Hành vi chính

- Giỏ do BE quản lý theo Buyer, không nhập giỏ local cũ và không fallback mock.
  Thêm/sửa/xóa và badge cập nhật từ response. Đổi tài khoản loại bỏ state cũ
  và bỏ qua response đến muộn của tài khoản trước.
- Khách cần đăng nhập; lưu một ý định mua trong sessionStorage, thực hiện một
  lần sau đăng nhập Buyer. Vendor/Admin không được mua bằng vai trò đó.
- Mua ngay chờ thêm giỏ thành công rồi chỉ chọn dòng vừa mua. Nếu dòng đã có,
  số lượng cộng dồn được hiển thị ở bước xem lại.
- Giỏ nhóm theo Vendor, có chọn dòng và giải thích dòng không hợp lệ. KG tối đa
  3 chữ số thập phân, các đơn vị khác số nguyên; không bỏ qua thay đổi số lượng
  chưa lưu. Giỏ chỉ tạm tính tiền hàng, không tự gán phí vận chuyển.
- Preview lấy địa chỉ đúng DTO và các cartItemIds; tách hàng sẵn và đặt trước,
  xác nhận từng báo giá. Giá/tổng tiền/phí vận chuyển lấy từ BE.
- Mỗi Buyer/quote giữ một Idempotency-Key trong sessionStorage. Retry cùng
  yêu cầu dùng lại key; không tự retry POST cộng giỏ khi lỗi mạng.
- Báo giá hết hạn, đã dùng hoặc bị BE yêu cầu revalidation không tiếp tục tạo
  đơn bằng báo giá đó. Có liên kết lấy báo giá mới/kiểm tra đơn đã tạo.
- Buyer xem/hủy đơn, phân biệt trạng thái đơn với trạng thái thanh toán.
  Vendor xác nhận/từ chối preorder, chuẩn bị/phân bổ kho/sẵn sàng giao theo API.
  Admin xem/hủy đơn với lý do; REFUND_REQUIRED không bị hiển thị thành REFUNDED.
- Chi tiết đơn cập nhật sau hành động, khi quay lại tab và mỗi 30 giây khi tab
  hiện; dừng poll khi rời màn hoặc đơn đã ở trạng thái kết thúc.

## Giới hạn bàn giao cho BE / module 6

- Chưa có payment API trong stable. Không COD, công nợ, QR mẫu, tự đánh dấu đã
  thanh toán hoặc hoàn tiền. Giao diện thông báo chưa kết nối thanh toán.
- Stable có OrderExpiryService nhưng chưa thấy scheduler/caller tự động gọi
  processExpiredPaymentOrders/processExpiredPreorders. FE hiển thị đã qua hạn
  và refresh, không tự đổi trạng thái hay tuyên bố đã giải phóng kho. Cần phía BE
  xử lý trên nhánh phát triển riêng rồi bàn giao phiên bản stable mới khi được chấp thuận.
- API Vendor không trả danh tính/địa chỉ Buyer, parentOrderId, lịch sử riêng hoặc
  hạn thanh toán/xác nhận. Không hiển thị dữ liệu giả thay thế các trường thiếu.
- API đơn hàng không có snapshot ảnh. Chi tiết giữ tên, đơn vị và giá snapshot;
  không lấy ảnh/giá hiện tại để giả làm dữ liệu lịch sử.
- Phí giao do demo shipping provider tính; chưa phải báo giá hãng vận chuyển.
- Các endpoint thực tế là `/vendor/orders/:id/confirm` và `/reject`, khác một
  số tên confirm-preorder/reject-preorder trong tài liệu module cũ.
- BE hiện chưa có các endpoint giao hàng/hoàn tất đơn; FE không dựng các nút này.

## Chạy và kiểm thử

Node 22.22.3; FE `npm start -- --host 127.0.0.1 --port 4200`.
BE stable: xem `../STABLE-BACKEND.md`; API `http://localhost:3000/api/v1`.

```powershell
npm run build
npm test -- --watch=false
npm run test:trade-ui
```

UI suite dùng Playwright và HTTP fixtures, không ghi DB. Cần dev server FE.
Windows mặc định dùng Chrome đã cài; có thể đặt BROWSER_EXECUTABLE để dùng
Chrome/Chromium khác. Trên máy chưa có browser, chạy `npx playwright install chromium`.
UI_BASE_URL cho phép chọn địa chỉ FE khác. Ảnh kiểm tra lưu tại `test-results/trade`
(đã bỏ qua trong Git).

Kết quả cuối: 26 test FE đạt; suite Playwright HTTP fixtures đạt. Build FE đạt.

Kiểm thử bao gồm MOQ/precision, isolation tài khoản, 401/refresh/403, API path,
idempotency, tiếp tục sau đăng nhập, báo giá hỗn hợp, refresh URL, nhấp đúp,
mất response tạo đơn rồi retry, giá thay đổi, quote hết hạn/đã dùng, các hành
động Vendor, Admin hủy đơn đã thanh toán trả REFUND_REQUIRED, lỗi 403/404 và
responsive 360/390/768/1440px. Luồng sau thanh toán chỉ dùng HTTP fixtures.

Đã smoke test thực tế qua BE stable với Buyer test riêng: preview hỗn hợp, tạo
đơn hàng sẵn/đặt trước, Admin hủy đơn hàng sẵn, Vendor xác nhận/từ chối preorder,
Buyer hủy preorder. Tất cả đơn test được hủy qua API, giỏ test được dọn qua API
và kiểm tra tồn kho đã khôi phục; không chạy SQL/migration/reset/seed/thanh toán.

Không commit/push/merge trong đợt triển khai này.
