# Hệ Thống Chiến Lược & Chiến Dịch PosPip

## Tóm tắt

Hệ thống quản trị chiến lược và chiến dịch của PosPip bao gồm **3 tính năng chính** liên kết chặt chẽ với nhau:

| Tính năng | Route | File | Mục đích |
|-----------|-------|------|----------|
| **Chiến lược bán hàng** | `/product-scores` | `product-scores.tsx` | Chấm điểm & phân loại sản phẩm |
| **Chiến lược kinh doanh** | `/daily-operations` | `daily-operations.tsx` | Dashboard & đề xuất hành động hàng ngày |
| **Quản lý chiến dịch** | `/campaigns` | `campaigns.tsx` | Tạo & quản lý các chiến dịch MKT |

---

## 1. Chiến Lược Bán Hàng (Product Scoring)

### Tổng quan

Tính năng **chấm điểm sản phẩm tự động** dựa trên 7 tiêu chí đánh giá, giúp người bán:
- Nhận diện sản phẩm tốt/xấu ngay lập tức
- Tối ưu hóa danh mục đầu tư
- Giảm rủi ro hàng tồn kho & hết hạn

### Điểm số & Phân loại

**Thang điểm**: 0-10 (lưu trong DB là 0-100)

| Phân loại | Điểm số | Màu sắc | Ý nghĩa |
|-----------|---------|---------|---------|
| **Tuyển chọn** (Green) | 8.0 - 10.0 | 🟢 Xanh | Sản phẩm xuất sắc, giữ lại |
| **Tiềm năng** (Yellow) | 6.0 - 7.9 | 🟡 Vàng | Có thể cải thiện |
| **Cần xem lại** (Red) | 4.0 - 5.9 | 🟠 Đỏ | Cần điều chỉnh |
| **Ngừng kinh doanh** (Black) | 0 - 3.9 | ⚫ Đen | Nên loại bỏ |

### 7 Tiêu chí chấm điểm

| Tiêu chí | Trọng số | Cách tính |
|----------|----------|-----------|
| **Tình trạng tồn kho** | 20% | Tồn kho hiện tại vs mức cảnh báo |
| **Tốc độ bán hàng** | 20% | Số lượng bán 7 ngày gần nhất |
| **Tỷ lệ mua lại** | 15% | Khách hàng quay lại mua |
| **Cảnh báo hết hạn** | 15% | Sản phẩm sắp hết hạn (30 ngày) |
| **Biên lợi nhuận** | 15% | (Giá bán - Giá vốn) / Giá vốn |
| **Sự ổn định giá** | 10% | Biến động giá ít |
| **Xu hướng thị trường** | 5% | So với trung bình ngành |

### Các tính năng chính

#### 1.1 Dashboard sản phẩm

```
/products-scores
```

**Hiển thị**:
- Danh sách tất cả sản phẩm với điểm số
- Filter theo phân loại (Green/Yellow/Red/Black)
- Sort theo điểm số, tên, SKU
- Search sản phẩm

**Actions**:
- Click vào sản phẩm → Xem chi tiết
- Export danh sách ra Excel
- Refresh để tính lại điểm số

#### 1.2 Chi tiết sản phẩm

**Thông tin hiển thị**:
- Điểm tổng hợp (0-10)
- Biểu đồ điểm 7 tiêu chí (radar chart)
- Phân loại & màu sắc
- Lịch sử điểm số theo thời gian

**Metrics chi tiết**:
- Tồn kho hiện tại
- Số lượng bán 7 ngày
- Ngày hết hạn gần nhất
- Biên lợi nhuận
- Tổng doanh thu

### Cách tính điểm tự động

**Scheduler chạy mỗi 6 giờ** (production) hoặc manual (development)

```typescript
// server/scoring-scheduler.ts
- Chạy lúc 00:00, 06:00, 12:00, 18:00
- Tính lại điểm cho tất cả sản phẩm active
- Lưu vào bảng product_scores
```

### Database schema

```sql
-- Bảng điểm sản phẩm
product_scores:
  - product_id
  - tenant_id
  - store_id
  - total_score (0-100)
  - classification (green/yellow/red/black)
  - stock_status_score
  - turnover_score
  - repurchase_rate_score
  - expiry_warning_score
  - profit_margin_score
  - price_stability_score
  - market_trend_score
  - calculated_at
```

---

## 2. Chiến Lược Kinh Doanh (Daily Operations)

### Tổng quan

