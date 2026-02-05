import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "./db/db";
import { products, inventoryMovements, stockCheckItems, orderItems } from "./db/schema";

interface ProductRow {
  sku: string;
  name: string;
  category: string;
  unit: string;
  costPrice: string | number;
  sellPrice: string | number;
  stockWarning?: string | number;
  currentStock?: string | number;
  status?: string;
  expiryDate?: string | Date | null;
  expiryWarning?: string | number | null;
  supplier?: string | null;
  lotNumber?: string | null;
  imageUrl?: string | null;  // URL hình ảnh sản phẩm
}

export interface BulkImportResult {
  total: number; // Total number of rows processed
  successful: number;
  failed: number;
  errors: Array<{ row: number; message: string }>;
  skippedDuplicates: number; // Renamed purpose: now tracks overwritten (updated) products
  updatedDuplicates?: number; // New field for clarity - number of products that were overwritten
}

// Normalize column names from Excel to standard format
function normalizeColumnName(name: string): string {
  if (!name) return '';
  
  const normalized = name.trim().toLowerCase()
    .replace(/\s+/g, ' ')  // normalize whitespace
    .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a')
    .replace(/[èéẹẻẽêềếệểễ]/g, 'e')
    .replace(/[ìíịỉĩ]/g, 'i')
    .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o')
    .replace(/[ùúụủũưừứựửữ]/g, 'u')
    .replace(/[ỳýỵỷỹ]/g, 'y')
    .replace(/đ/g, 'd');
  
  // SKU mapping - check anywhere in string
  if (normalized.includes('sku') || normalized.includes('ma s') || normalized.includes('ma') && normalized.includes('sp')) {
    return 'sku';
  }
  
  // Name mapping
  if (normalized.includes('name') || normalized.includes('ten s') || normalized.includes('ten')) {
    return 'name';
  }
  
  // Category mapping - includes "Nhãn hiệu" (brand) which is used as category
  if (normalized.includes('category') || normalized.includes('danh muc') || normalized.includes('loai') || normalized.includes('nhom') || normalized.includes('nhan hieu') || normalized.includes('brand')) {
    return 'category';
  }
  
  // Unit mapping
  if (normalized.includes('unit') || normalized.includes('don vi') || normalized.includes('dvt')) {
    return 'unit';
  }
  
  // Cost Price mapping
  if (normalized.includes('cost') || normalized.includes('von') || normalized.includes('nhap')) {
    return 'costPrice';
  }
  
  // Sell Price mapping
  if (normalized.includes('sell') || normalized.includes('ban') || (normalized.includes('gia') && !normalized.includes('von') && !normalized.includes('nhap'))) {
    return 'sellPrice';
  }
  
  // Expiry Warning mapping - cảnh báo hạn (check BEFORE stockWarning to avoid conflict)
  if (normalized.includes('expirywarning') || (normalized.includes('warning') && normalized.includes('expiry')) || normalized.includes('canh bao han')) {
    return 'expiryWarning';
  }

  // Stock Warning mapping
  if ((normalized.includes('warning') && !normalized.includes('expiry')) || normalized.includes('canh bao')) {
    return 'stockWarning';
  }

  // Current Stock mapping - match various forms
  if (normalized === 'currentstock' || 
      normalized === 'current stock' ||
      normalized.includes('currentstock') || 
      normalized.includes('current stock') ||
      normalized.includes('ton kho thuc') ||
      normalized.includes('so luong') || 
      normalized.includes('ton thuc') ||
      normalized.includes('ton kho') ||
      normalized.includes('kho hien') || 
      (normalized.includes('kho') && !normalized.includes('warning'))) {
    return 'currentStock';
  }

  // Status mapping
  if (normalized.includes('status') || normalized.includes('trang thai')) {
    return 'status';
  }

  // Expiry Date mapping - hạn sử dụng
  if (normalized.includes('expiry') || normalized.includes('han su dung') || normalized.includes('han dung') || normalized.includes('hết hạn')) {
    return 'expiryDate';
  }

  // Supplier mapping - nhà cung cấp
  if (normalized.includes('supplier') || normalized.includes('nha cung cap') || normalized.includes('ncc') || (normalized.includes('nha') && normalized.includes('cap'))) {
    return 'supplier';
  }

  // Lot Number mapping - lô hàng
  if (normalized.includes('lot') || normalized.includes('lo hang') || normalized.includes('lo') && normalized.includes('hang')) {
    return 'lotNumber';
  }

  // Image URL mapping - hình ảnh
  if (normalized.includes('image') || normalized.includes('hinh') || normalized.includes('anh') || normalized.includes('url') && (normalized.includes('anh') || normalized.includes('hinh'))) {
    return 'imageUrl';
  }

  return normalized;
}

