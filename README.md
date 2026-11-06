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
