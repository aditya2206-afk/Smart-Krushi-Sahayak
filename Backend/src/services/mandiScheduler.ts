import cron from "node-cron";
import { importMandiSource, safeMandiErrorMessage } from "./mandiService.js";

let scheduledTask: ReturnType<typeof cron.schedule> | null = null;

function logNextExecution(
  task: ReturnType<typeof cron.schedule>,
  schedule: string,
  timezone: string,
): void {
  const nextRun = task.getNextRun();
  console.info("[Mandi] Next scheduled execution", {
    schedule,
    timezone,
    nextRunUtc: nextRun?.toISOString() ?? null,
    nextRunLocal: nextRun?.toLocaleString("en-IN", { timeZone: timezone }) ?? null,
  });
}

export function startMandiScheduler(): void {
  if (scheduledTask) return;
  if (process.env.MANDI_SCHEDULER_DISABLED === "true") {
    console.info("[Mandi] Daily scheduler disabled by configuration.");
    return;
  }
  if (!process.env.DATA_GOV_IN_API_KEY?.trim()) {
    console.error("[Mandi] DATA_GOV_IN_API_KEY is not configured; daily imports were not scheduled.");
    return;
  }
  const schedule = process.env.MANDI_CRON_SCHEDULE ?? "0 19 * * *";
  if (!cron.validate(schedule)) {
    console.error("[Mandi] Invalid MANDI_CRON_SCHEDULE; daily imports were not scheduled.", { schedule });
    return;
  }

  const timezone = process.env.MANDI_TIMEZONE ?? "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-IN", { timeZone: timezone });
  } catch {
    console.error("[Mandi] Invalid MANDI_TIMEZONE; daily imports were not scheduled.", { timezone });
    return;
  }

  let task: ReturnType<typeof cron.schedule>;
  try {
    task = cron.schedule(
      schedule,
      async (context) => {
        console.info("[Mandi] Scheduled sync triggered", {
          scheduledAt: context.date.toISOString(),
          triggeredAt: context.triggeredAt.toISOString(),
          timezone,
        });
        try {
          await importMandiSource();
        } catch (error) {
          console.error("[Mandi] Scheduled sync failed", {
            reason: safeMandiErrorMessage(error),
          });
        }
        logNextExecution(task, schedule, timezone);
      },
      { timezone, noOverlap: true },
    );
  } catch (error) {
    console.error("[Mandi] Failed to start daily scheduler.", {
      reason: safeMandiErrorMessage(error),
    });
    return;
  }

  scheduledTask = task;
  console.info("[Mandi] Daily scheduler started", { schedule, timezone });
  logNextExecution(task, schedule, timezone);
}
