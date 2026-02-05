import { db, sqlClient } from "./db/db";
import { products, orders, orderItems, orderCounter, inventoryMovements } from "./db/schema";
import { eq, sql, inArray } from "drizzle-orm";
import { randomUUID } from "crypto";
import type { BulkOrderItem, BulkOrderResult } from "../shared/schema";
import type { Request } from "express";

interface ProductInfo {
  id: string;
  sku: string;
  name: string;
  unit: string;
  currentStock: number;
}

/**
 * Parse Excel/CSV data và nhóm các items theo orderId (Mã đơn từ Excel)
 */
export function groupItemsByOrderId(items: BulkOrderItem[]): Map<string, BulkOrderItem[]> {
  const grouped = new Map<string, BulkOrderItem[]>();

  for (const item of items) {
    // Nếu có orderId, nhóm theo orderId; nếu không, tạo unique ID cho mỗi item
    const key = item.orderId || `__auto_${randomUUID()}`;
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key)!.push(item);
  }

  return grouped;
}

/**
 * Validate và lấy thông tin sản phẩm theo SKU
 */
export async function validateAndGetProducts(
  items: BulkOrderItem[]
): Promise<{ validItems: Array<BulkOrderItem & { product: ProductInfo }>, errors: Array<{ row: number; message: string; sku: string }> }> {
  // Get all unique SKUs
  const skuSet = new Set(items.map(item => item.sku));
  const skus = Array.from(skuSet);

  // Fetch all products at once using inArray for proper array handling
  const productList = skus.length > 0 ? await db
    .select({
      id: products.id,
      sku: products.sku,
      name: products.name,
      unit: products.unit,
      currentStock: products.currentStock,
    })
    .from(products)
    .where(inArray(products.sku, skus)) : [];

  const productMap = new Map<string, ProductInfo>();
  for (const p of productList) {
    productMap.set(p.sku, p);
  }

  const validItems: Array<BulkOrderItem & { product: ProductInfo }> = [];
  const errors: Array<{ row: number; message: string; sku: string }> = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const product = productMap.get(item.sku);

    if (!product) {
      errors.push({
        row: i + 1,
        message: `SKU "${item.sku}" không tồn tại trong hệ thống`,
        sku: item.sku,
      });
      continue;
    }

    // Check stock availability
    if (product.currentStock < item.quantity) {
      errors.push({
        row: i + 1,
        message: `SKU "${item.sku}" không đủ tồn kho (Có: ${product.currentStock}, Cần: ${item.quantity})`,
        sku: item.sku,
      });
      continue;
    }

    validItems.push({ ...item, product });
  }

  return { validItems, errors };
}

/**
 * Tạo bulk orders từ dữ liệu đã validate
 */
