# Tích hợp module 1–3

Đọc trực tiếp từ BE `dev` tại commit `b6ee257e50e71af06ab405cc6b66f20ec75d6ff7`. Không sửa source BE.

## Kiến trúc FE

React, TypeScript strict, Vite. Hash routes cho phép mở trực tiếp đường dẫn khi host tĩnh. Các lớp: `api.ts` xử lý transport/envelope/token; `types.ts` mô tả dữ liệu BE; `ui.tsx` chứa trạng thái tải/lỗi, phân trang, form và hook; các file chức năng chia theo module.

Phiên nằm trong `sessionStorage` của tab, không lưu mật khẩu. Access token được gắn vào header Bearer. Các yêu cầu cùng nhận 401 dùng chung một lần refresh để tránh dùng lặp refresh token đã xoay vòng. Refresh bị thu hồi sẽ xóa phiên. Kiểm tra role ở FE phục vụ điều hướng; BE vẫn là lớp kiểm soát quyền bắt buộc.

Mọi dữ liệu là API thực. Không fallback sang danh sách giả khi BE lỗi. Test fixtures chỉ có trong thư mục `tests/`.

| Khu vực  | Màn hình                                      | API chính                                                                                                                               |
| -------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Module 1 | Đăng ký Buyer/Vendor                          | `POST /auth/register` (không tự đăng nhập)                                                                                              |
| Module 1 | Đăng nhập, refresh, đăng xuất                 | `POST /auth/login`, `/auth/refresh`, `/auth/logout`, `GET /auth/me`                                                                     |
| Module 1 | Hồ sơ cá nhân, Buyer doanh nghiệp             | `GET/PATCH /users/me`                                                                                                                   |
| Module 2 | Tiến độ, bản nháp, gửi hồ sơ Vendor           | `GET/PATCH /vendor/onboarding`, `POST /vendor/onboarding/submit`                                                                        |
| Module 2 | Tải/gỡ/xem giấy tờ, lịch sử                   | `/vendor/onboarding/documents`, dữ liệu `reviews` trong hồ sơ                                                                           |
| Module 2 | Lọc, xem, xét duyệt hồ sơ Admin               | `/admin/vendor-applications`, `/:id/decision`                                                                                           |
| Module 2 | PDF, thỏa thuận, chữ ký Vendor/Admin          | `/vendor/agreements`, `/admin/vendor-agreements/:id`, `/:id/document`, `/:id/signing-sessions`, `/{role}/signing-sessions/:id/complete` |
| Module 2 | Điều kiện bán hàng                            | `GET /vendor/selling-eligibility`                                                                                                       |
| Module 3 | Catalog, chi tiết, ảnh công khai              | `GET /products`, `/products/:slug`, `/products/:id/images/:imageId`                                                                     |
| Module 3 | Nháp, chỉnh sửa, gửi duyệt, lịch sử phiên bản | `/vendor/products`, `/:id`, `/:id/submit` (revisions có trong chi tiết)                                                                 |
| Module 3 | Upload, gỡ, chọn ảnh chính                    | `/vendor/products/:id/images`, `/:imageId`                                                                                              |
| Module 3 | Tồn kho, lịch sử, đặt trước, hiển thị         | `/:id/inventory`, `/:id/inventory/history`, `/:id/preorder`, `/:id/visibility`                                                          |
| Module 3 | Xét duyệt đúng revision Admin                 | `/admin/products`, `/:id`, `/:id/decision`                                                                                              |
| Module 3 | Tạo/sửa danh mục Admin                        | `GET /categories`, `POST /admin/categories`, `PATCH /admin/categories/:id`                                                              |

## Chạy cùng BE demo

Hai repo nằm cạnh nhau. Các file `.env` và `.env.demo` của BE là file riêng tư, đã được đặt cạnh `.env.example`, được Git bỏ qua. FE chỉ dùng cấu hình HTTP trong `.env.example` của chính FE.

```powershell
# Terminal BE, sau khi cài dependency
cd ../Kaggri-Trade-Be
npm run build
npm run demo:populate -- --images-only
npm run start:demo

# Terminal FE
cd ../Kaggri-Trade-Fe
npm ci
Copy-Item .env.example .env
npm run dev
```

FE: http://localhost:4200. BE: http://localhost:3000/api/v1. Swagger: http://localhost:3000/api/docs. Không reset/migrate/seed lại database demo dùng chung. `images-only` chỉ phục hồi ảnh placeholder; nếu chưa chạy, UI hiển thị trạng thái ảnh chưa khả dụng.

Các tài khoản demo xem trong hướng dẫn BE. Mật khẩu lấy riêng từ `.env.demo`; không ghi vào source FE hoặc tài liệu này.

## Giới hạn BE cần biết

- Chưa có API Admin xem binary ảnh của revision nháp/chờ duyệt. UI hiển thị metadata và nêu giới hạn; không giả hiển thị ảnh của revision khác. Vendor có thể tải ảnh, chọn ảnh chính hoặc gỡ ảnh trên bản nháp. BE chỉ phục vụ ảnh qua URL public khi sản phẩm/revision hợp lệ.
- `GET /categories` chỉ trả danh mục active; chưa có API liệt kê danh mục inactive cho Admin. Sau khi ngừng hoạt động, danh mục biến mất khỏi danh sách. Có thể kích hoạt lại qua Swagger bằng ID đã lưu cho đến khi BE có endpoint liệt kê đầy đủ.
- PDF thỏa thuận và giấy tờ lịch sử cần binary storage riêng từ người quản lý. Mất file sẽ hiển thị lỗi tải, không thay bằng văn bản tự dựng.
- UI ký bằng ảnh PNG/JPEG (`UPLOADED`), dùng `expectedDocumentHash` do phiên ký BE trả về và yêu cầu đồng ý rõ ràng sau khi tải PDF. Không gọi đây là chữ ký số có chứng thư.
- Module 4 trở đi (giỏ hàng, checkout, đơn hàng, thanh toán, vận chuyển) ngoài phạm vi đợt này. Không đặt nút thanh toán giả.

## Kiểm thử

`npm test`: hợp đồng envelope/token, refresh đồng thời, quyền gửi multipart, lỗi request ID, URL ảnh, giới hạn file. `npm run test:e2e`: Playwright với HTTP fixtures, không ghi database chung. `npm run build`: TypeScript strict và bundle production.

```powershell
npx playwright install chromium
npm run test:e2e
```

Trước khi phát hành cần kiểm thử nghiệp vụ có ghi dữ liệu trên database dành riêng: đăng ký mới → upload tài liệu → duyệt → hai bên ký → tạo sản phẩm → duyệt sản phẩm → điều chỉnh tồn kho. Bộ test trình duyệt dùng fixtures không thay thế việc kiểm thử này trên môi trường của nhóm.
