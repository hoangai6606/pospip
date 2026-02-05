# Hướng dẫn cài đặt PosPip trên máy mới

## Yêu cầu hệ thống

- Windows 10/11
- Node.js phiên bản 18 trở lên (tải tại: https://nodejs.org/)

## Các bước cài đặt

### Bước 1: Cài đặt Node.js

1. Tải Node.js từ https://nodejs.org/
2. Chạy file cài đặt và làm theo hướng dẫn
3. Khởi động lại máy tính sau khi cài đặt

### Bước 2: Copy toàn bộ folder project

- Copy toàn bộ folder `pos` vào vị trí bất kỳ trên máy mới
- Ví dụ: `C:\Zcode\pos` hoặc `D:\Projects\pos`

### Bước 3: Cài đặt dependencies và tạo shortcut

1. Mở folder project trong File Explorer
2. **Double-click** vào file `setup-pospip.bat`
3. Script sẽ tự động:
   - Cài đặt tất cả dependencies (npm install)
   - Tạo icon PosPip
   - Tạo shortcut trên Desktop

### Bước 4: Sử dụng

- Sau khi setup xong, bạn sẽ thấy icon **PosPip** trên Desktop
- Double-click vào icon để khởi động web
- Trình duyệt sẽ tự động mở tại http://localhost:3001

## Lưu ý quan trọng

- ⚠️ File `.env` chứa thông tin database cần được giữ bí mật
- 📁 Folder `node_modules` sẽ được tạo tự động khi chạy setup, không cần copy
- 🔄 Nếu chuyển project sang đường dẫn khác, cần chạy lại `setup-pospip.bat`

## Khắc phục sự cố

### Lỗi "npm không được nhận dạng"

→ Node.js chưa được cài đặt hoặc chưa restart máy

### Shortcut không tạo được

→ Chạy lại file `create-shortcut.ps1` với quyền Administrator

### Port 3001 đã được sử dụng

→ Tắt ứng dụng đang dùng port 3001 hoặc thay đổi port trong file cấu hình