function normalizeRow(rawRow: any): ProductRow {
  const normalized: any = {};
  
  // Log original keys for debugging
  console.log('[NORMALIZE] Original keys:', Object.keys(rawRow));
  
  // Convert all keys to normalized format
  for (const [key, value] of Object.entries(rawRow)) {
    const normalizedKey = normalizeColumnName(key);
    console.log(`[NORMALIZE] "${key}" -> "${normalizedKey}"`);
    normalized[normalizedKey] = value;
  }
  
  console.log('[NORMALIZE] Result:', normalized);
  
  return normalized as ProductRow;
}

// Validate that the CSV has the required columns for the new template
function validateTemplate(columns: string[]): { valid: boolean; missingColumns: string[] } {
  const normalizedColumns = columns.map(c => normalizeColumnName(c));

  const requiredColumns = ['sku', 'name', 'category', 'unit', 'costPrice', 'sellPrice', 'currentStock', 'stockWarning', 'status', 'expiryDate', 'expiryWarning', 'supplier', 'lotNumber'];

  const missingColumns: string[] = [];
  for (const required of requiredColumns) {
    if (!normalizedColumns.includes(required)) {
      missingColumns.push(required);
    }
  }

  return {
    valid: missingColumns.length === 0,
    missingColumns
  };
}

