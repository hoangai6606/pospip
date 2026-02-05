# Data Flow Diagram - POS System

## 1. Context Diagram (Level 0 DFD)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           POS SYSTEM                                         │
│                                                                              │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                   │
│  │   Customer   │    │   Supplier   │    │ Super Admin  │                   │
│  │              │    │              │    │              │                   │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘                   │
│         │                   │                    │                           │
│         │ View/Place Orders │                   │                           │
│         │------------------>│                   │                           │
│         │                   │                   │                           │
│         │                   │ Supply Products   │                           │
│         │                   │------------------>│                           │
│         │                   │                   │                           │
│         │                   │                   │ Manage Tenants            │
│         │                   │                   │------------------>         │
│         │                   │                   │                           │
│  ┌──────▼───────┐    ┌──────▼───────┐    ┌──────▼───────┐                   │
│  │ Store Staff  │    │  Store Admin │    │   System     │                   │
│  │              │    │              │    │   Database   │                   │
│  └──────────────┘    └──────────────┘    └──────────────┘                   │
│         │                   │                    ▲                           │
│         ├───────────────────┼────────────────────┴──►                        │
│         │                   │                   │                           │
└─────────┼───────────────────┼───────────────────┼───────────────────────────┘
          │                   │                   │
```

---

## 2. Level 1 DFD - Main Processes

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                               USER INTERFACE                                  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐      │
│  │  Login   │  │  Dashboard│  │   POS    │  │ Products │  │ Reports  │      │
│  │   Page   │  │   Page   │  │  Page    │  │  Page    │  │  Page    │      │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘      │
│       │             │             │             │             │             │
└───────┼─────────────┼─────────────┼─────────────┼─────────────┼─────────────┘
        │             │             │             │             │
        ▼             ▼             ▼             ▼             ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                           AUTHENTICATION                                      │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │  Process 1.0: Authenticate User                                         │  │
│  │    - Validate credentials                                               │  │
│  │    - Check role & permissions                                           │  │
│  │    - Create session                                                     │  │
│  └───────────────────────────────┬────────────────────────────────────────┘  │
└──────────────────────────────────┼──────────────────────────────────────────┘
                                   │
                                   ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                            API GATEWAY / ROUTER                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                    Process 2.0: Route Request                           │  │
│  │    - Parse request                                                      │  │
│  │    - Validate session                                                   │  │
│  │    - Extract tenant context                                             │  │
│  │    - Forward to appropriate handler                                     │  │
│  └───────────────────────────────┬────────────────────────────────────────┘  │
└──────────────────────────────────┼──────────────────────────────────────────┘
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                          │
        ▼                          ▼                          ▼
┌───────────────────┐  ┌───────────────────┐  ┌───────────────────┐
│  Process 3.0      │  │  Process 4.0      │  │  Process 5.0      │
│  Product Mgmt     │  │  Order Processing │  │  Inventory Mgmt   │
│                   │  │                   │  │                   │
│  - Create         │  │  - Create Order   │  │  - Stock In       │
│  - Read           │  │  - Validate Stock │  │  - Stock Out      │
│  - Update         │  │  - Calc Total     │  │  - Adjust         │
│  - Delete         │  │  - Process Pay    │  │  - Stock Check    │
│  - Bulk Import    │  │  - Handle Returns │  │  - Lot Mgmt       │
└─────┬─────┬───────┘  └─────┬─────┬───────┘  └─────┬─────┬───────┘
      │     │                  │     │                  │     │
      └─────┼──────────────────┼─────┼──────────────────┼─────┘
            │                  │     │                  │
            ▼                  ▼     ▼                  ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                            DATA STORE (D1)                                   │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐    │
│  │ Tenants │ │ Stores  │ │ Users   │ │ Products│ │ Orders  │ │Inventory│    │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘    │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐                 │
│  │Customers│ │Campaigns│ │ Actions │ │ Lots    │ │Activity │                 │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘                 │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Level 2 DFD - Order Processing

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         ORDER PROCESSING DETAIL                              │
└─────────────────────────────────────────────────────────────────────────────┘

     ┌──────────────────┐
     │   User (POS)     │
     └────────┬─────────┘
              │
              │ 1. Add items to cart
              ▼
     ┌──────────────────────────────────────────────┐
     │  Process 4.1: Validate Cart                  │
     │    - Check product availability              │
     │    - Verify quantities                       │
     │    - Calculate prices                        │
     └────────────────────┬─────────────────────────┘
                          │
                          │ 2. Create order
                          ▼
     ┌──────────────────────────────────────────────┐
     │  Process 4.2: Create Order                   │
     │    - Generate order ID                       │
     │    - Save order details                      │
     │    - Save order items                        │
     │    - Link to customer (if applicable)        │
     └────────────────────┬─────────────────────────┘
                          │
                          │ 3. Update inventory
                          ▼
     ┌──────────────────────────────────────────────┐
     │  Process 4.3: Update Inventory               │
     │    - Deduct stock from lots                  │
     │    - Create inventory movements (OUT)         │
     │    - Update product scores                   │
     └────────────────────┬─────────────────────────┘
                          │
                          │ 4. Process payment
                          ▼
     ┌──────────────────────────────────────────────┐
     │  Process 4.4: Process Payment                │
     │    - Record payment method                   │
     │    - Calculate change                        │
     │    - Update customer debt (if credit)        │
     └────────────────────┬─────────────────────────┘
                          │
                          │ 5. Log activity
                          ▼
     ┌──────────────────────────────────────────────┐
     │  Process 4.5: Log Activity                   │
     │    - Record action                           │
     │    - Store timestamp                         │
     │    - Link to user & store                    │
     └────────────────────┬─────────────────────────┘
                          │
                          ▼
     ┌──────────────────┐
     │ D1: Orders Table │
     │ D2: Inventory    │
     │ D3: Activity Log │
     └──────────────────┘
```

