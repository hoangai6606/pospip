# Hướng dẫn Deploy React + Vite lên Replit

## Cấu trúc dự án

```
workspace/
├── project/
│   └── source/           # Source code nằm ở đây
│       ├── src/
│       ├── public/
│       ├── package.json
│       ├── vite.config.ts
│       └── ...
├── .replit               # Cấu hình Replit
└── [symlinks]            # Symlinks đến source files
```

## Bước 1: Cấu hình vite.config.ts

**File:** `project/source/vite.config.ts`

```typescript
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(({ mode }) => ({
  server: {
    host: "0.0.0.0",      // Listen on all interfaces
    port: 80,              // Port 80 cho Replit deployment
    strictPort: true,      // Fail nếu port không available
    allowedHosts: true,    // Cho phép tất cả hosts
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
```

**Lưu ý:**
- `host: "0.0.0.0"` - Bắt buộc để Replit deployment có thể truy cập
- `port: 80` - Khớp với External Port trong .replit
- `allowedHosts: true` - Cho phép truy cập từ Replit domain

## Bước 2: Tạo HTTP Server tùy chỉnh

**File:** `project/source/server.js`

Tạo một HTTP server đơn giản để serve static files và handle health checks:

```javascript
#!/usr/bin/env node

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = process.env.PORT || 80;

// MIME types and server logic...
// (See full server.js file)
```

**Lưu ý:** File `server.js` đã được tạo sẵn trong dự án với đầy đủ:
- Health check endpoint tại `/health`
- SPA routing fallback
- Static file serving với đúng MIME types
- Graceful shutdown handling

## Bước 3: Cập nhật package.json

**File:** `project/source/package.json`

Thêm script `start` vào package.json:

```json
"scripts": {
  "dev": "vite",
  "build": "vite build",
  "start": "node server.js",
  "preview": "vite preview"
}
```

## Bước 4: Cấu hình .replit

**File:** `.replit` (ở thư mục root của workspace)

```toml
modules = ["nodejs-20"]

[agent]
expertMode = true

[[ports]]
localPort = 80
externalPort = 80

[deployment]
build = ["sh", "-c", "ln -sf project/source/package.json . && ln -sf project/source/src . && ln -sf project/source/public . && ln -sf project/source/server.js . && ln -sf project/source/dist . && npm install && npm run build"]
run = ["sh", "-c", "npm start"]
deploymentTarget = "cloudrun"
```

**Giải thích:**
- `localPort = 80` - Port mà HTTP server chạy
- `externalPort = 80` - Port công khai cho Replit deployment
- `build` - Cài đặt dependencies, tạo symlinks, và build production
- `run` - Chạy HTTP server (npm start = node server.js)
- **Quan trọng:** Dùng `server.js` thay vì `vite preview` để tránh lỗi "signal terminated"

## Bước 5: Tạo Symlinks

Nếu source code nằm trong thư mục con (`project/source/`), cần tạo symlinks:

```bash
# Từ workspace root
ln -sf /home/runner/workspace/project/source/package.json /home/runner/workspace/package.json
ln -sf /home/runner/workspace/project/source/package-lock.json /home/runner/workspace/package-lock.json
ln -sf /home/runner/workspace/project/source/vite.config.ts /home/runner/workspace/vite.config.ts
ln -sf /home/runner/workspace/project/source/tsconfig.json /home/runner/workspace/tsconfig.json
ln -sf /home/runner/workspace/project/source/index.html /home/runner/workspace/index.html
ln -sf /home/runner/workspace/project/source/postcss.config.js /home/runner/workspace/postcss.config.js
ln -sf /home/runner/workspace/project/source/tailwind.config.ts /home/runner/workspace/tailwind.config.ts
ln -sf /home/runner/workspace/project/source/eslint.config.js /home/runner/workspace/eslint.config.js
ln -sf /home/runner/workspace/project/source/components.json /home/runner/workspace/components.json
ln -sf /home/runner/workspace/project/source/server.js /home/runner/workspace/server.js
ln -sf /home/runner/workspace/project/source/src /home/runner/workspace/src
ln -sf /home/runner/workspace/project/source/public /home/runner/workspace/public
ln -sf /home/runner/workspace/project/source/dist /home/runner/workspace/dist
```

**Lưu ý:** Chạy lệnh này mỗi khi Replit reboot/restart nếu symlinks bị mất.

## Bước 6: Commit và Push code (BẮT BUỘC)

**⚠️ QUAN TRỌNG:** Replit Deployment đọc code từ **git commits**, KHÔNG PHẢI từ file system.

Nếu bạn sửa code nhưng không commit, deployment sẽ vẫn dùng code cũ!

```bash
# 1. Check những file đã thay đổi
cd /home/runner/workspace
git status

# 2. Add tất cả files liên quan đến deployment
git add .replit
git add project/source/server.js
git add project/source/package.json
git add project/source/REPLIT_DEPLOYMENT.md
git add setup-symlinks.sh

# Hoặc add tất cả:
git add .

# 3. Commit changes
git commit -m "Fix deployment: use server.js instead of vite preview"

# 4. Push to remote
git push
```

