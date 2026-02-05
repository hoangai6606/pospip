# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**PosPip** is a multi-tenant Point of Sale (POS) system built with TypeScript, Express, React, and PostgreSQL. It supports multiple stores/tenants with role-based access control (AdminPip, StaffPip, StaffPipCustom, SuperAdmin).

### Architecture

- **Monorepo structure**: `client/` (React frontend), `server/` (Express backend), `shared/` (TypeScript schemas)
- **Database**: PostgreSQL with Drizzle ORM
- **Multi-tenancy**: Tenant-scoped data isolation using middleware
- **Session-based auth**: express-session with PostgreSQL session store
- **Frontend routing**: Wouter (lightweight React router)
- **UI components**: Radix UI primitives with Tailwind CSS styling

## Development Commands

```bash
# Start development server (serves both API and client on port 3000)
npm run dev

# Type checking
npm run check
npx tsc --noEmit

# Database operations
npm run db:push       # Push schema changes to database
npx drizzle-kit generate  # Generate migration files

# Reset all data (use with caution)
npm run reset:data

# Build for production
npm run build
npm start
```

## Key Architecture Patterns

### Multi-Tenant Isolation

All data queries must be scoped to the current tenant. The `tenantMiddleware` in `server/middleware/tenant.ts` automatically adds `tenantId` and `storeId` to requests. Routes should use these values from `req.session` to filter data:

```typescript
// In routes, always filter by tenant
const tenantId = req.session?.user?.tenantId;
const storeId = req.session?.user?.storeId; // May be null for multi-store

await db.select().from(products)
  .where(eq(products.tenantId, tenantId));
```

### ID Generation

Entity IDs use custom prefixes for readability:
- Products: `PROD-xxx` (counter-based)
- Orders: `ORD-xxx` (counter-based)
- Users: `Pip-xxx` (counter-based)
- Campaigns: `CMP-xxx`
- Actions: `ACT-xxx`
- Tenants: UUID
- Stores: `STORE-xxx`

Counter tables (`product_counter`, `order_counter`, etc.) track sequential IDs. Use the pattern in `server/routes.ts` for generating new IDs.

### Authentication & Authorization

- **Authentication**: Session-based via `server/auth.ts` and `server/session.ts`
- **Authorization**: Three roles with different permission levels:
  - `AdminPip`: Full access to all features
  - `StaffPip`: Full access except account management
  - `StaffPipCustom`: Granular permissions via `permissions` array
  - `SuperAdmin`: Cross-tenant admin access (no tenantId)

Use middleware in routes:
```typescript
requireAuth          // Check if logged in
requireAdmin         // AdminPip only
requirePermission(code)  // Check specific permission (e.g., "products.delete")
```

### Permission System

Permissions are defined in `shared/schema.ts` (`PERMISSIONS` array) with structure: `category.action` (e.g., `products.view`, `pos.sell`).

### Database Schema

- **Tenant tables**: `tenants`, `stores`, `tenant_settings`
- **Core tables**: `users`, `products`, `orders`, `order_items`, `inventory_movements`
- **Multi-store support**: Most tables have `tenantId` and `storeId` fields
- **Enum types**: Defined in `server/db/schema.ts` using Drizzle's `pgEnum`

### Shared Types

All TypeScript schemas and Zod validators are in `shared/schema.ts`. This file is the single source of truth for:
- Database table definitions
- Zod validation schemas
- TypeScript types (inferred from schemas)
- Enum constants and labels (Vietnamese)

When adding new features:
1. Add table definition to `server/db/schema.ts`
2. Add Zod schema to `shared/schema.ts`
3. Export types for use in both frontend and backend

## Important Implementation Details

### Product Scoring System

Products are scored 0-10 (stored 0-100) based on 7 criteria with weights:
- Stock Status (20%), Turnover (20%), Repurchase Rate (15%)
- Expiry Warning (15%), Profit Margin (15%), Price Stability (10%), Market Trend (5%)

