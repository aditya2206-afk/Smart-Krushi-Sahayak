import cron from "node-cron";
import { importMandiSource } from "./mandiService.js";

let scheduled = false;

export function startMandiScheduler(): void {
  if (scheduled) return;
  if (process.env.MANDI_SCHEDULER_DISABLED === "true") return;
  if (!process.env.DATA_GOV_IN_API_KEY?.trim()) {
    console.error("DATA_GOV_IN_API_KEY is not configured. Daily mandi imports were not scheduled.");
    return;
  }
  const schedule = process.env.MANDI_CRON_SCHEDULE ?? "0 19 * * *";
  if (!cron.validate(schedule)) {
    console.error("Invalid MANDI_CRON_SCHEDULE. Daily Mandi import was not scheduled.");
    return;
  }
  cron.schedule(
    schedule,
    () => {
      void importMandiSource().catch((error) => {
        console.error("Scheduled mandi import failed:", error instanceof Error ? error.message : error);
      });
    },
    { timezone: process.env.MANDI_TIMEZONE ?? "Asia/Kolkata" },
  );
  scheduled = true;
  console.log(`Mandi daily import scheduled at ${schedule} (${process.env.MANDI_TIMEZONE ?? "Asia/Kolkata"})`);
}
