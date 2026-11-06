# Kaggri Trade Frontend

React + TypeScript + Vite. Node.js >= 22.22.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Mở http://localhost:4200. Chạy BE ở http://localhost:3000 theo `docs/team-local-setup.md` trong repo BE. Vite proxy `/api` tới BE, dùng cho cả dev và preview. Khi deploy, cấu hình reverse proxy `/api` hoặc đặt `VITE_API_BASE_URL` thành URL HTTP API có CORS phù hợp.

```powershell
npm run typecheck
npm test
npm run build
```

Không đưa `.env`/`.env.demo` của BE, connection string hoặc JWT secret vào FE.

Các khu vực: catalog công khai ở `/#/`; Buyer quản lý hồ sơ ở `/#/profile`; Vendor ở `/#/vendor/overview`; Admin ở `/#/admin/applications`. Đăng nhập sẽ điều hướng đúng vai trò; đăng ký chỉ dành cho Buyer/Vendor.

Chi tiết API, luồng chạy BE và các giới hạn hiện tại: [Tài liệu tích hợp](docs/api-integration.md).

Kiểm tra trình duyệt (HTTP fixtures, không ghi DB demo):

```powershell
npx playwright install chromium
npm run test:e2e
```

Kiểm tra đọc API thật khi BE đang chạy: `npm run test:live`. Thêm `-- --with-demo-roles` để đọc credential từ `.env.demo` trong repo BE bên cạnh, đăng nhập ba vai trò, kiểm tra API rồi thu hồi các phiên này. Script không in mật khẩu/token và không sửa dữ liệu nghiệp vụ.