---

## 4. Level 2 DFD - Product Management

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        PRODUCT MANAGEMENT DETAIL                             │
└─────────────────────────────────────────────────────────────────────────────┘

     ┌──────────────────┐
     │   Store Admin    │
     └────────┬─────────┘
              │
              ├─────────────────────┬─────────────────────┬──────────────────┐
              │                     │                     │                  │
              │ Create/Update       │ Bulk Import          │ Delete           │
              ▼                     ▼                     ▼                  ▼
     ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
     │ Process 3.1      │  │ Process 3.2      │  │ Process 3.3      │
     │ CRUD Product     │  │ Bulk Import      │  │ Delete Product   │
     │                  │  │                  │  │                  │
     │ - Validate SKU   │  │ - Parse CSV/Excel│  │ - Check ref      │
     │ - Check dupes    │  │ - Validate data  │  │ - Soft delete    │
     │ - Save to DB     │  │ - Batch insert   │  │ - Archive        │
     └─────────┬────────┘  └─────────┬────────┘  └─────────┬────────┘
               │                    │                     │
               └────────────────────┼─────────────────────┘
                                    │
                                    ▼
     ┌──────────────────────────────────────────────┐
     │  Process 3.4: Update Product Scores         │
     │    - Calculate turnover rate                 │
     │    - Analyze profit margin                   │
     │    - Check expiry risk                       │
     │    - Assign classification (A/B/C/D)         │
     │    - Generate recommendations                │
     └────────────────────┬─────────────────────────┘
                          │
                          ▼
     ┌──────────────────┐
     │ D1: Products     │
     │ D2: Lots         │
     │ D3: Scores       │
     └──────────────────┘
```

---

## 5. Authentication & Authorization Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      AUTHENTICATION & AUTHORIZATION                          │
└─────────────────────────────────────────────────────────────────────────────┘

     ┌──────────────┐
     │    User      │
     └──────┬───────┘
            │
            │ 1. Submit credentials
            ▼
     ┌──────────────────────────────────────────────────────────────────┐
     │                     CLIENT SIDE                                    │
     │  ┌────────────────────────────────────────────────────────────┐  │
     │  │ AuthContext.tsx - Manages auth state                       │  │
     │  │   - Stores user info                                       │  │
     │  │   - Handles login/logout                                   │  │
     │  │   - Persists session                                       │  │
     │  └────────────────────────────────────────────────────────────┘  │
     └───────────────────────────┬──────────────────────────────────────┘
                               │
                               │ POST /api/auth/login
                               │
                               ▼
     ┌──────────────────────────────────────────────────────────────────┐
     │                     SERVER SIDE                                    │
     │  ┌────────────────────────────────────────────────────────────┐  │
     │  │ Passport.js Authentication                                  │  │
     │  │   1. Find user by username                                 │  │
     │  │   2. Compare password hash (bcrypt)                        │  │
     │  │   3. Check account expiration                              │  │
     │  │   4. Load tenant & store info                              │  │
     │  └────────────────────────────────────────────────────────────┘  │
     │                                    │                               │
     │                                    ▼                               │
     │  ┌────────────────────────────────────────────────────────────┐  │
     │  │ Session Middleware (express-session)                       │  │
     │  │   - Create session in PostgreSQL                           │  │
     │  │   - Set session cookie                                     │  │
     │  │   - Store user permissions                                 │  │
     │  └────────────────────────────────────────────────────────────┘  │
     └───────────────────────────┬──────────────────────────────────────┘
                               │
                               │ Session Response
                               │
                               ▼
     ┌──────────────────────────────────────────────────────────────────┐
     │                     CLIENT (Response Handler)                     │
     │  ┌────────────────────────────────────────────────────────────┐  │
     │  │ - Store user in context                                     │  │
     │  │ - Redirect to appropriate page                              │  │
     │  │ - Set up React Query caching                                │  │
     │  └────────────────────────────────────────────────────────────┘  │
     └──────────────────────────────────────────────────────────────────┘
```

