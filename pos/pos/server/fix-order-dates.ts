import { sqlClient } from "./db/db";

async function fixOrderDates() {
  try {
    console.log("=== Fix Order Dates (Timezone Correction) ===");
    console.log("Adding 7 hours to non-POS orders (Shopee, Website, Other)...\n");

    // Get all non-POS orders
    const orders = await sqlClient`
      SELECT id, created_at, source
      FROM orders
      WHERE source IN ('Shopee', 'Website', 'Other')
      ORDER BY created_at DESC
    `;

    console.log("Found", orders.length, "non-POS orders\n");

    let fixedCount = 0;
    let skippedCount = 0;

    for (const order of orders) {
      const originalDate = new Date(order.created_at);
      // Add 7 hours (GMT+7 offset) to fix the timezone issue
      const fixedDate = new Date(originalDate.getTime() + 7 * 60 * 60 * 1000);

      const originalDateStr = originalDate.toISOString();
      const fixedDateStr = fixedDate.toISOString();

      // Only update if the date actually changed (different day)
      if (originalDate.getDate() !== fixedDate.getDate() ||
          originalDate.getMonth() !== fixedDate.getMonth() ||
          originalDate.getFullYear() !== fixedDate.getFullYear()) {

        await sqlClient`
          UPDATE orders
          SET created_at = ${fixedDateStr}
          WHERE id = ${order.id}
        `;

        console.log(`Fixed: ${order.id}`);
        console.log(`  ${originalDateStr.split('T')[0]} -> ${fixedDateStr.split('T')[0]}`);
        fixedCount++;
      } else {
        skippedCount++;
      }
    }

    console.log(`\n=== Done! ===`);
    console.log(`Fixed: ${fixedCount} orders`);
    console.log(`Skipped: ${skippedCount} orders (already correct)`);
    process.exit(0);
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  }
}

fixOrderDates();