Tính năng **Dashboard hoạt động hàng ngày** với các đề xuất hành động tự động (Action Recommendations) giúp:
- Theo dõi health của business theo thời gian thực
- Nhận cảnh báo sớm về vấn đề tồn kho, hết hạn
- Lấy quyết định nhanh dựa trên data

### Dashboard components

#### 2.1 Tổng quan (Overview Tab)

**4 Stat Cards**:

| Metric | Hiển thị | Màu sắc | Điều kiện |
|--------|----------|---------|-----------|
| **Doanh thu hôm nay** | Số tiền + % vs hôm qua | 🟢 Tốt nếu tăng >10% | So sánh yesterday |
| **Đơn hàng** | Số lượng + Conversion rate | Mặc định | Đơn hôm nay |
| **Sắp hết hàng** | Số sản phẩm | 🟠 Cảnh báo nếu >0 | stock < stock_warning |
| **Sắp hết hạn** | Số sản phẩm | 🟠 Cảnh báo nếu >0 | Hết hạn trong 30 ngày |

**Status Indicators**:
- 🟢 **Good**: Tốt, duy trì hiện tại
- 🟡 **Neutral**: Ổn định, cần chú ý
- 🔴 **Bad**: Cần hành động ngay

#### 2.2 Action Queue (Hàng đợi hành động)

**9 loại Action Recommendations** (tự động generate):

| Type | Priority | Example |
|------|----------|---------|
| **Inventory** (Tồn kho) | Urgent/High | "Sắp hết hàng - Snack Oishi cay còn chỉ 3 units" |
| **Pricing** (Định giá) | Urgent/High | "Hết hạn gấp - Sữa tươi hết hạn sau 5 ngày" |
| **Promotion** (Khuyến mại) | Medium/High | "Sản phẩm cần cảnh báo - Đạt 3.5 điểm" |
| **Marketing** (Marketing) | Medium | "Tiềm năng tăng điểm - Đạt 6.8 điểm" |
| **Strategic** (Chiến lược) | High/Medium | "Cân nhắc ngừng KD - Đạt 2.1 điểm" |

**Priority Levels**:
- 🔴 **Urgent**: Cần xử lý ngay (nguy cơ mất doanh thu hoặc hàng hết hạn)
- 🟠 **High**: Quan trọng, xử lý trong ngày
- 🟡 **Medium**: Nên xử lý trong tuần
- ⚪ **Low**: Lập kế hoạch dài hạn

**Actions per priority**:
- Top 10 actions hiển thị trên dashboard
- Filter theo priority type
- Click để xem chi tiết → Mark as completed hoặc Dismiss

#### 2.3 Multi-store Comparison (Tab Cửa hàng)

**Chỉ hiển thị nếu tenant có nhiều store**:

**Store Metrics**:
- Doanh thu mỗi store
- Số đơn hàng mỗi store
- Sắp hết hàng mỗi store
- Sắp hết hạn mỗi store
- Urgent actions mỗi store

**Comparison**:
- Store tốt nhất (highest revenue)
- Store kém nhất (lowest revenue)
- % so với trung bình (above/below average)

**Actions**:
- Filter stores để xem chi tiết
- So sánh performance giữa stores
- Generate actions cho từng store

### Cơ chế tạo Actions (Action Engine)

**9 Business Rules** trong `server/action-engine.ts`:

#### Rule 1: Critical Stock (Urgent)
```
IF stock <= 3 AND daily_sales > 3
THEN → Urgent: "Nhập gấp 7-14 units ngay hôm nay"
```

#### Rule 2: Low Stock - High Score (High)
```
IF score >= 8.0 AND stock < stock_warning * 0.5
THEN → High: "Nhập thêm để duy trì doanh thu"
```

#### Rule 3: Overstock (Medium)
```
IF stock >= 100 AND daily_sales < 1
THEN → Medium: "Chạy xả hàng hoặc bundle"
```

#### Rule 4: Expiry Critical (Urgent)
```
IF days_to_expiry <= 7 AND score < 6.0
THEN → Urgent: "Giảm giá 40-50% ngay"
```

#### Rule 5: Expiry Warning (High)
```
IF days_to_expiry <= 30 AND stock > 10
THEN → High: "Giảm giá 20-30% hoặc combo"
```

#### Rule 6: Red Score (High/Medium)
```
IF score < 6.0 AND stock > 0
THEN → Promotion: "Giảm giá 15-20% hoặc combo"
```

#### Rule 7: Yellow Potential (Medium)
```
IF 6.0 <= score < 8.0 AND sold_7days > 5
THEN → Marketing: "Tambah quảng cáo để đẩy lên Green"
```

