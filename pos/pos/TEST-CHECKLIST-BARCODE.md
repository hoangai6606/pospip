# Test Checklist - Quét Mã SKU bằng Máy Quét Barcode

> **Mục đích:** Kiểm tra tính năng quét mã SKU bằng máy quét barcode chuyên dụng hoạt động đúng trên trang Bán hàng (POS) và Kiểm hàng.

> **Thiết bị cần:** Máy quét barcode (USB hoặc Bluetooth) đã được cài đặt suffix "Enter"

> **Ngày test:** ____________

> **Người test:** ____________

---

## 1. Trang Bán Hàng (POS)

### 1.1. Quét SKU hợp lệ

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 1.1.1 | Quét SKU tồn tại | 1. Vào trang Bán hàng<br>2. Quét mã SKU của sản phẩm có trong database<br>3. Nhấn Enter trên máy quét | Sản phẩm được thêm vào giỏ hàng, số lượng = 1 | [ ] | [ ] | |
| 1.1.2 | Quét SKU đã có trong giỏ | 1. Quét SKU sản phẩm A<br>2. Quét lại SKU sản phẩm A | Sản phẩm A có số lượng = 2 (tăng lên) | [ ] | [ ] | |
| 1.1.3 | Quét sản phẩm hết hàng | 1. Tìm sản phẩm có currentStock = 0<br>2. Quét SKU đó | Hiển thị toast "Hết hàng - Không có đủ hàng trong kho" | [ ] | [ ] | |
| 1.1.4 | Quét khi sắp hết hàng | 1. Sản phẩm có stock = 5<br>2. Thêm 4 vào giỏ<br>3. Quét SKU đó lần 5 | Sản phẩm được thêm, số lượng = 5<br>Quét lần 6 → "Hết hàng" | [ ] | [ ] | |

### 1.2. Quét SKU không tồn tại

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 1.2.1 | Quét SKU không có trong DB | 1. Quét mã SKU không tồn tại<br>2. Nhấn Enter | Không thêm sản phẩm nào vào giỏ<br>Không có toast lỗi (hoặc toast hiển thị đúng) | [ ] | [ ] | |

### 1.3. Quét trong các trạng thái khác nhau

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 1.3.1 | Quét khi đang ở ô tìm kiếm | 1. Click vào ô "Tìm kiếm..."<br>2. Quét SKU | Vẫn hoạt động bình thường, sản phẩm được thêm vào giỏ | [ ] | [ ] | |
| 1.3.2 | Quét khi đang ở ô khách hàng | 1. Click vào ô "Khách hàng"<br>2. Quét SKU | Không kích hoạt scan (bỏ qua) | [ ] | [ ] | |
| 1.3.3 | Quét khi đang ở ô ghi chú | 1. Click vào ô "Ghi chú"<br>2. Quét SKU | Không kích hoạt scan (bỏ qua) | [ ] | [ ] | |
| 1.3.4 | Quét khi đang edit giá | 1. Click vào giá sản phẩm trong giỏ<br>2. Dialog edit giá mở<br>3. Quét SKU | Không kích hoạt scan (bỏ qua) | [ ] | [ ] | |

### 1.4. Tốc độ quét

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 1.4.1 | Quét nhanh liên tiếp | 1. Quét SKU A<br>2. Ngay lập tức quét SKU B<br>3. Quét SKU C | Cả 3 sản phẩm được thêm đúng vào giỏ | [ ] | [ ] | |
| 1.4.2 | Quét chậm | 1. Quét SKU A<br>2. Đợi 2 giây<br>3. Quét SKU B | Cả 2 sản phẩm được thêm đúng | [ ] | [ ] | |

### 1.5. Form đặc biệt của SKU

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 1.5.1 | SKU chữ hoa | 1. Quét SKU "ABC123" (chữ hoa) | Tìm được sản phẩm (case-insensitive) | [ ] | [ ] | |
| 1.5.2 | SKU chữ thường | 1. Quét SKU "abc123" (chữ thường) | Vẫn tìm được sản phẩm | [ ] | [ ] | |
| 1.5.3 | SKU số và chữ | 1. Quét SKU "A1B2C3" | Tìm được sản phẩm | [ ] | [ ] | |
| 1.5.4 | SKU có ký tự đặc biệt | 1. Quét SKU có "-" hoặc "_" | Tìm được sản phẩm | [ ] | [ ] | |

### 1.6. Nhiều giỏ hàng

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 1.6.1 | Chuyển giỏ rồi quét | 1. Thêm sản phẩm vào Giỏ 1<br>2. Tạo Giỏ 2 mới<br>3. Quét SKU | Sản phẩm được thêm vào Giỏ 2 (active) | [ ] | [ ] | |

---

## 2. Trang Kiểm Hàng (Stock Check)

