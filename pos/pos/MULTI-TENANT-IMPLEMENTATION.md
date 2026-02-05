# Multi-Tenant Architecture Implementation - PosPip

## 📋 Tóm tắt

Tài liệu này mô tả việc chuyển đổi PosPip từ single-store sang **multi-tenant SaaS architecture**.

**Ngày thực hiện:** Tháng 1/2026

---

## 1. Bối cảnh & Vấn đề

### Vấn đề gốc
- PosPip chỉ hỗ trợ 1 cửa hàng cho mỗi instance
- Khách hàng có nhiều chi nhánh không thể quản lý tất cả trong 1 hệ thống
- Không có cách để bán "gói phần mềm" cho nhiều khách hàng khác nhau

### Giải pháp
Chuyển sang kiến trúc **Multi-tenant SaaS**:
- Nhiều "tenant" (khách hàng) chung 1 hệ thống
- Mỗi tenant có dữ liệu hoàn toàn riêng biệt
- Hỗ trợ 2 gói: Single-Store và Multi-Store
- Có Super Admin Portal để quản lý tất cả tenants

---

## 2. Ba cấp độ truy cập

```
┌─────────────────────────────────────────────────────────────┐
│              SUPER ADMIN (Chủ sở hữu phần mềm)              │
│  - Bạn và nhân viên                                          │
│  - Truy cập: /super-admin                                   │
│  - Quản lý tất cả tenants                                   │
│  - Không thuộc tenant nào (tenantId = NULL)                 │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  TENANT (Khách hàng mua gói)                │
│  - Doanh nghiệp mua phần mềm                                │
│  - Có gói Single-Store hoặc Multi-Store                     │
│  - Quản lý cửa hàng và nhân viên                            │
│  - Truy cập: /                                              │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                  TENANT STAFF (Nhân viên)                   │
│  - Nhân viên làm việc tại cửa hàng                          │
│  - Chỉ truy cập dữ liệu được phân công                      │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema Changes

### 3.1 Bảng mới

#### `tenants` - Gói phần mềm
```sql
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR NOT NULL,                    -- Tên doanh nghiệp
  type tenant_type NOT NULL DEFAULT 'single_store',  -- 'single_store' | 'multi_store'
  status tenant_status NOT NULL DEFAULT 'active',   -- 'active' | 'suspended' | 'expired'
  maxStores INTEGER NOT NULL DEFAULT 1,      -- Giới hạn số cửa hàng
  maxUsers INTEGER NOT NULL DEFAULT 5,       -- Giới hạn số users
  expiresAt TIMESTAMP,                       -- Ngày hết hạn
  createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
  updatedAt TIMESTAMP NOT NULL DEFAULT NOW()
);
```

#### `stores` - Chi nhánh cửa hàng
```sql
CREATE TABLE stores (
  id TEXT PRIMARY KEY,                      -- STORE-xxxxx format
  tenantId UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name VARCHAR NOT NULL,                    -- Tên chi nhánh
  address TEXT,
  phone VARCHAR,
  isActive BOOLEAN NOT NULL DEFAULT TRUE,
  createdAt TIMESTAMP NOT NULL DEFAULT NOW(),
  updatedAt TIMESTAMP NOT NULL DEFAULT NOW()
);
```

#### `tenant_settings` - Cấu hình tenant
```sql
CREATE TABLE tenant_settings (
  tenantId UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  logoUrl VARCHAR,
  primaryColor VARCHAR,
  currency VARCHAR NOT NULL DEFAULT 'VND',
  dateFormat VARCHAR NOT NULL DEFAULT 'DD/MM/YYYY'
);
```

### 3.2 Enum mới

```sql
-- Loại gói phần mềm
CREATE TYPE tenant_type AS ENUM ('single_store', 'multi_store');

-- Trạng thái tenant
CREATE TYPE tenant_status AS ENUM ('active', 'suspended', 'expired');