#### Rule 8: Green Declining (High)
```
IF score >= 8.0 AND sold_7days < 3
THEN → Marketing: "Chạy lại quảng cáo hoặc check vấn đề"
```

#### Rule 9: Black Score (High/Medium)
```
IF score < 4.0 AND score > 0
THEN → Strategic: "Ngừng nhập, xả hàng rồi ngừng KD"
```

### API Endpoints

```typescript
// Daily Summary
GET /api/strategy/daily-summary
// Returns: { metrics, actions, status }

// Actions
GET /api/strategy/actions
GET /api/strategy/actions/generate  // Generate new actions
PATCH /api/strategy/actions/:id     // Update status
DELETE /api/strategy/actions/:id    // Dismiss action

// Multi-store
GET /api/strategy/stores
GET /api/strategy/stores/comparison
POST /api/strategy/stores/actions/generate-all
```

---

## 3. Quản Lý Chiến Dịch (Campaign Management)

### Tổng quan

Tính năng **tạo và quản lý các chiến dịch Marketing** với:
- Set target (doanh thu, đơn hàng, conversion rate)
- Track progress theo thời gian thực
- Tự động đề xuất actions nếu chậm tiến độ
- Multi-store support

### Các loại chiến dịch

| Loại | Mô tả | Thông số target |
|------|-------|-----------------|
| **Black Friday** | Sale lớn ngày 13/11 | Doanh thu, Đơn hàng |
| **Tết** | Chiến dịch Tết Nguyên Đán | Doanh thu, Đơn hàng |
| **Summer Sale** | Sale mùa hè | Doanh thu, Đơn hàng |
| **Daily Ops** | Target hàng ngày | Doanh thu, Đơn hàng |
| **Custom** | Tự định nghĩa | Tùy chọn |

### Chiến dịch Dashboard

#### 3.1 Danh sách chiến dịch (List Tab)

**Hiển thị**:
- Tên chiến dịch
- Ngày bắt đầu - kết thúc
- Trạng thái (Planning/Active/Paused/Completed/Cancelled)
- Target vs Actual (doanh thu, đơn hàng)
- Progress bar (%)
- Loại chiến dịch

**Filter & Sort**:
- Filter theo status, type
- Sort theo ngày, progress, tên

**Actions**:
- Tạo chiến dịch mới
- Edit chiến dịch
- Pause/Resume/Cancel
- Delete (chỉ nếu Planning)
- Xem báo cáo

#### 3.2 Tạo chiến dịch

**Thông tin bắt buộc**:
- Tên chiến dịch
- Loại chiến dịch
- Ngày bắt đầu - kết thúc
- Stores áp dụng (All/Specific/Selected)

**Targets**:
- Target doanh thu (VND)
- Target đơn hàng
- Target conversion rate (%)

**Daily Breakdown** (tùy chọn cho multi-day campaigns):
- Mỗi ngày set target riêng
- Check-in times: Sáng (9h), Trưa (13h), Tối (18h)

#### 3.3 Analytics Tab

**Metrics theo thời gian thực**:
- Revenue vs Target (line chart)
- Orders vs Target (line chart)
- Conversion rate trend
- Top products trong campaign
- Store performance breakdown

**Performance indicators**:
- 🟢 **Green**: Đạt >= 90% target
- 🟡 **Yellow**: Đạt 70-89% target
- 🔴 **Red**: Đạt < 70% target

**Actions**:
- Adjust target (nếu unrealistic)
- Generate campaign actions
- View detailed reports

#### 3.4 Strategy History Tab

**Theo dõi actions đã thực hiện**:
- Timeline của tất cả actions
- Outcome (Success/Partial/Failure/Unknown)
- Effectiveness score (0-100)
- Lessons learned

**Effectiveness metrics**:
- Success rate by action type
- Average effectiveness over time
- Best performing actions
- Action recommendations history

### Campaign Actions

Tự động generate actions nếu campaign chậm tiến độ:

| Situation | Time | Action Priority |
|-----------|------|-----------------|
| Red status (<70%) | Sau 14h | Urgent: "Tăng ad budget 30-50%" |
| Yellow status (70-89%) | Sau 12h | High: "Tối ưu landing page" |
| Low conversion | Bất cứ lúc nào | High: "Kiểm tra checkout flow" |

### Multi-store Campaigns

**Store scope options**:
- **All stores**: Áp dụng tất cả stores của tenant
- **Specific store**: Chọn 1 store cụ thể
- **Selected stores**: Chọn nhiều stores

**Per-store tracking**:
- Mỗi store có target riêng hoặc chia đều từ tổng target
- Track progress từng store
- Store comparison trong campaign