export async function createBulkOrders(
  groupedItems: Map<string, BulkOrderItem[]>,
  productInfoMap: Map<string, ProductInfo>,
  userId: string | undefined,
  userName: string | undefined
): Promise<BulkOrderResult> {
  const importedOrders: Array<{ orderId: string; externalOrderId: string | undefined; itemCount: number; total: number }> = [];
  const errors: Array<{ row: number; message: string; sku: string }> = [];

  let importedCount = 0;
  let failedCount = 0;

  // Process each group (each group = 1 order)
  const entries = Array.from(groupedItems.entries());
  for (const [externalOrderId, items] of entries) {
    try {
      // Validate all items in this order
      const { validItems, errors: itemErrors } = await validateAndGetProducts(items);

      if (itemErrors.length > 0) {
        // If any item fails validation, skip this entire order
        errors.push(...itemErrors);
        failedCount += items.length;
        continue;
      }

      if (validItems.length === 0) {
        failedCount += items.length;
        continue;
      }

      // Get and increment order counter
      const existingCounter = await db.select().from(orderCounter).where(eq(orderCounter.id, 1)).limit(1);
      if (existingCounter.length === 0) {
        await db.insert(orderCounter).values({ id: 1, counter: 0 });
      }

      const updatedCounter = await db
        .update(orderCounter)
        .set({ counter: sql`${orderCounter.counter} + 1` })
        .where(eq(orderCounter.id, 1))
        .returning();

      const orderNumber = updatedCounter[0].counter;
      const orderId = `Pospip${orderNumber}`;

      // Calculate totals
      let subtotal = 0;
      for (const item of validItems) {
        subtotal += item.price * item.quantity;
      }
      const tax = 0;
      const total = subtotal;

      // Get customer info from first item (all items in same order should have same customer info)
      const firstItem = items[0];
      const customerName = firstItem.customerName || "Khách lẻ";
      const paymentMethod = firstItem.paymentMethod || "cash";
      const notes = firstItem.notes || "";
      
      // Get order date from first item (parse different date formats)
      let orderDate: Date | null = null;
      if (firstItem.orderDate) {
        const dateStr = String(firstItem.orderDate).trim();
        // Try different date formats
        if (dateStr.includes('/')) {
          // dd/mm/yyyy format - Create UTC date at midnight to preserve the exact date
          const parts = dateStr.split('/');
          if (parts.length === 3) {
            // Use UTC date to avoid timezone conversion
            orderDate = new Date(Date.UTC(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]), 0, 0, 0));
          }
        } else if (dateStr.includes('-')) {
          // yyyy-mm-dd format - assume UTC
          orderDate = new Date(dateStr + 'T00:00:00.000Z');
        } else if (/^\d{8}$/.test(dateStr)) {
          // DDMMYYYY format (8 digits, no separators) - e.g., 23012026 for 23/01/2026
          const day = parseInt(dateStr.substring(0, 2));
          const month = parseInt(dateStr.substring(2, 4));
          const year = parseInt(dateStr.substring(4, 8));
          orderDate = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
        } else {
          // Try parsing as is
          orderDate = new Date(dateStr);
        }
        // Validate date
        if (orderDate && isNaN(orderDate.getTime())) {
          orderDate = null;
        }
      }
      
      // Get source from first item (default to Other for bulk imports)
      const source = firstItem.source || "Other";
      
      // Get paidAmount from first item (for debt orders)
      const paidAmount = firstItem.paidAmount !== undefined ? firstItem.paidAmount : total;

      // Use transaction to create order
      await sqlClient.begin(async (tx) => {
        // Insert order with proper date and source
        // Convert orderDate to ISO string for SQL or use NOW()
        const createdAtValue = orderDate ? orderDate.toISOString() : new Date().toISOString();
        
        await tx`
          INSERT INTO orders (id, customer_name, payment_method, subtotal, tax, discount, total, paid_amount, status, source, created_by_id, created_by_name, created_at)
          VALUES (
            ${orderId},
            ${customerName},
            ${paymentMethod},
            ${subtotal},
            ${tax},
            0,
            ${total},
            ${paidAmount},
            'completed',
            ${source},
            ${userId || null},
            ${userName || null},
            ${createdAtValue}
          )
        `;

        // Insert order items and create inventory movements
        for (const item of validItems) {
          const itemSubtotal = item.price * item.quantity;
          const itemUuid = randomUUID();

          await tx`
            INSERT INTO order_items (id, order_id, product_id, product_name, quantity, price, subtotal, unit, product_sku)
            VALUES (
              ${itemUuid},
              ${orderId},
              ${item.product.id},
              ${item.product.name},
              ${item.quantity},
              ${item.price},
              ${itemSubtotal},
              ${item.product.unit},
              ${item.product.sku}
            )
          `;

          // Create inventory movement (OUT)
          await tx`
            INSERT INTO inventory_movements (id, product_id, type, quantity, notes, timestamp)
            VALUES (
              ${randomUUID()},
              ${item.product.id},
              'OUT',
              ${-item.quantity},
              ${'Bán hàng loạt - Đơn ' + orderId + (externalOrderId && !externalOrderId.startsWith('__auto_') ? ' (Mã đơn: ' + externalOrderId + ')' : '')},
              NOW()
            )
          `;

          // Update product current_stock
          await tx`
            UPDATE products
            SET current_stock = COALESCE(
              (SELECT SUM(quantity) FROM inventory_movements WHERE product_id::text = ${item.product.id}::text),
              0
            )
            WHERE id::text = ${item.product.id}::text
          `;
        }
      });

      importedOrders.push({
        orderId,
        externalOrderId: externalOrderId.startsWith('__auto_') ? undefined : externalOrderId,
        itemCount: validItems.length,
        total,
      });

      importedCount += items.length;

      console.log(`[Bulk Orders] Created order ${orderId} with ${validItems.length} items`);
    } catch (error: any) {
      console.error(`[Bulk Orders] Error creating order for group ${externalOrderId}:`, error);
      errors.push({
        row: 0,
        message: `Lỗi khi tạo đơn ${externalOrderId}: ${error.message}`,
        sku: "",
      });
      failedCount += items.length;
    }
  }

  return {
    success: failedCount === 0,
    importedCount,
    failedCount,
    errors,
    importedOrders,
  };
}

/**
 * Main handler for bulk order import
 */
export async function handleBulkOrderImport(
  items: BulkOrderItem[],
  req: Request
): Promise<BulkOrderResult> {
  // Group items by orderId
  const groupedItems = groupItemsByOrderId(items);

  console.log(`[Bulk Orders] Processing ${items.length} items grouped into ${groupedItems.size} orders`);

  // Get user info from session
  const userId = (req.session as any)?.user?.id;
  const userName = (req.session as any)?.user?.name || (req.session as any)?.user?.username;

  // Create orders
  const result = await createBulkOrders(groupedItems, new Map(), userId, userName);

  console.log(`[Bulk Orders] Import completed: ${result.importedCount} items imported, ${result.failedCount} failed`);

  return result;
}
