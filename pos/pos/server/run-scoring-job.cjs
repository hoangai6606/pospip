const { runScoringJob } = require("./dist/score-storage");
require("dotenv").config();

async function main() {
  console.log("Starting product scoring job...");
  try {
    const result = await runScoringJob();
    console.log("Scoring completed:", result);
    process.exit(0);
  } catch (error) {
    console.error("Error running scoring job:", error);
    process.exit(1);
  }
}

main();
