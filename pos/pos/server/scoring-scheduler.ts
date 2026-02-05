import { runScoringJob } from "./score-storage";

/**
 * Product Scoring Scheduler
 * Handles automated scheduling of scoring jobs
 */

let schedulerTimeout: NodeJS.Timeout | null = null;

/**
 * Start the daily scoring job at a specific time
 * Default: runs at 2:00 AM every day
 */
export function startScoringScheduler(hour: number = 2, minute: number = 0): void {
  if (schedulerTimeout) {
    console.log("[SCHEDULER] Scoring scheduler already running");
    return;
  }

  const scheduleNextRun = () => {
    const now = new Date();
    const next = new Date();

    // Set next run time
    next.setHours(hour, minute, 0, 0);

    // If next run time is in the past, schedule for tomorrow
    if (next <= now) {
      next.setDate(next.getDate() + 1);
    }

    const delay = next.getTime() - now.getTime();
    console.log(`[SCHEDULER] Next scoring job scheduled for ${next.toISOString()} (${delay}ms from now)`);

    schedulerTimeout = setTimeout(async () => {
      console.log("[SCHEDULER] Running daily scoring job...");
      try {
        await runScoringJob();
      } catch (error) {
        console.error("[SCHEDULER] Error running scoring job:", error);
      }
      // Schedule next run after completion
      scheduleNextRun();
    }, delay);
  };

  scheduleNextRun();
}

/**
 * Start interval-based scheduler
 * Useful for development: runs every N minutes
 * @param minutes - Interval in minutes
 */
export function startIntervalScheduler(minutes: number = 60): void {
  if (schedulerTimeout) {
    console.log("[SCHEDULER] Interval scheduler already running");
    return;
  }

  const ms = minutes * 60 * 1000;
  console.log(`[SCHEDULER] Starting interval scheduler: every ${minutes} minutes`);

  // Run immediately on start
  runScoringJob().catch(console.error);

  schedulerTimeout = setInterval(() => {
    console.log("[SCHEDULER] Running scheduled scoring job...");
    runScoringJob().catch(console.error);
  }, ms);
}

/**
 * Stop the scheduler
 */
export function stopScoringScheduler(): void {
  if (schedulerTimeout) {
    clearTimeout(schedulerTimeout);
    schedulerTimeout = null;
    console.log("[SCHEDULER] Scheduler stopped");
  }
}

/**
 * Check if scheduler is running
 */
export function isSchedulerRunning(): boolean {
  return schedulerTimeout !== null;
}