---

## 6. Multi-Tenant Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         MULTI-TENANT ISOLATION                              │
└─────────────────────────────────────────────────────────────────────────────┘

     ┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
     │   Tenant A      │      │   Tenant B      │      │ Super Admin     │
     │  (Store A1)     │      │  (Store B1)     │      │                 │
     └────────┬────────┘      └────────┬────────┘      └────────┬────────┘
              │                        │                        │
              │                        │                        │
              ▼                        ▼                        ▼
     ┌─────────────────────────────────────────────────────────────────────┐
     │                    TENANT ISOLATION MIDDLEWARE                       │
     │  ┌───────────────────────────────────────────────────────────────┐  │
     │  │ Process: Extract tenantId from session                         │  │
     │  │                                                                 │  │
     │  │  IF SuperAdmin → Access all tenants (with tenantId param)     │  │
     │  │  ELSE → Filter by user's tenantId                              │  │
     │  └───────────────────────────────────────────────────────────────┘  │
     └─────────────────────────────────────────────────────────────────────┘
              │                        │                        │
              │ tenantId=A             │ tenantId=B             │ all
              ▼                        ▼                        ▼
     ┌─────────────────────────────────────────────────────────────────────┐
     │                              DATABASE                                │
     │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
     │  │   Products  │  │   Orders    │  │  Customers  │  │   Stores    │ │
     │  │ tenantId=A  │  │ tenantId=A  │  │ tenantId=A  │  │ tenantId=A  │ │
     │  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘ │
     │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │
     │  │   Products  │  │   Orders    │  │  Customers  │  │   Stores    │ │
     │  │ tenantId=B  │  │ tenantId=B  │  │ tenantId=B  │  │ tenantId=B  │ │
     │  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘ │
     └─────────────────────────────────────────────────────────────────────┘
```

---

## 7. Database Schema Relationships (ERD)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ENTITY RELATIONSHIPS                              │
└─────────────────────────────────────────────────────────────────────────────┘

    ┌─────────────┐
    │   TENANTS   │
    │  ═════════  │
    │ • id        │
    │ • name      │
    │ • expiresAt │
    │ • package   │
    └──────┬──────┘
           │ 1
           │
           │ *
    ┌──────▼──────┐     ┌─────────────┐     ┌─────────────┐
    │   STORES    │     │   USERS     │     │  CUSTOMERS  │
    │  ═════════  │     │  ═════════  │     │  ═════════  │
    │ • id        │     │ • id        │     │ • id        │
    │ • tenantId  │◄────┤ • tenantId  │     │ • tenantId  │
    │ • name      │     │ • storeId   │     │ • name      │
    │ • address   │     │ • role      │     │ • phone     │
    └──────┬──────┘     └──────┬──────┘     │ • debt      │
           │                   │             └──────┬──────┘
           │ 1                 │ 1                   │
           │                   │                     │ 1
           │ *                 │ *                   │
    ┌──────▼──────┐     ┌──────▼──────┐     ┌────────▼──────┐
    │   PRODUCTS  │     │   ORDERS    │     │ DEBT PAYMENTS │
    │  ═════════  │     │  ═════════  │     │  ═══════════  │
    │ • id        │     │ • id        │     │ • id         │
    │ • tenantId  │     │ • tenantId  │◄────┤ • customerId  │
    │ • storeId   │     │ • storeId   │     │ • amount     │
    │ • sku       │     │ • customerId│     └──────────────┘
    │ • name      │     │ • total     │
    │ • price     │     │ • status    │
    └──────┬──────┘     └──────┬──────┘
           │                   │
           │ 1                 │ 1
           │                   │
           │ *                 │ *
    ┌──────▼──────┐     ┌──────▼──────┐
    │    LOTS     │     │ ORDER ITEMS │
    │  ═════════  │     │  ═════════  │
    │ • id        │     │ • id        │
    │ • productId │◄────┤ • orderId   │
    │ • expiry    │     │ • productId │
    │ • quantity  │     │ • quantity  │
    └──────┬──────┘     │ • price     │
           │            └─────────────┘
           │
           │ 1
           │
           │ *
    ┌──────▼──────┐
    │ INVENTORY   │
    │ MOVEMENTS   │
    │  ═════════  │
    │ • id        │
    │ • lotId     │
    │ • type      │
    │ • quantity  │
    └─────────────┘

    ┌─────────────┐     ┌─────────────┐
    │ CAMPAIGNS   │     │  ACTIONS    │
    │  ═════════  │     │  ═════════  │
    │ • id        │     │ • id        │
    │ • tenantId  │     │ • tenantId  │
    │ • storeId   │     │ • campaignId│
    │ • targets   │     │ • priority  │
    │ • status    │     │ • status    │
    └─────────────┘     └─────────────┘
```