### Làm sao biết code đã được push?

```bash
# Check commit mới nhất
git log -1 --oneline

# Nên thấy commit mới nhất của bạn
```

## Bước 7: Deploy qua Replit UI

SAU KHI đã commit và push code:

1. Mở **Deployment** tab trong Replit
2. Click **Create Deployment** hoặc **Redeploy** nếu deployment đã có
3. Chọn **CloudRun** (hoặc deploy target đã cấu hình)
4. Không cần chỉnh Build/Run commands (đã có trong .replit)
5. Click **Deploy**

### Redeploy deployment hiện tại:

1. Vào **Deployment** tab
2. Click vào deployment đang fail
3. Click **Redeploy** để deploy lại với commit mới nhất
4. Chọn commit mới nhất (nếu có option)

### Deployment vẫn dùng code cũ?

Nếu log vẫn hiển thị `vite preview` thay vì `node server.js`:

1. **Kiểm tra git log** - Commit đã được push chưa?
   ```bash
   git log -3 --oneline
   ```

2. **Kiểm tra deployment settings** - Deployment có đang dùng branch/commit đúng không?

3. **Xóa và tạo deployment mới** - Đôi khi deployment cache cũ, cần xóa tạo lại

## Các lỗi thường gặp

### 1. Lỗi "Host not allowed"
```
Blocked request. This host (...) is not allowed.
```

**Giải pháp:** Thêm `allowedHosts: true` vào vite.config.ts

### 2. Lỗi "npm cannot find package.json"
```
npm cannot find package.json in the workspace directory
```

**Giải pháp:** Tạo symlinks hoặc đảm bảo package.json ở workspace root

### 3. Lỗi "system: received signal terminated"
```
system: received signal terminated
```

**Nguyên nhân:** Vite preview server không handle health checks đúng cách, bị CloudRun termination.

**Giải pháp:** Dùng HTTP server tùy chỉnh (`server.js`) thay vì `vite preview`. Server này có:
- Health check endpoint tại `/health`
- Graceful shutdown handling
- Proper signal handling

### 4. Server không khởi động được trên port 80
```
Error: listen EACCES: permission denied 0.0.0.0:80
```

**Giải pháp:** Đảm bảo `strictPort: true` và port trong vite.config.ts khớp với .replit

## Script tự động tạo symlinks

Lưu script này vào `setup-symlinks.sh`:

```bash
#!/bin/bash
cd /home/runner/workspace

ln -sf project/source/package.json .
ln -sf project/source/package-lock.json .
ln -sf project/source/vite.config.ts .
ln -sf project/source/tsconfig.json .
ln -sf project/source/index.html .
ln -sf project/source/postcss.config.js .
ln -sf project/source/tailwind.config.ts .
ln -sf project/source/eslint.config.js .
ln -sf project/source/components.json .
ln -sf project/source/server.js .
ln -sf project/source/src .
ln -sf project/source/public .
ln -sf project/source/dist .

echo "Symlinks created successfully!"
```

Chạy: `bash setup-symlinks.sh`

## Cách kiểm tra deployment đã dùng code mới

### 1. Xem Deployment Logs

**CŨ - Chưa update (SAI):**
```
> vite preview --host 0.0.0.0 --port 80
➜ Local: http://localhost:80/
```

**MỚI - Đã update (ĐÚNG):**
```
> node server.js

🚀 Server running at:
   Local: http://localhost:80/
   Network: http://0.0.0.0:80/

📦 Serving files from: /home/runner/workspace/project/source/dist

💡 Health check: http://0.0.0.0:80/health
```

### 2. Test Health Check Endpoint

Deployment mới sẽ có health check endpoint:

```bash
# Test từ deployment URL
curl https://your-deployment-url.replit.app/health

# Phải trả về:
{"status":"healthy","timestamp":1234567890}
```

### 3. Check Deployment Status

- ✅ **Deployed** - Deployment thành công
- ❌ **Failed** - Có lỗi, xem logs để debug
- 🔄 **Building** - Đang build, chờ thêm

### 4. So sánh Deployment Commit

1. Vào Deployment tab
2. Click vào deployment
3. Xem **Git Commit Hash**
4. So sánh với local: `git log -1 --oneline`

Phải khớp nhau thì mới là code mới!

## Lưu ý quan trọng

- ❌ **KHÔNG** dùng `npm run dev` cho production (bị Replit block)
- ❌ **KHÔNG** dùng `npm run preview` cho deployment (bị "signal terminated")
- ✅ Dùng `npm start` (server.js) cho deployment trên CloudRun
- Port 80 cần quyền admin - Replit sẽ tự xử lý
- Symlinks cần được tạo lại sau mỗi workspace restart

## Tại sao dùng server.js thay vì vite preview?

1. **Health Checks**: CloudRun cần health check endpoint. `vite preview` không có, dẫn đến "signal terminated"
2. **Graceful Shutdown**: server.js handle SIGTERM/SIGINT correctly
3. **Better Logging**: server.js provides detailed logging cho debugging
4. **Reliability**: HTTP server đơn giản hơn, ít lỗi hơn vite preview
