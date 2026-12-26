import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import {
  getMandiFilters,
  importMandiSource,
  MandiSource,
  safeMandiErrorMessage,
} from "../services/mandiService.js";

function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ success: false, message });
}

const pricesSchema = z.object({
  state: z.string().trim().max(80).optional().default("Maharashtra"),
  district: z.string().trim().max(120).optional(),
  market: z.string().trim().max(120).optional(),
  commodity: z.string().trim().max(120).optional(),
  variety: z.string().trim().max(120).optional(),
  fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(25),
  sortBy: z.enum(["arrivalDate", "modalPrice", "minPrice", "maxPrice", "commodity"]).optional().default("arrivalDate"),
});

export async function getMandiPrices(req: Request, res: Response): Promise<void> {
  const parsed = pricesSchema.safeParse(req.query);
  if (!parsed.success) {
    sendError(res, 400, parsed.error.issues[0]?.message ?? "Invalid mandi price filters.");
    return;
  }
  const { state, district, market, commodity, variety, fromDate, toDate, page, limit, sortBy } = parsed.data;
  const from = fromDate ? new Date(`${fromDate}T00:00:00.000Z`) : undefined;
  const to = toDate ? new Date(`${toDate}T00:00:00.000Z`) : undefined;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
    sendError(res, 400, "Invalid date filter.");
    return;
  }
  const where = {
    state,
    ...(district ? { district } : {}),
    ...(market ? { market } : {}),
    ...(commodity ? { commodity: { contains: commodity, mode: "insensitive" as const } } : {}),
    ...(variety ? { variety } : {}),
    ...(from || to
      ? { arrivalDate: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };
  const [items, total] = await Promise.all([
    prisma.mandiPriceRecord.findMany({
      where,
      orderBy: sortBy === "commodity"
        ? [{ commodity: "asc" as const }, { arrivalDate: "desc" as const }]
        : [{ [sortBy]: "desc" as const }, { arrivalDate: "desc" as const }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.mandiPriceRecord.count({ where }),
  ]);
  res.json({
    success: true,
    data: items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
}

export async function getMandiFiltersEndpoint(_req: Request, res: Response): Promise<void> {
  res.json({ success: true, data: await getMandiFilters() });
}

export async function getMandiLatestUpdate(_req: Request, res: Response): Promise<void> {
  const [latestSuccessful, latestRun, latestSourceRun, latestPrice] = await Promise.all([
    prisma.mandiImportRun.findFirst({
      where: { source: MandiSource.name, status: "SUCCESS" },
      orderBy: { completedAt: "desc" },
    }),
    prisma.mandiImportRun.findFirst({
      where: { source: MandiSource.name },
      orderBy: { startedAt: "desc" },
    }),
    prisma.mandiImportRun.findFirst({
      where: { source: MandiSource.name, sourceReportingDate: { not: null } },
      orderBy: { startedAt: "desc" },
    }),
    prisma.mandiPriceRecord.findFirst({
      where: { state: "Maharashtra", source: MandiSource.name },
      orderBy: { arrivalDate: "desc" },
      select: { arrivalDate: true },
    }),
  ]);
  res.json({
    success: true,
    data: {
      latestSuccessfulImportAt: latestSuccessful?.completedAt ?? null,
      latestAttemptAt: latestRun?.startedAt ?? null,
      latestSourceReportingDate:
        latestSourceRun?.sourceReportingDate ?? latestSourceRun?.latestReportingDate ?? null,
      latestMaharashtraReportingDate:
        latestPrice?.arrivalDate ?? latestRun?.maharashtraReportingDate ?? null,
      sourceName: MandiSource.name,
      sourceUrl: MandiSource.resourceUrl,
      importStatus: latestRun?.status ?? "NOT_IMPORTED",
      recordsRead: latestRun?.recordsRead ?? 0,
      recordsImported: latestRun?.recordsImported ?? 0,
      recordsUpdated: latestRun?.recordsUpdated ?? 0,
      recordsRejected: latestRun?.recordsRejected ?? 0,
      recordsMatched: latestRun?.recordsMatched ?? 0,
      recordsSkipped: latestRun?.recordsSkipped ?? 0,
      fallbackUsed: latestRun?.fallbackUsed ?? false,
      dataSource: latestRun?.dataSource ?? "No synchronization source recorded",
      officialLiveVerifiedCount: latestRun?.officialLiveVerifiedCount ?? 0,
      officialLiveVerifiedAt: latestRun?.officialLiveVerifiedAt ?? null,
      failureReason: latestRun?.status === "FAILED" ? latestRun.errorMessage : null,
      freshness: latestPrice?.arrivalDate
        ? "Daily reported market observations"
        : "No verified mandi records imported",
    },
  });
}

export async function getMandiPriceHistory(req: Request, res: Response): Promise<void> {
  const schema = z.object({
    commodity: z.string().trim().min(1).max(120),
    market: z.string().trim().min(1).max(120),
    district: z.string().trim().max(120).optional(),
  });
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    sendError(res, 400, parsed.error.issues[0]?.message ?? "Commodity and market are required.");
    return;
  }
  const items = await prisma.mandiPriceRecord.findMany({
    where: {
      state: "Maharashtra",
      commodity: parsed.data.commodity,
      market: parsed.data.market,
      ...(parsed.data.district ? { district: parsed.data.district } : {}),
    },
    orderBy: { arrivalDate: "asc" },
  });
  res.json({ success: true, data: items });
}

export async function getMandiImportRuns(_req: Request, res: Response): Promise<void> {
  const runs = await prisma.mandiImportRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 50,
  });
  res.json({ success: true, data: runs });
}

export async function triggerMandiImport(req: Request, res: Response): Promise<void> {
  const file = (req as Request & { file?: Express.Multer.File }).file;
  try {
    const result = await importMandiSource(
      file
        ? { buffer: file.buffer, fileName: file.originalname }
        : undefined,
    );
    res.status(202).json({ success: true, data: result });
  } catch (error) {
    const message = safeMandiErrorMessage(error);
    console.error("[Mandi] Admin-triggered sync request failed", { reason: message });
    sendError(
      res,
      503,
      message,
    );
  }
}