---

## 8. Data Dictionary

| Entity | Description | Key Fields |
|--------|-------------|------------|
| **Tenants** | Customer/Business using the software | id, name, expiresAt, packageType, maxStores |
| **Stores** | Physical store locations | id, tenantId, name, address, phone, status |
| **Users** | Application users with roles | id, tenantId, storeId, username, role, permissions |
| **Products** | Product catalog | id, tenantId, sku, barcode, name, category, price, cost, stock |
| **Product Lots** | Batch/lot tracking | id, productId, expiry, quantity, costPrice |
| **Inventory Movements** | Stock transaction history | id, lotId, type (IN/OUT/ADJUST), quantity, reference |
| **Orders** | Sales orders | id, tenantId, storeId, customerId, total, paymentMethod, status |
| **Order Items** | Order line items | id, orderId, productId, quantity, price, lotId |
| **Customers** | Customer information | id, tenantId, name, phone, address, debt |
| **Debt Payments** | Customer debt payment history | id, customerId, amount, paymentDate |
| **Import Receipts** | Stock purchase receipts | id, supplier, total, items, receivedDate |
| **Stock Checks** | Physical inventory counts | id, storeId, checkDate, status, differences |
| **Campaigns** | Marketing campaigns | id, tenantId, name, targets, progress, status |
| **Actions** | Business recommendations | id, tenantId, type, priority, description, status |
| **Activity Logs** | Audit trail | id, userId, action, entityType, entityId, timestamp |
| **Product Scores** | Product performance scores | id, productId, turnover, profit, expiryRisk, classification |

---

## 9. API Endpoints Summary

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | User login |
| POST | `/api/auth/logout` | User logout |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/auth/register` | Register new user |

### Products
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/products` | List products (paginated, filterable) |
| GET | `/api/products/:id` | Get product details |
| POST | `/api/products` | Create product |
| PUT | `/api/products/:id` | Update product |
| DELETE | `/api/products/:id` | Delete product |
| POST | `/api/products/bulk` | Bulk import products |
| GET | `/api/products/:productId/lots` | Get product lots |

### Orders
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/orders` | List orders |
| GET | `/api/orders/:id` | Get order details |
| POST | `/api/orders` | Create order |
| DELETE | `/api/orders/:id` | Delete order |
| POST | `/api/orders/:id/return` | Return order |
| POST | `/api/orders/bulk` | Bulk import orders |

### Inventory
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/inventory/movements` | Stock movement history |
| POST | `/api/inventory/movements` | Create movement |
| GET | `/api/stock-checks` | List stock checks |
| POST | `/api/stock-checks` | Create stock check |

### Reports
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/reports/sales` | Sales reports |
| GET | `/api/reports/daily` | Daily operations report |
| GET | `/api/strategy/campaigns` | Campaign reports |
| GET | `/api/strategy/actions` | Action recommendations |

---

## 10. Technology Stack

### Frontend
- **Framework**: React 18 + TypeScript
- **Routing**: Wouter
- **State Management**: React Query (TanStack Query)
- **UI Components**: Radix UI + Tailwind CSS
- **Build Tool**: Vite

### Backend
- **Framework**: Express.js + TypeScript
- **Database**: PostgreSQL
- **ORM**: Drizzle ORM
- **Authentication**: Passport.js + express-session
- **Session Store**: PostgreSQL (connect-pg-simple)

### Infrastructure
- **Multi-tenant**: Tenant-scoped data isolation
- **Role-based Access**: SuperAdmin, AdminPip, StaffPip, StaffPipCustom
- **Audit Logging**: Activity logs for all actions