-- Role user (đã thêm SuperAdmin)
CREATE TYPE user_role AS ENUM ('AdminPip', 'StaffPip', 'StaffPipCustom', 'SuperAdmin');
```

### 3.3 Cột thêm vào `users`

```sql
ALTER TABLE users ADD COLUMN tenantId UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE users ADD COLUMN storeId TEXT REFERENCES stores(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN assignedStores JSONB;  -- Array store IDs
ALTER TABLE users ADD COLUMN isSuperAdmin BOOLEAN NOT NULL DEFAULT FALSE;
```

### 3.4 Cột thêm vào tất cả bảng dữ liệu

Mọi bảng data đều có thêm:
```sql
ALTER TABLE <table> ADD COLUMN tenantId UUID REFERENCES tenants(id) ON DELETE CASCADE;
ALTER TABLE <table> ADD COLUMN storeId TEXT REFERENCES stores(id) ON DELETE SET NULL;
```

Áp dụng cho:
- `products`, `product_lots`
- `orders`, `order_items`
- `customers`
- `inventory_movements`
- `stock_checks`
- `import_receipts`
- `debt_payments`
- `product_scores`, `product_score_history`
- `campaigns`, `action_recommendations`
- `strategy_history`
- `activity_logs`

---

## 4. Files Backend đã tạo/sửa

### Files mới

| File | Mô tả |
|------|-------|
| `server/run-migration.ts` | SQL migration script - tạo bảng, enum, cột mới |
| `server/migrate-to-tenant.ts` | Data migration - gán data hiện tại vào default tenant |
| `server/create-super-admin.ts` | Tạo Super Admin user |
| `server/reset-super-admin.ts` | Reset password Super Admin |
| `server/fix-user-role-enum.ts` | Fix enum user_role |
| `server/middleware/tenant.ts` | Tenant isolation middleware |
| `server/routes/super-admin.ts` | Super Admin API routes |
| `server/routes/stores.ts` | Store management API routes |

### Files đã sửa

| File | Thay đổi |
|------|----------|
| `server/db/schema.ts` | Thêm tenants, stores, tenant_settings tables; thêm cột tenantId, storeId vào all tables |
| `server/auth.ts` | Return tenant, store info trong authenticateUser() |
| `server/index.ts` | Apply tenantMiddleware, register Super Admin & Stores routes |

---

## 5. Files Frontend đã tạo/sửa

### Files mới

| File | Mô tả |
|------|-------|
| `client/src/components/StoreSelector.tsx` | Dropdown chọn store (cho multi-store) |
| `client/src/pages/stores.tsx` | Trang quản lý cửa hàng |
| `client/src/pages/super-admin.tsx` | Super Admin Portal |

### Files đã sửa

| File | Thay đổi |
|------|----------|
| `client/src/contexts/AuthContext.tsx` | Thêm isSuperAdmin, tenantType, currentStoreId, setCurrentStore() |
| `client/src/components/Sidebar.tsx` | Thêm StoreSelector, menu items cho Stores và Super Admin |
| `client/src/App.tsx` | Thêm routes: /stores, /super-admin |

---

## 6. API Routes mới

### Super Admin Routes (chỉ Super Admin)

```
GET    /api/super-admin/summary           - Tổng quan hệ thống
GET    /api/super-admin/tenants           - List tất cả tenants
POST   /api/super-admin/tenants           - Tạo tenant mới
PUT    /api/super-admin/tenants/:id       - Update tenant
PUT    /api/super-admin/tenants/:id/upgrade - Nâng cấp Single→Multi
GET    /api/super-admin/tenants/:id/stats - Thống kê tenant
POST   /api/super-admin/tenants/:id/suspend - Khóa tenant
POST   /api/super-admin/tenants/:id/activate - Mở lại tenant
```

### Store Routes (cho Multi-Store Tenants)

```
GET    /api/stores              - List cửa hàng của tenant
POST   /api/stores              - Tạo cửa hàng mới
GET    /api/stores/:id          - Chi tiết cửa hàng
PUT    /api/stores/:id          - Sửa cửa hàng
DELETE /api/stores/:id          - Xóa cửa hàng
POST   /api/stores/:id/set-default - Đặt làm mặc định
```

---

## 7. Cách truy cập Super Admin

### Tạo Super Admin user

```bash
# Chạy script tạo Super Admin
npx tsx server/create-super-admin.ts
```

### Thông tin đăng nhập mặc định

```
Username: superadmin
Password: admin123
URL: http://localhost:3001/super-admin
```

> ⚠️ **QUAN TRỌNG:** Đổi password ngay sau lần đăng nhập đầu!

### Reset password Super Admin

```bash
npx tsx server/reset-super-admin.ts
```

---

## 8. Migration đã chạy

### SQL Migration (run-migration.ts)

✅ Hoàn thành - đã tạo:
- Enums: `tenant_type`, `tenant_status`
- Update `user_role` enum thêm `SuperAdmin`
- Tables: `tenants`, `stores`, `tenant_settings`
- Columns: `tenantId`, `storeId` vào 13 tables
- Indexes cho performance

### Data Migration (migrate-to-tenant.ts)

✅ Hoàn thành - đã:
- Tạo default tenant: "Default Tenant"
- Tạo default store: "Cửa hàng chính" (ID: `STORE-1768569624462`)
- Gán tất cả data hiện tại vào default tenant

**Không mất dữ liệu!**

---

## 9. Hai gói phần mềm

| Tính năng | Single-Store | Multi-Store |
|-----------|--------------|-------------|
| Số cửa hàng tối đa | 1 | Unlimited |
| Giao diện | Giao diện gốc | Có Store Selector |
| Quản lý cửa hàng | Không | Có (/stores) |
| Chuyển store | Không cần | Dropdown chọn |
| Nâng cấp | ✅ Single→Multi | ❌ Không downgrade |

---

## 10. Công việc PENDING (Cần làm)

### QUAN TRỌNG - Update routes hiện tại

Tất cả API routes cần **filter by tenantId** từ `req.tenantContext`:

```typescript
// ❌ SAi - không filter
app.get("/api/products", async (req, res) => {
  const products = await db.select().from(products);
  res.json(products);
});

// ✅ ĐÚNG - filter by tenant
app.get("/api/products", async (req, res) => {
  const tc = req.tenantContext;
  const products = await db.select().from(products)
    .where(eq(products.tenantId, tc.tenantId));
  res.json(products);
});
```

**Files cần update:**
- `server/routes.ts` - Tất cả product, order, customer, inventory endpoints
- Bất kỳ file nào query database trực tiếp

### Kiểm tra list

- [ ] Products API - filter by tenantId/storeId
- [ ] Orders API - filter by tenantId/storeId
- [ ] Customers API - filter by tenantId/storeId
- [ ] Inventory API - filter by tenantId/storeId
- [ ] Stock Checks API - filter by tenantId/storeId
- [ ] Import Receipts API - filter by tenantId/storeId
- [ ] Debts API - filter by tenantId/storeId
- [ ] Reports API - filter by tenantId
- [ ] All other data APIs

---

## 11. Testing Checklist

### Super Admin Portal
- [ ] Đăng nhập với superadmin/admin123
- [ ] Xem summary cards
- [ ] Tạo tenant mới
- [ ] Nâng cấp single→multi store
- [ ] Khóa/activate tenant

### Multi-Store Tenant
- [ ] Đăng nhập với user multi-store
- [ ] Thấy Store Selector
- [ ] Chuyển giữa các stores
- [ ] Tạo/sửa/xóa store
- [ ] Data được filter đúng theo store

### Single-Store Tenant
- [ ] Đăng nhập với user single-store
- [ ] KHÔNG thấy Store Selector
- [ ] KHÔNG thấy menu "Quản lý cửa hàng"
- [ ] Vẫn hoạt động bình thường

### Data Isolation
- [ ] User tenant A KHÔNG thấy data của tenant B
- [ ] Super Admin có thể xem tất cả (nếu cần)

---

## 12. Scripts hữu ích

```bash
# Kiểm tra users trong database
npx tsx server/check-users.ts

# Kiểm tra enum values
npx tsx server/check-enum.ts

# Test login
npx tsx server/test-login.ts

# Tạo Super Admin
npx tsx server/create-super-admin.ts

# Reset Super Admin password
npx tsx server/reset-super-admin.ts
```

---

## 13. Khắc phục sự cố

### Server không启动
```bash
# Kill process trên port 3001
netstat -ano | findstr :3001
wmic process where "ProcessId=<PID>" delete

# Restart
npm run dev
```

### Lỗi "Unauthorized - No session found"
Đã fix trong `server/middleware/tenant.ts` - middleware giờ skip frontend routes.

### Lỗi enum user_role_old
```bash
npx tsx server/fix-user-role-enum.ts
```

---

## 13. APIs đã được cập nhật (Tenant Isolation)

### ✅ Hoàn thành

| API | Method | Thay đổi |
|-----|--------|----------|
| `/api/auth/accounts` | GET | Filter by tenantId |
| `/api/auth/accounts/:id` | DELETE | Check tenant ownership |
| `/api/auth/register` | POST | Set tenantId, storeId from current user |
| `/api/users/:id/permissions` | PATCH | Check tenant ownership |
| `/api/products` | GET | Filter by tenantId |
| `/api/products` | POST | Set tenantId, storeId |
| `/api/orders` | GET | Filter by tenantId |
| `/api/orders` | POST | Set tenantId, storeId |
| `/api/customers` | GET | Filter by tenantId |
| `/api/customers` | POST | Set tenantId, storeId |

### ⏳ Cần tiếp tục fix

| API | Method | Note |
|-----|--------|------|
| `/api/products/:id` | PATCH/DELETE | Add tenant ownership check |
| `/api/orders/:id` | GET | Add tenant ownership check |
| `/api/orders/:id/return` | POST | Already uses transaction |
| `/api/inventory/*` | ALL | Filter by tenant |
| `/api/stock-checks/*` | ALL | Filter by tenant |
| `/api/reports/*` | ALL | Filter by tenant |
| `/api/import-receipts/*` | ALL | Filter by tenant |

### Pattern để fix thêm APIs

```typescript
// 1. GET APIs - Filter by tenant
app.get("/api/xxx", async (req: Request, res: Response) => {
  const tc = (req as any).tenantContext;
  const tenantFilter = tc?.isSuperAdmin
    ? (req.query.tenantId as string) || null
    : tc?.tenantId;

  if (!tenantFilter && !tc?.isSuperAdmin) {
    return res.status(403).json({ message: "Forbidden" });
  }

  const data = await db.select()
    .from(table)
    .where(tenantFilter ? eq(table.tenantId, tenantFilter) : undefined);
});

// 2. POST APIs - Set tenant
app.post("/api/xxx", async (req: Request, res: Response) => {
  const tc = (req as any).tenantContext;
  const tenantId = tc?.tenantId;
  const storeId = tc?.storeId;

  await db.insert(table).values({
    ...req.body,
    tenantId,
    storeId,
  });
});

// 3. PATCH/DELETE - Check ownership
app.patch("/api/xxx/:id", async (req: Request, res: Response) => {
  const tc = (req as any).tenantContext;
  const item = await db.select().from(table).where(eq(table.id, id)).limit(1);

  if (!tc?.isSuperAdmin && item[0]?.tenantId !== tc?.tenantId) {
    return res.status(403).json({ message: "Forbidden" });
  }
  // ... continue with update/delete
});
```

---

## 14. Lưu ý quan trọng cho developer tiếp theo

1. **Mọi query database PHẢI filter by tenantId**
2. **Super Admin không có tenantId (NULL)**
3. **Middleware tenant.ts tự động xử lý isolation**
4. **Frontend routes không cần session check** - chỉ API routes
5. **Test kỹ với cả 2 loại tenant** (single & multi-store)

---

## 15. Liên hệ & Tài liệu tham khảo

- Drizzle ORM: https://orm.drizzle.team/
- Express Session: https://github.com/expressjs/session
- Multi-tenant patterns: https://www.postgresql.org/docs/current/ddl-constraints.html

---

**Người thực hiện:** Claude (AI Assistant)
**Ngày:** 16/01/2026
