# Hướng dẫn đồng bộ code từ GitHub về Local

## Quy trình chuẩn

### 1. Kiểm tra trạng thái local hiện tại

```bash
cd C:\Zcode\backup\postest\pos\pos
git status
```

- Nếu có **thay đổi chưa commit** → Backup hoặc commit trước
- Nếu **clean** (không có thay đổi) → Có thể pull trực tiếp

### 2. Pull code mới từ GitHub

```bash
git pull origin master
```

hoặc

```bash
git fetch origin
git reset --hard origin/master
```

> **Lưu ý**: `git reset --hard` sẽ **XÓA** mọi thay đổi local chưa commit. Chỉ dùng khi chắc chắn muốn thay thế toàn bộ code local.

### 3. Cài đặt dependencies

```bash
npm install
```

> Cần chạy mỗi khi:
> - Lần đầu clone project
> - `package.json` hoặc `package-lock.json` thay đổi
> - `node_modules` bị lỗi hoặc thiếu

### 4. Cấu hình Environment (`.env`)

File `.env` chứa thông tin nhạy cảm, **KHÔNG** được push lên GitHub.

```bash
# Copy từ example (nếu có)
cp .env.example .env

# Hoặc copy từ backup
cp ../pos-backup/.env .env
```

**Nội dung `.env` cần có:**

```env
DATABASE_URL=postgresql://user:password@host/database?sslmode=require
PORT=3000
NODE_ENV=development
```

### 5. Chạy ứng dụng

```bash
npm run dev
```

---

## Các lỗi thường gặp

### Lỗi 1: `cross-env not recognized`

```
'cross-env' is not recognized as an internal or external command
```

**Nguyên nhân:** Chưa chạy `npm install`

**Giải pháp:**
```bash
npm install
```

---

### Lỗi 2: `DATABASE_URL environment variable is not set`

```
Error: DATABASE_URL environment variable is not set
```

**Nguyên nhân:** Thiếu file `.env`

**Giải pháp:**
```bash
cp .env.example .env
# Hoặc tạo thủ công với DATABASE_URL đúng
```

---

### Lỗi 3: `error: invalid path 'pos/pos/nul'`

```
error: invalid path 'pos/pos/nul'
fatal: unable to checkout working tree
```

**Nguyên nhân:** Repo có file tên `nul` - reserved name trên Windows

**Giải pháp:**
```bash
# Tắt bảo vệ NTFS và thử lại
git config core.protectNTFS false
git fetch origin
git checkout origin/master -f
```

Hoặc clone lại với flag này:
```bash
git -c core.protectNTFS=false clone https://github.com/hoangai6606/cloudpos.git
```

---

### Lỗi 4: Port đang được sử dụng

```
Error: listen EADDRINUSE: address already in use :::3000
```

**Giải pháp:**
```bash
# Tìm process đang dùng port 3000
netstat -ano | findstr :3000

# Kill process (thay <PID> bằng PID tìm được)
taskkill /PID <PID> /F
```

---

## Quy trình khi code local và GitHub bị lệch

### Trường hợp 1: Local có thay đổi muốn GIỮ LẠI

```bash
# 1. Stash changes tạm thời
git stash push -m "backup changes"

# 2. Pull code mới
git pull origin master

# 3. Merge stash lại (nếu cần)
git stash pop
```

### Trường hợp 2: Local có thay đổi muốn LOẠI BỎ

```bash
# Discard tất cả thay đổi local
git reset --hard origin/master
```

### Trường hợp 3: Clone mới hoàn toàn

```bash
# Clone về thư mục mới
git clone https://github.com/hoangai6606/cloudpos.git cloudpos-new

# Copy file .env từ project cũ
cp pos/.env cloudpos-new/pos/.env

# Cài dependencies
cd cloudpos-new/pos
npm install
```

---

## Checklist trước khi đồng bộ

- [ ] Backup code local nếu có thay đổi quan trọng
- [ ] Commit hoặc stash các thay đổi chưa commit
- [ ] Đảm bảo kết nối internet ổn định
- [ ] Chuẩn bị file `.env` (từ backup hoặc example)

---

## Lệnh Git cần nhớ

| Lệnh | Công dụng |
|------|-----------|
| `git status` | Xem trạng thái thay đổi |
| `git pull origin master` | Pull và merge code mới |
| `git fetch origin` | Fetch về không merge |
| `git reset --hard origin/master` | Thay thế toàn bộ code local |
| `git stash` | Lưu tạm thay đổi |
| `git stash pop` | Lấy lại thay đổi đã stash |
| `git log --oneline -5` | Xem 5 commit gần nhất |

---

## Quy trình làm việc khuyến nghị

```
┌─────────────────┐
│  Bắt đầu ngày   │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ git pull        │ ← Pull code mới nhất
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Code / Edit     │ ← Làm việc
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ git add .       │ ← Stage changes
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ git commit      │ ← Commit changes
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ git push        │ ← Push lên GitHub
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│  Kết thúc ngày  │
└─────────────────┘
```

---

## Liên hệ

Nếu gặp lỗi không có trong hướng dẫn này:
1. Kiểm tra GitHub repo: https://github.com/hoangai6606/cloudpos
2. Đọc file `CLAUDE.md` hoặc `README.md` để thêm thông tin
