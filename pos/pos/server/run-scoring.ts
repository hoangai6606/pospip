import { runScoringJob } from "./score-storage";
import "dotenv/config";

async function main() {
  console.log("Starting product scoring job...");
  try {
    const result = await runScoringJob();
    console.log("Scoring completed:");
    console.log(`  Success: ${result.success}`);
    console.log(`  Failed: ${result.failed}`);
    console.log(`  Duration: ${result.duration}ms`);
    process.exit(0);
  } catch (error) {
    console.error("Error running scoring job:", error);
    process.exit(1);
  }
}

main();