export async function importProductsFromCSV(csvData: any[]): Promise<BulkImportResult> {
  const result: BulkImportResult = {
    total: csvData.length,
    successful: 0,
    failed: 0,
    errors: [],
    skippedDuplicates: 0,
    updatedDuplicates: 0,
  };

  console.log("[IMPORT] Starting import for", csvData.length, "products");

  // Validate template on first row
  if (csvData.length > 0) {
    const columns = Object.keys(csvData[0]);
    const validation = validateTemplate(columns);

    if (!validation.valid) {
      console.error("[IMPORT] Invalid template. Missing columns:", validation.missingColumns);
      result.failed = csvData.length;
      result.errors.push({
        row: 1,
        message: `File không đúng template mới. Thiếu các cột bắt buộc: ${validation.missingColumns.join(', ')}. Vui lòng download template mới nhất.`
      });
      return result;
    }
    console.log("[IMPORT] Template validation passed");
  }

  // Get existing SKUs to check for duplicates
  const existingSKUs = new Set<string>();
  try {
    const existingProducts = await db.select({ sku: products.sku }).from(products);
    existingProducts.forEach(p => existingSKUs.add(p.sku));
    console.log("[IMPORT] Found", existingSKUs.size, "existing SKUs");
  } catch (error) {
    console.error("[IMPORT] Error fetching existing SKUs:", error);
  }

  // Process each row
  for (let i = 0; i < csvData.length; i++) {
    const rawRow = csvData[i];
    const rowNumber = i + 2; // +1 for header, +1 for 1-indexed

    // Log all raw column names on first row
    if (i === 0) {
      console.log("[IMPORT] ===== RAW COLUMN NAMES FROM EXCEL =====");
      console.log("[IMPORT] Keys:", Object.keys(rawRow));
      console.log("[IMPORT] Full raw row:", JSON.stringify(rawRow, null, 2));
      console.log("[IMPORT] =========================================");
    }

    try {
      // Normalize column names
      const row = normalizeRow(rawRow);
      
      console.log(`[IMPORT] Row ${rowNumber} normalized:`, row);

      // Validate required fields (unit is now optional with default)
      if (!row.sku || !row.name || !row.category) {
        result.errors.push({
          row: rowNumber,
          message: `Missing required fields (SKU: ${!!row.sku}, Name: ${!!row.name}, Category: ${!!row.category})`,
        });
        result.failed++;
        continue;
      }

      // Default unit if missing
      if (!row.unit || row.unit.toString().trim() === '') {
        row.unit = 'chiếc';
        console.log(`[IMPORT] Row ${rowNumber}: Unit missing, using default 'chiếc'`);
      }

      // Check for duplicates - UPDATE existing product instead of DELETE to preserve order history
      let isUpdate = false;
      let existingProductId: string | null = null;
      
      if (existingSKUs.has(row.sku)) {
        console.log(`[IMPORT] Duplicate SKU ${row.sku} found - will UPDATE existing product`);
        const oldProduct = await db.select({ id: products.id }).from(products).where(eq(products.sku, row.sku)).limit(1);
        if (oldProduct.length > 0) {
          existingProductId = oldProduct[0].id;
          isUpdate = true;
        }
      }

      // Parse numeric fields
      const costPrice = parseInt(String(row.costPrice || 0), 10);
      const sellPrice = parseInt(String(row.sellPrice || 0), 10);

      console.log(`[IMPORT] Row ${rowNumber} prices: costPrice=${row.costPrice} (parsed: ${costPrice}), sellPrice=${row.sellPrice} (parsed: ${sellPrice})`);

      if (isNaN(costPrice) || isNaN(sellPrice) || costPrice < 0 || sellPrice <= 0) {
        result.errors.push({
          row: rowNumber,
          message: `Cost Price (${row.costPrice}) phải >= 0 và Sell Price (${row.sellPrice}) phải > 0`,
        });
        result.failed++;
        continue;
      }

      // Parse optional fields
      const stockWarning = row.stockWarning ? parseInt(String(row.stockWarning), 10) : 10;

      // Debug: Log raw currentStock value
      console.log(`[IMPORT] Row ${rowNumber} - raw currentStock value:`, row.currentStock, `type: ${typeof row.currentStock}`);

      const currentStock = row.currentStock ? parseInt(String(row.currentStock), 10) : 0;
      console.log(`[IMPORT] Row ${rowNumber} - parsed currentStock:`, currentStock);

      // Normalize and validate status - handle various formats and snake_case column names
      let status: "active" | "inactive" = "active"; // default
      if (row.status) {
        const statusStr = String(row.status).trim().toLowerCase();
        if (statusStr === "active" || statusStr === "inactive") {
          status = statusStr;
        } else {
          console.warn(`[IMPORT] Row ${rowNumber}: Invalid status value "${row.status}", using default "active"`);
        }
      }
      console.log(`[IMPORT] Row ${rowNumber} - status: "${row.status}" -> normalized: "${status}"`);

      // Parse expiry date (if provided)
      let expiryDate: Date | null = null;
      if (row.expiryDate && row.expiryDate.toString().trim()) {
        const expiryStr = row.expiryDate.toString().trim();
        try {
          // Try parsing as date (handles ISO strings, Excel serial dates)
          if (!isNaN(Number(expiryStr))) {
            // Excel serial date - convert
            const excelDate = new Date(Math.round((Number(expiryStr) - 25569) * 86400 * 1000));
            expiryDate = excelDate;
          } else {
            expiryDate = new Date(expiryStr);
          }
          if (isNaN(expiryDate.getTime())) {
            expiryDate = null;
          }
        } catch {
          expiryDate = null;
        }
      }

      // Parse expiry warning (days before expiry to alert)
      const expiryWarning = row.expiryWarning ? parseInt(String(row.expiryWarning), 10) : null;

      // Parse supplier
      const supplier = row.supplier ? String(row.supplier).trim() : null;

      // Parse lot number
      const lotNumber = row.lotNumber ? String(row.lotNumber).trim() : null;

      // Parse image URL
      const imageUrl = row.imageUrl ? String(row.imageUrl).trim() : null;

      // Debug log these new fields
      console.log(`[IMPORT] Row ${rowNumber} - expiryDate:`, expiryDate, 'expiryWarning:', expiryWarning, 'supplier:', supplier, 'lotNumber:', lotNumber, 'imageUrl:', imageUrl);

      if (isUpdate && existingProductId) {
        // UPDATE existing product - preserves order history
        await db.update(products)
          .set({
            name: row.name,
            category: row.category,
            unit: row.unit,
            costPrice,
            sellPrice,
            stockWarning: stockWarning || 10,
            currentStock: currentStock,
            status,
            expiryDate,
            expiryWarning,
            supplier,
            lotNumber,
            imageUrl,
          })
          .where(eq(products.id, existingProductId));
        
        result.skippedDuplicates++; // Keep for backward compatibility
        if (result.updatedDuplicates !== undefined) result.updatedDuplicates++;
        console.log(`[IMPORT] Updated product: ${row.sku} - ${row.name}`);
      } else {
        // Generate unique ID for new product
        const productId = `PROD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        // Insert new product
        await db.insert(products).values({
          id: productId,
          sku: row.sku,
          name: row.name,
          category: row.category,
          unit: row.unit,
          costPrice,
          sellPrice,
          stockWarning: stockWarning || 10,
          currentStock: currentStock,
          status,
          expiryDate,
          expiryWarning,
          supplier,
          lotNumber,
          imageUrl,
        });

        // Create inventory movement for initial stock - wrap in try-catch to not fail the entire row
        if (currentStock > 0) {
          try {
            await db.insert(inventoryMovements).values({
              id: randomUUID(),
              productId,
              type: "IN",
              quantity: currentStock,
              notes: "Tồn kho ban đầu (import)",
            });
          } catch (invError: any) {
            // Log warning but don't fail the row - product is already imported
            console.warn(`[IMPORT] Warning: Inventory movement not created for ${row.sku}:`, invError.message);
          }
        }

        console.log(`[IMPORT] Inserted product: ${row.sku} - ${row.name}`);
      }

      result.successful++;
      existingSKUs.add(row.sku);
    } catch (error: any) {
      // Check if it's a unique constraint violation (duplicate SKU)
      if (error.message?.includes("unique constraint") || error.code === "23505") {
        result.skippedDuplicates++;
      } else {
        result.errors.push({
          row: rowNumber,
          message: error.message || "Unknown error",
        });
        result.failed++;
      }
    }
  }

  return result;
}
