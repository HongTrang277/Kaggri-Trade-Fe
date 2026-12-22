# Kiểm tra tích hợp local — 07/11/2026

> Đây là kết quả khởi động ban đầu. Sau cải tiến catalog trong cùng ngày,
> xem [catalog-review.md](catalog-review.md) cho hiện trạng mới về danh mục,
> phân trang, vendorId và card Mua ngay.

Frontend: main `78a5e13`; backend: dev `9899299`. Node 22.22.3.

- Frontend: http://127.0.0.1:4200/buyer/catalog
- API: http://localhost:3000/api/v1
- Swagger: http://localhost:3000/api/docs
- Health: http://localhost:3000/api/v1/health

Backend chạy bằng `npm run start:demo`, chỉ dùng `.env.demo` và database
`kaggri_dev_demo`. Không thay `.env`, không reset/migrate/seed `neondb`.
Frontend chạy bằng `npm start -- --host 127.0.0.1 --port 4200`.
API base development đã đúng `/api/v1`; CORS cho phép cả localhost và 127.0.0.1
cổng 4200. Không cần proxy. `environment.prod.ts` hiện chưa được cấu hình
file replacement trong angular.json; không dùng làm hướng dẫn deploy production.

## Tài khoản

| Vai trò | Email | Biến mật khẩu trong file backend `.env.demo` |
|---|---|---|
| Buyer | demo.buyer@example.com | DEMO_PASSWORD |
| Vendor | demo.vendor@example.com | DEMO_PASSWORD |
| Admin | demo.admin@example.com | ADMIN_PASSWORD |

Không chép credential/backend environment vào frontend.

## Kết quả

| Màn | Hiện trạng |
|---|---|
| Đăng nhập Buyer/Vendor/Admin | API thật; đăng nhập thành công trong Chrome |
| Catalog | GET categories/products 200; render 20 sản phẩm; lọc/sort ở FE trên trang đầu, chưa nối phân trang server |
| Chi tiết | Mở trực tiếp bằng slug, GET product 200; MOQ, giá, tồn kho có dữ liệu thật |
| Ảnh | 20/20 ảnh catalog trang đầu tải được khi bật tải toàn bộ; ảnh ngoài dùng URL nguồn, endpoint ảnh Vendor trả 302 đúng |
| Giỏ | Dữ liệu mẫu và sessionStorage; thêm sản phẩm thật vào giỏ local, chưa gọi API cart |
| Checkout | Form/dữ liệu giao hàng, phí ship và thanh toán giả lập; createOrder trong OrderService chỉ ghi storage, không tạo đơn BE |
| Đơn mua | Danh sách mẫu/storage, chưa gọi API orders |
| Vendor sản phẩm/onboarding | GET vendor/products, vendor/onboarding, selling-eligibility 200; chưa xác minh toàn bộ thao tác ghi |
| Admin KYC/danh mục | GET admin/vendor-applications và categories 200; chưa xác minh toàn bộ thao tác ghi |
| Admin moderation và các màn nghiệp vụ khác | Còn nhiều dữ liệu mẫu; có service API không đồng nghĩa mọi màn đã tích hợp |

API trả 9 danh mục và 228 sản phẩm công khai tại thời điểm kiểm tra.
Catalog response hiện thiếu vendorId/vendor.id mà FE cần để lọc và nhóm giỏ
theo Vendor; cần sửa contract trước khi tích hợp checkout thật.
Đơn vị ở một số nút chọn số lượng vẫn hardcode kg dù sản phẩm bán theo chậu.
Không suy ra mọi URL ảnh trong database đều đã được kiểm tra từ mẫu 20 ảnh.

## Thay đổi và kiểm tra

- Render `vendor/**`, `admin/**`, `buyer/profile` ở client để giữ phiên trong
  sessionStorage khi mở URL trực tiếp. Trước sửa, SSR không có phiên và chuyển
  về login; sau sửa, mở trực tiếp các màn Vendor/Admin đã gọi API 200.
- Bỏ qua thư mục log `.local-run/` trong Git.
- Backend script ảnh demo tăng transaction timeout từ 5 lên 30 giây vì Neon
  làm transaction hết hạn. Chạy lại thành công: 285 sản phẩm, 855 ảnh cập nhật,
  0 ảnh mới, 0 sản phẩm bỏ qua; vendorsUpdated=0 (không có Vendor khớp điều kiện
  cập nhật trong lần chạy này).
- Build BE và FE đạt; 11 test script/HTTP ảnh đạt; diff --check đạt.
- Chrome headless: Buyer login/catalog/detail, giỏ/checkout/orders; Vendor
  products/onboarding và Admin KYC/categories; không có pageerror trong các
  lượt kiểm tra. CORS health 200 và preflight 204.

Log FE: `.local-run/frontend.stdout.log`, `.local-run/frontend.stderr.log`.
Log BE: `storage/demo/backend-local.stdout.log`, `storage/demo/backend-local.stderr.log`.
Không commit/push/merge trong phiên này.