### API Endpoints

```typescript
// Campaigns CRUD
GET /api/strategy/campaigns
POST /api/strategy/campaigns
GET /api/strategy/campaigns/:id
PATCH /api/strategy/campaigns/:id
DELETE /api/strategy/campaigns/:id

// Targets
PATCH /api/strategy/campaigns/:id/targets/:targetId

// Performance
GET /api/strategy/campaigns/:id/performance
GET /api/strategy/campaigns/:id/stores

// Reports
GET /api/strategy/reports/campaign-performance/:id
GET /api/strategy/reports/roi-analysis/:id
```

---

## Mối Liên Hệ Giữa 3 Tính Năng

```
┌─────────────────────────────────────────────────────────┐
│                 HỆ THỐNG CHIẾN LƯỢC POSPIP               │
└─────────────────────────────────────────────────────────┘

  ┌──────────────────┐
  │ 1. Product Score │ ← Input: Dữ liệu sản phẩm, tồn kho, sales
  └────────┬─────────┘
           │ Điểm số & Phân loại
           ↓
  ┌──────────────────────┐
  │ 2. Daily Operations  │ ← Dùng điểm số để tạo actions
  │    - Action Queue    │   → "Sản phẩm điểm cao cần nhập"
  │    - Daily Metrics   │   → "Sản phẩm điểm đen cần ngừng"
  └────────┬─────────────┘
           │ Hàng ngày recommend
           ↓
  ┌──────────────────┐
  │ 3. Campaigns     │ ← Dùng actions để execute campaigns
  │    - Set Target  │   → Campaign để đẩy sales sản phẩm Green
  │    - Track Prog  │   → Campaign để xả hàng Red score
  └────────┬─────────┘
           │
           ↓
   ┌────────────────┐
   │ Feedback Loop  │ → Kết quả campaign → Update product scores
   └────────────────┘
```

### Ví dụ thực tế

**Scenario**: Sản phẩm "Sữa tươi" có điểm số thấp (5.2 - Red)

1. **Product Scores**:
   - Tự động tính điểm = 5.2 (Red)
   - Lý do: Sắp hết hạn (15 ngày), tồn kho cao, bán chậm

2. **Daily Operations**:
   - Action Engine tạo recommendation:
     - **Priority**: Urgent
     - **Type**: Pricing
     - **Title**: "Hết hạn gấp - Sữa tươi"
     - **Suggestion**: "Giảm giá 40-50% hoặc làm combo cực mạnh"

3. **Campaigns**:
   - Tạo campaign "Flash Sale Sữa"
   - Set target: Xả 80% tồn kho trong 3 ngày
   - Actions: Auto-generate promotion actions
   - Track: Monitor progress daily

4. **Feedback**:
   - Sau campaign → Cập nhật điểm số
   - Nếu thành công → Điểm tăng (vì turnover tốt)
   - Lessons learned → Lưu vào Strategy History

---

## Database Tables

### Bảng chính

```sql
-- Điểm sản phẩm
product_scores
  - product_id, tenant_id, store_id
  - total_score (0-100)
  - classification (green/yellow/red/black)
  -- 7 tiêu chí scores...

-- Chiến dịch
campaigns
  - id (CMP-xxx)
  - tenant_id, store_id
  - name, type, status
  - start_date, end_date
  - target_revenue, target_orders

-- Target breakdown theo ngày
campaign_targets
  - id
  - campaign_id
  - target_date
  - target_revenue, target_orders
  - actual_revenue, actual_orders
  - check_in_times (morning/midday/evening)

-- Action recommendations
action_recommendations
  - id (ACT-xxx)
  - tenant_id, store_id
  - type (inventory/pricing/marketing/promotion/strategic)
  - priority (urgent/high/medium/low)
  - status (pending/in_progress/completed/dismissed)
  - title, description, suggestion
  - product_id, product_name
  - context_data (JSON)

-- Strategy history (tracking outcomes)
strategy_history
  - id
  - tenant_id, store_id
  - action_id
  - outcome (success/partial/failure/unknown)
  - effectiveness_score (0-100)
  - lessons_learned
  - created_at
```

---

## Hướng Dẫn Sử Dụng Nhanh

### 1. Xem điểm sản phẩm

```
1. Vào menu "Chiến lược bán hàng" (icon Star)
2. Xem danh sách sản phẩm với điểm số
3. Filter: Click vào màu sắc Green/Yellow/Red/Black
4. Click sản phẩm → Xem chi tiết 7 tiêu chí
5. Export Excel nếu cần
```