Classification: green (8-10), yellow (6-7.9), red (4-5.9), black (<4)

Scheduler runs periodically (`server/scoring-scheduler.ts`) to recalculate scores.

### Campaign & Action System

- **Campaigns**: Multi-day sales targets with daily breakdowns
- **Actions**: AI-generated recommendations based on scores/metrics
- **Strategy History**: Learning system tracking action outcomes
- **Notifications**: Tenant-scoped alerts for campaigns, stock, expiry

### Import/Export

- **Products**: CSV import via `server/import-real-csv.ts`
- **Orders**: Excel bulk import via `server/bulk-orders.ts`
- **Import Receipts**: Goods receipt with lot tracking

### Currency Handling

All monetary values are stored as integers in VND (Vietnamese Dong). For display:
- Revenue > 1,000,000: Divide by 1,000,000 and show "triệu"
- Otherwise: Divide by 1,000 and show "nghìn"

### Frontend Context

- **AuthContext**: User session, login/logout
- **OrderContext**: Active cart/POS order state
- **NotificationContext**: Real-time notifications

### Styling

- Tailwind CSS with custom config
- Components in `client/src/components/ui/` follow Radix UI patterns
- Icons from `lucide-react`
- Charts via `recharts`

## File Organization

```
server/
├── db/
│   ├── schema.ts        # All Drizzle table definitions
│   └── db.ts            # Database connection
├── routes/
│   ├── super-admin.ts   # SuperAdmin routes (cross-tenant)
│   ├── stores.ts        # Store management
│   └── notifications.ts # Notification endpoints
├── middleware/
│   └── tenant.ts        # Multi-tenant isolation middleware
├── auth.ts              # Authentication logic
├── session.ts           # Session configuration
├── routes.ts            # Main API routes (POS, products, orders, etc.)
├── action-engine.ts     # Campaign/action generation logic
├── scoring-engine.ts    # Product scoring algorithms
└── index.ts             # Express app setup

client/src/
├── pages/               # Route components
├── components/          # Reusable UI components
├── contexts/            # React contexts (Auth, Order, Notification)
└── main.tsx             # React entry point

shared/
└── schema.ts            # Shared TypeScript/Zod schemas
```

## Environment Variables

Required in `.env`:
- `DATABASE_URL`: PostgreSQL connection string
- `PORT`: Server port (default: 3000)
- `NODE_ENV`: development | production

## Common Tasks

### Adding a New API Endpoint

1. Add route handler in `server/routes.ts` or create new route file
2. Apply middleware: `requireAuth`, `requirePermission(code)`
3. Filter queries by `tenantId` from session
4. Return JSON responses

### Adding a New Page

1. Create component in `client/src/pages/`
2. Add route in `client/src/App.tsx`
3. Page should wrap itself in appropriate layout (MainLayout for regular pages)

### Database Schema Changes

1. Modify table in `server/db/schema.ts`
2. Run `npm run db:push` to update database
3. Update `shared/schema.ts` with corresponding Zod schema
4. Update types in frontend components

### Adding Permissions

1. Add permission code to `PERMISSIONS` array in `shared/schema.ts`
2. Add to `ALL_PERMISSIONS` in `server/routes.ts`
3. Use `requirePermission(code)` middleware on routes
4. Update frontend permission checks in `client/src/contexts/AuthContext.tsx`

## Testing & Debugging

- Use `console.log` with prefixes like `[AUTH]`, [DEBUG]`, `[ERROR]` for log filtering
- Session debugging is enabled - shows session user/ID on auth-protected routes
- In development, Vite serves client on separate HMR port with API proxy

## Deployment Notes

- Production build serves static files from `dist/public/`
- Product scoring runs every 6 hours in production (configurable in `server/index.ts`)
- Ensure PostgreSQL database is provisioned and `DATABASE_URL` is set
