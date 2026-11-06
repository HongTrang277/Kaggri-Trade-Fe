# Kết quả kiểm tra — 06/11/2026

- `npm run build`: TypeScript strict và Vite production build thành công.
- `npm test`: 11 test API/session/file boundary thành công.
- `npm run test:e2e`: 10 test Playwright thành công trên Chromium, dùng HTTP fixtures, không ghi database chung.
- `node scripts/smoke-live.mjs --with-demo-roles`: BE thật trả 9 danh mục, 233 sản phẩm công khai; trang 1/2 không trùng ID; chi tiết sản phẩm hợp lệ; đăng nhập/đọc API bảo vệ/đăng xuất cả Admin, Vendor, Buyer thành công.
- Kiểm tra UI với BE thật: đăng nhập Vendor/Admin, mở danh sách sản phẩm, kiểm tra desktop 1440px/mobile 390px, đăng xuất. Không có lỗi JavaScript trình duyệt, không tràn ngang trang.
- Khôi phục 294 ảnh DEMO local bằng công cụ BE ở chế độ `--images-only`; không tạo tài khoản, duyệt hồ sơ, ký thỏa thuận, tạo sản phẩm hoặc thay đổi tồn kho trên database dùng chung.
- `git diff` và `git status` BE sạch; `.env` và `.env.demo` bị Git bỏ qua. FE cũng bỏ qua `.env`, các file build/cache và ảnh kiểm thử.

Các luồng mutation đã kiểm thử với fixtures: đăng ký, lưu/gửi hồ sơ, khóa hồ sơ chờ duyệt, tạo lại hồ sơ bị từ chối, tạo sản phẩm, điều chỉnh tồn kho, quyết định xét duyệt sản phẩm, tải PDF và ký đúng hash của phiên ký. Chưa thực hiện chuỗi ghi dữ liệu xuyên suốt trên database thật; cần database kiểm thử riêng cho bước nghiệm thu đó.

Giới hạn API chưa được thay đổi ở BE: ảnh private cho Admin, danh sách danh mục inactive, binary PDF/tài liệu lịch sử. Xem [tài liệu tích hợp](api-integration.md).