### 2.1. Quét SKU hợp lệ

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 2.1.1 | Quét SKU mới | 1. Tạo phiếu kiểm mới<br>2. Quét SKU sản phẩm | - Sản phẩm thêm vào danh sách<br>- Toast "Đã thêm [Tên SP]"<br>- Số lượng thực tế = 1 | [ ] | [ ] | |
| 2.1.2 | Quét lại SKU đã có | 1. Quét SKU sản phẩm A<br>2. Quét lại SKU A | - Toast "Cập nhật: [Tên SP]: 2"<br>- Số lượng thực tế tăng lên 2 | [ ] | [ ] | |
| 2.1.3 | Quét nhiều lần liên tiếp | 1. Quét SKU A 5 lần liên tiếp | Số lượng thực tế = 5 | [ ] | [ ] | |
| 2.1.4 | Sản phẩm có tồn kho > 0 | 1. Quét SKU sản phẩm có stock = 10 | - Số lượng tồn (mong đợi) = 10<br>- Số lượng thực tế = 1 | [ ] | [ ] | |

### 2.2. Quét SKU không tồn tại

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 2.2.1 | Quét SKU không có | 1. Quét SKU không tồn tại trong DB | - Toast "Không tìm thấy - SKU [xxx] không tồn tại"<br>- Không thêm gì vào danh sách | [ ] | [ ] | |

### 2.3. Quét trong các trạng thái khác nhau

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 2.3.1 | Quét khi status = "draft" | 1. Mở phiếu kiểm status "Đang kiểm"<br>2. Quét SKU | Hoạt động bình thường | [ ] | [ ] | |
| 2.3.2 | Quét khi status = "completed" | 1. Mở phiếu đã hoàn thành<br>2. Quét SKU | Không hoạt động (global listener bị tắt) | [ ] | [ ] | |
| 2.3.3 | Quét khi ở ô tìm kiếm | 1. Click vào ô "Tìm kiếm sản phẩm"<br>2. Quét SKU | Không kích hoạt scan (bỏ qua) | [ ] | [ ] | |

### 2.4. Auto-focus

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 2.4.1 | Mở phiếu kiểm mới | 1. Tạo phiếu kiểm mới<br>2. Chuyển vào trang detail | Ô "Quét mã SKU" được auto-focus | [ ] | [ ] | |

### 2.5. Sửa số lượng thủ công

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 2.5.1 | Nhập số lượng > 0 | 1. Click vào ô số lượng<br>2. Nhập "5"<br>3. Nhấn Enter | - Số lượng được cập nhật = 5<br>- Spinner hiển thị khi saving | [ ] | [ ] | |
| 2.5.2 | Tăng giảm bằng nút | 1. Bấm nút (+) nhiều lần<br>2. Bấm nút (-) | - Số lượng tăng/giảm đúng<br>- Optimistic update hiển thị ngay | [ ] | [ ] | |

---

## 3. Máy Quét Barcode

### 3.1. Kết nối máy quét

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 3.1.1 | Máy quét USB | 1. Cắm máy quét USB vào PC<br>2. Quét thử SKU | Hệ thống nhận được ký tự từ máy quét | [ ] | [ ] | |
| 3.1.2 | Máy quét Bluetooth | 1. Kết nối máy quét Bluetooth<br>2. Quét thử SKU | Hệ thống nhận được ký tự từ máy quét | [ ] | [ ] | |

### 3.2. Cài đặt máy quét

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 3.2.1 | Có suffix "Enter" | 1. Máy quét được cài thêm "Enter" sau mỗi lần quét | Mỗi lần quét, hệ thống nhận Enter và xử lý SKU | [ ] | [ ] | Bắt buộc |
| 3.2.2 | Không có suffix | 1. Máy quét KHÔNG có suffix "Enter" | Hệ thống không tự xử lý, phải nhấn Enter thủ công | [ ] | [ ] | |

---

## 4. Edge Cases

### 4.1. Buffer timeout

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 4.1.1 | Quét một phần rồi dừng | 1. Quét một nửa barcode<br>2. Dừng 200ms<br>3. Quét tiếp | Buffer bị reset, quét lại từ đầu | [ ] | [ ] | |
| 4.1.2 | Gõ phím bình thường | 1. Gõ "A" trên bàn phím<br>2. Đợi 150ms<br>3. Gõ "B" | Không bị nhầm là quét barcode | [ ] | [ ] | |

### 4.2. Buffer overflow

| STT | Test Case | Bước thực hiện | Kết quả mong đợi | Pass | Fail | Ghi chú |
|-----|-----------|----------------|------------------|------|------|---------|
| 4.2.1 | Quét barcode quá dài | 1. Quét barcode có > 50 ký tự | Buffer bị reset, không bị crash | [ ] | [ ] | |

---

## Tổng Kết

| Khu vực | Total | Pass | Fail | Pass Rate |
|---------|-------|------|------|-----------|
| 1. Trang Bán Hàng (POS) | 20 | ___ | ___ | ___% |
| 2. Trang Kiểm Hàng | 13 | ___ | ___ | ___% |
| 3. Máy Quét Barcode | 4 | ___ | ___ | ___% |
| 4. Edge Cases | 3 | ___ | ___ | ___% |
| **TỔNG CỘNG** | **40** | ___ | ___ | ___% |

---

## Vấn Đề Phát Hiện

| STT | Mô tả vấn đề | Severity | Trạng thái |
|-----|--------------|----------|------------|
| 1 | | | |
| 2 | | | |
| 3 | | | |

---

## Ghi chú thêm

___________________________________________________________________________

___________________________________________________________________________

___________________________________________________________________________
