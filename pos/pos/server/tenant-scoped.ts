/**
 * Tenant-Scoped Database Query Helpers
 *
 * Helper functions to automatically filter queries by tenant.
 * Use these in all API routes that return data.
 */

import { eq, and, or, SQL, SQLChunk } from "drizzle-orm";

export interface TenantContext {
  tenantId?: string;
  storeId?: string;
  tenantType?: "single_store" | "multi_store";
  isSuperAdmin: boolean;
  userId: string;
  userRole: string;
  assignedStores: string[];
}

/**
 * Add tenant filtering to SQL WHERE conditions
 * For Super Admin: returns no filter (can see all)
 * For Tenant Admin: returns tenant filter
 */
export function getTenantFilter(tenantId: string | undefined): SQLChunk | undefined {
  if (!tenantId) return undefined;
  // Return a raw SQL chunk for tenant filtering
  return sql`tenant_id = ${tenantId}` as any;
}

/**
 * Add tenant filtering to SQL WHERE conditions with OR support
 */
export function getTenantFilterSql(tenantId: string | undefined, isSuperAdmin: boolean): string {
  if (isSuperAdmin) return "1=1"; // Super Admin sees all
  if (!tenantId) return "1=0"; // No tenant = no access
  return `tenant_id = '${tenantId}'`;
}

/**
 * Get store filter SQL
 */
export function getStoreFilterSql(
  storeId: string | undefined,
  tenantType: "single_store" | "multi_store" | undefined,
  assignedStores: string[]
): string {
  if (tenantType === "multi_store" && assignedStores.length > 0) {
    // Multi-store: filter by assigned stores
    const storesList = assignedStores.map(s => `'${s}'`).join(',');
    return `store_id IN (${storesList})`;
  }
  if (storeId) {
    // Single-store: filter by store
    return `store_id = '${storeId}'`;
  }
  return "1=1"; // No store filter
}

import { sql } from "drizzle-orm";
export { sql };