### 2. Xem dashboard hàng ngày

```
1. Vào menu "Chiến lược kinh doanh" (icon Target)
2. Xem 4 stat cards: Doanh thu, Đơn hàng, Tồn kho, Hết hạn
3. Scroll xuống → Action Queue
4. Click từng action để xem chi tiết
5. Mark as completed khi đã xử lý
6. Click "Làm mới" để update data
```

### 3. Tạo chiến dịch

```
1. Vào menu "Quản lý chiến dịch" (icon Trophy)
2. Click "Tạo chiến dịch"
3. Điền thông tin:
   - Tên: "Flash Sale Tháng 5"
   - Loại: Custom
   - Ngày: 1/5/2025 - 7/5/2025
   - Stores: All stores
4. Set targets:
   - Doanh thu: 50,000,000 VND
   - Đơn hàng: 200
5. Click "Tạo"
6. Theo dõi trong tab Analytics
```

### 4. Xử lý Action

```
1. Vào "Chiến lược kinh doanh"
2. Trong Action Queue, click action Urgent/High
3. Đọc recommendation:
   - Title: "Sắp hết hàng - Snack Oishi"
   - Suggestion: "Nhập gấp 21 units"
4. Thực hiện action (nhập hàng)
5. Quay lại → Click "Đã hoàn thành"
6. Action biến mất khỏi queue
```

---

## Tips & Best Practices

### Product Scores
- ✅ Chạy scoring scheduler ít nhất 1 lần/ngày
- ✅ Focus vào products Green để maintain
- ✅ Review products Black hàng tháng để quyết định ngừng KD
- ✅ Export report để họp team

### Daily Operations
- ✅ Check dashboard mỗi sáng (9h)
- ✅ Ưu tiên xử lý Urgent actions trước
- ✅ Mark completed để track progress
- ✅ Dùng multi-store comparison để learn từ store tốt nhất

### Campaigns
- ✅ Set target realistic (dựa trên data lịch sử)
- ✅ Check progress daily, không đợi cuối campaign
- ✅ Adjust nếu thấy target quá cao/thấp
- ✅ Document lessons learned sau mỗi campaign

---

## Troubleshooting

### Dashboard không hiển thị data
**Kiểm tra**:
1. Server có đang chạy không? (`npm run dev`)
2. Database connection OK?
3. Có orders/products data chưa?

### Actions không được tạo
**Kiểm tra**:
1. Product scoring đã chạy chưa? (Check `product_scores` table)
2. Có products active không?
3. Manual trigger: Click "Tạo hành động"

### Campaign progress = 0
**Kiểm tra**:
1. Campaign status = "Active"?
2. Có orders trong period của campaign không?
3. Store filter đúng chưa?

---

## Roadmap (Tính năng sắp tới)

### Version 1.2
- [ ] Automated action scheduling (generate actions every morning)
- [ ] Email/SMS alerts for urgent actions
- [ ] Forecasting: Predict next week's revenue

### Version 1.3
- [ ] AI-powered action recommendations
- [ ] A/B testing for strategies
- [ ] Advanced ROI analytics

### Version 2.0
- [ ] Integration với external ads (Facebook, Google)
- [ ] Automated campaign optimization
- [ ] Predictive inventory management

---

## Files Reference

### Frontend
```
client/src/pages/
  - product-scores.tsx       # Product scoring page
  - daily-operations.tsx     # Business strategy dashboard
  - campaigns.tsx            # Campaign management

client/src/components/
  - ActionCard.tsx           # Action item component
  - ActionQueue.tsx          # Action list component
  - CampaignForm.tsx         # Campaign create/edit
  - CampaignProgressCard.tsx # Campaign progress
  - StrategyEffectivenessChart.tsx
  - StrategyHistoryViewer.tsx
```

### Backend
```
server/
  - action-engine.ts         # 9 business rules
  - scoring-engine.ts        # Product scoring logic
  - scoring-scheduler.ts     # Auto-run every 6 hours
  - routes.ts                # API endpoints (line 4670+)
```

### Database
```
server/db/schema.ts
  - product_scores table
  - campaigns table
  - campaign_targets table
  - action_recommendations table
  - strategy_history table
```

---

## Tài liệu tham khảo

- **Framework nghiên cứu**: `Chiến lược kinh doanh.md` (700+ trang)
- **Multi-tenant implementation**: `MULTI-TENANT-IMPLEMENTATION.md`
- **Setup guide**: `SETUP.md`

---

**Last updated**: 30/01/2026
**Version**: 1.1.0
