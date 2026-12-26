import crypto from "node:crypto";
import { parse } from "csv-parse/sync";
import { XMLParser } from "fast-xml-parser";
import { prisma } from "../lib/prisma.js";

export const MandiSource = {
  name: "AGMARKNET-derived data from data.gov.in",
  resourceUrl:
    "https://data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi",
  apiUrl:
    "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070",
  verifiedXmlUrl:
    "https://www.data.gov.in/files/ogd20/ogdpv2dms/s3fs-public/Date-Wise-Prices-all-Commodity.xml",
};

let importLock = false;

interface RawMandiRow {
  state?: string | null;
  district?: string | null;
  market?: string | null;
  commodity?: string | null;
  variety?: string | null;
  grade?: string | null;
  arrivalDate?: string | null;
  minPrice?: string | number | null;
  maxPrice?: string | number | null;
  modalPrice?: string | number | null;
}

interface DataGovApiResponse {
  total?: unknown;
  updated_date?: unknown;
  records?: unknown;
  status?: unknown;
  message?: unknown;
}

export class MandiNoNewDataError extends Error {
  latestReportingDate: Date | null;
  sourceReportingDate: Date | null;
  recordsRead: number;

  constructor(latestReportingDate: Date | null, sourceReportingDate: Date | null = null, recordsRead = 0) {
    super("The data.gov.in API returned no Maharashtra mandi records.");
    this.name = "MandiNoNewDataError";
    this.latestReportingDate = latestReportingDate;
    this.sourceReportingDate = sourceReportingDate;
    this.recordsRead = recordsRead;
  }
}

interface StagedMandiRecord {
  sourceRecordId: string;
  data: {
    state: string;
    district: string;
    market: string;
    commodity: string;
    variety: string | null;
    grade: string | null;
    arrivalDate: Date;
    minPrice: string | null;
    maxPrice: string | null;
    modalPrice: string | null;
    unit: null;
    source: string;
    sourceRecordId: string;
    importRunId: number;
    officialVerifiedAt: Date | null;
  };
}

export function mandiCanonicalSourceRecordId(fields: {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string | null;
  grade: string | null;
  arrivalDate: Date;
}): string {
  const canonical = JSON.stringify([
    fields.state,
    fields.district,
    fields.market,
    fields.commodity,
    fields.variety,
    fields.grade,
    fields.arrivalDate.toISOString().slice(0, 10),
  ]);
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export function mandiPricesChanged(source: {
  minPrice: string | null;
  maxPrice: string | null;
  modalPrice: string | null;
}, existing: {
  minPrice: unknown;
  maxPrice: unknown;
  modalPrice: unknown;
}): boolean {
  return (source.minPrice ?? null) !== (existing.minPrice?.toString() ?? null) ||
    (source.maxPrice ?? null) !== (existing.maxPrice?.toString() ?? null) ||
    (source.modalPrice ?? null) !== (existing.modalPrice?.toString() ?? null);
}

export function mandiSyncStatus(imported: number, updated: number): "SUCCESS" | "NO_NEW_DATA" {
  return imported > 0 || updated > 0 ? "SUCCESS" : "NO_NEW_DATA";
}

function clean(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function priceValue(value: unknown): string | number | null {
  return typeof value === "string" || typeof value === "number" ? value : null;
}

export function parseArrivalDate(value: unknown): Date | null {
  const text = clean(value);
  if (!text) return null;
  let match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (match) {
    const [, day, month, year] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      !Number.isNaN(date.getTime()) &&
      date.getUTCDate() === Number(day) &&
      date.getUTCMonth() === Number(month) - 1 &&
      date.getUTCFullYear() === Number(year)
    ) return date;
  }
  match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) {
    const [, year, month, day] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    if (
      !Number.isNaN(date.getTime()) &&
      date.getUTCDate() === Number(day) &&
      date.getUTCMonth() === Number(month) - 1 &&
      date.getUTCFullYear() === Number(year)
    ) return date;
  }
  return null;
}

export function parseSourceReportingDate(value: string): Date | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function parsePrice(value: unknown): string | null {
  const text = clean(value);
  if (!text) return null;
  const normalized = text.replace(/,/g, "").trim();
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const number = Number(normalized);
  if (!Number.isFinite(number) || number < 0) return null;
  return normalized;
}

function normalizeXmlTable(table: unknown): RawMandiRow[] {
  if (!table) return [];
  const rows = Array.isArray(table) ? table : [table];
  return rows.map((row) => {
    const record = row as Record<string, unknown>;
    return {
      state: clean(record.State),
      district: clean(record.District),
      market: clean(record.Market),
      commodity: clean(record.Commodity),
      variety: clean(record.Variety),
      grade: clean(record.Grade),
      arrivalDate: clean(record.Arrival_Date),
      minPrice: priceValue(record.Min_x0020_Price),
      maxPrice: priceValue(record.Max_x0020_Price),
      modalPrice: priceValue(record.Modal_x0020_Price),
    };
  });
}

function normalizeApiRecord(record: unknown): RawMandiRow {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("The data.gov.in API returned an invalid mandi record.");
  }
  const fields = record as Record<string, unknown>;
  return {
    state: clean(fields.state ?? fields.State),
    district: clean(fields.district ?? fields.District),
    market: clean(fields.market ?? fields.Market),
    commodity: clean(fields.commodity ?? fields.Commodity),
    variety: clean(fields.variety ?? fields.Variety),
    grade: clean(fields.grade ?? fields.Grade),
    arrivalDate: clean(fields.arrival_date ?? fields.Arrival_Date),
    minPrice: priceValue(fields.min_price ?? fields.Min_Price ?? fields.Min_x0020_Price),
    maxPrice: priceValue(fields.max_price ?? fields.Max_Price ?? fields.Max_x0020_Price),
    modalPrice: priceValue(fields.modal_price ?? fields.Modal_Price ?? fields.Modal_x0020_Price),
  };
}

export function parseMandiFile(buffer: Buffer, fileName: string): RawMandiRow[] {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) {
    const records = parse(buffer.toString("utf8").replace(/^\uFEFF/, ""), {
      columns: true,
      skip_empty_lines: true,
      bom: true,
      relax_column_count: true,
      trim: true,
    }) as Record<string, unknown>[];
    return records.map((record) => ({
      state: clean(record.State ?? record.state),
      district: clean(record.District ?? record.district),
      market: clean(record.Market ?? record.market),
      commodity: clean(record.Commodity ?? record.commodity),
      variety: clean(record.Variety ?? record.variety),
      grade: clean(record.Grade ?? record.grade),
      arrivalDate: clean(record.Arrival_Date ?? record.arrival_date),
      minPrice: priceValue(record.Min_Price ?? record.Min_x0020_Price ?? record.min_price),
      maxPrice: priceValue(record.Max_Price ?? record.Max_x0020_Price ?? record.max_price),
      modalPrice: priceValue(record.Modal_Price ?? record.Modal_x0020_Price ?? record.modal_price),
    }));
  }

  if (!lower.endsWith(".xml")) throw new Error("Unsupported mandi file type. Use XML or CSV.");
  const parser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    trimValues: true,
    parseTagValue: false,
  });
  const parsed = parser.parse(buffer.toString("utf8")) as Record<string, unknown>;
  const envelope = parsed.Envelope as Record<string, unknown> | undefined;
  const body = envelope?.Body as Record<string, unknown> | undefined;
  const showResponse = body?.showResponse as Record<string, unknown> | undefined;
  const showResult = showResponse?.showResult as Record<string, unknown> | undefined;
  const diffgram = showResult?.diffgram as Record<string, unknown> | undefined;
  const newDataSet = diffgram?.NewDataSet as Record<string, unknown> | undefined;
  return normalizeXmlTable(newDataSet?.Table);
}

function sha256(buffer: Buffer): string {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export function safeMandiErrorMessage(error: unknown): string {
  let message = error instanceof Error ? error.message : "Mandi import failed.";
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  if (apiKey) {
    message = message.split(apiKey).join("[redacted]");
    const encodedKey = encodeURIComponent(apiKey);
    if (encodedKey !== apiKey) message = message.split(encodedKey).join("[redacted]");
  }
  return message.replace(/(api-key=)[^&\s"'<>]+/gi, "$1[redacted]");
}

async function withRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let delay = 500;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (
        error instanceof Error &&
        /(API key|rate limit|HTTP 401|HTTP 403|HTTP 429)/i.test(error.message)
      ) {
        throw error;
      }
      if (attempt === attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay *= 2;
    }
  }
  throw new Error("Import retry exhausted");
}

async function requestDataGovPayload(url: URL, apiKey: string): Promise<DataGovApiResponse> {
  return withRetry(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Smart-Krushi-Sahayak/1.0", Accept: "application/json" },
        signal: controller.signal,
      });
      if (response.status === 401 || response.status === 403) {
        throw new Error(`data.gov.in rejected the API key (HTTP ${response.status}).`);
      }
      if (response.status === 429) {
        throw new Error("data.gov.in rate limit exceeded (HTTP 429).");
      }
      if (!response.ok) throw new Error(`data.gov.in API returned HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("json")) {
        throw new Error(`Unexpected data.gov.in API content type: ${contentType}`);
      }
      const payload = await response.json() as DataGovApiResponse;
      if (clean(payload.status) && clean(payload.status)?.toLowerCase() !== "ok") {
        throw new Error(`data.gov.in API error: ${clean(payload.message) ?? "unknown response status"}`);
      }
      return payload;
    } finally {
      clearTimeout(timeout);
    }
  });
}

function indiaDateKey(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function fetchDataGovMandiRows(apiKey: string): Promise<{
  rows: RawMandiRow[];
  reportingDate: Date;
  sourceReportingDate: Date | null;
  availability: "today" | "yesterday" | "historical";
}> {
  const rows: RawMandiRow[] = [];
  const pageSize = 1000;
  let total: number | null = null;
  let updatedDate: string | null = null;
  let offset = 0;

  for (let page = 0; page < 1000; page += 1) {
    const url = new URL(MandiSource.apiUrl);
    url.searchParams.set("api-key", apiKey);
    url.searchParams.set("format", "json");
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("limit", String(pageSize));
    url.searchParams.set("filters[state]", "Maharashtra");

    const payload = await requestDataGovPayload(url, apiKey);

    if (!Array.isArray(payload.records)) {
      throw new Error("The data.gov.in API response did not contain a records array.");
    }
    const pageTotal = Number(payload.total);
    if (!Number.isSafeInteger(pageTotal) || pageTotal < 0) {
      throw new Error("The data.gov.in API returned an invalid total record count.");
    }
    const pageUpdatedDate = clean(payload.updated_date);
    if (total !== null && (total !== pageTotal || updatedDate !== pageUpdatedDate)) {
      throw new Error("The data.gov.in dataset changed during pagination; retry the import.");
    }
    total = pageTotal;
    updatedDate = pageUpdatedDate;

    const pageRows = payload.records.map(normalizeApiRecord);
    if (pageRows.length === 0) {
      if (offset < total) {
        throw new Error("The data.gov.in API returned an incomplete page.");
      }
      break;
    }
    rows.push(...pageRows);
    offset += pageRows.length;
    if (offset >= total) break;
  }

  if (total === null) {
    throw new Error("The data.gov.in API did not return a total record count.");
  }
  if (total === 0 || rows.length === 0) {
    throw new MandiNoNewDataError(null, null, rows.length);
  }
  if (rows.length !== total) throw new Error(`Incomplete data.gov.in response: received ${rows.length} of ${total} records.`);
  const maharashtraRows = rows.filter((row) => /^maharashtra$/i.test(clean(row.state)?.trim() ?? ""));
  const sourceReportingDate = updatedDate ? parseSourceReportingDate(updatedDate) : null;
  if (maharashtraRows.length === 0) {
    throw new MandiNoNewDataError(null, sourceReportingDate, rows.length);
  }

  const nowIndia = new Date();
  const todayKey = indiaDateKey(nowIndia);
  const yesterdayKey = indiaDateKey(new Date(nowIndia.getTime() - 24 * 60 * 60 * 1000));
  const datedRows = maharashtraRows.map((row) => ({
    row,
    date: parseArrivalDate(row.arrivalDate),
  })).filter((item): item is { row: RawMandiRow; date: Date } => item.date !== null);

  const todayRows = datedRows.filter((item) => item.date.toISOString().slice(0, 10) === todayKey);
  if (todayRows.length > 0) {
    return { rows: todayRows.map((item) => item.row), reportingDate: todayRows[0].date, sourceReportingDate, availability: "today" };
  }

  const yesterdayRows = datedRows.filter((item) => item.date.toISOString().slice(0, 10) === yesterdayKey);
  if (yesterdayRows.length > 0) {
    return { rows: yesterdayRows.map((item) => item.row), reportingDate: yesterdayRows[0].date, sourceReportingDate, availability: "yesterday" };
  }

  let latestDate: Date | null = null;
  for (const item of datedRows) {
    if (!latestDate || item.date > latestDate) latestDate = item.date;
  }
  if (!latestDate) throw new MandiNoNewDataError(null, sourceReportingDate, rows.length);
  const latestRows = datedRows
    .filter((item) => item.date.getTime() === latestDate?.getTime())
    .map((item) => item.row);
  return { rows: latestRows, reportingDate: latestDate, sourceReportingDate, availability: "historical" };
}

export async function importMandiSource(options?: {
  buffer?: Buffer;
  fileName?: string;
  sourceUrl?: string;
}): Promise<{
  runId: number;
  recordsRead: number;
  imported: number;
  updated: number;
  rejected: number;
  matched: number;
  skipped: number;
  latestReportingDate: Date | null;
  status: "SUCCESS" | "NO_NEW_DATA";
  message: string;
}> {
  if (importLock) throw new Error("A mandi import is already in progress.");
  importLock = true;

  let runId: number | null = null;
  try {
    const isApiImport = !options?.buffer;
    console.info("[Mandi] Sync started", {
      source: MandiSource.name,
      mode: isApiImport ? "data.gov.in API" : "file upload",
    });
    const sourceUrl = isApiImport
      ? MandiSource.apiUrl
      : options?.sourceUrl ?? MandiSource.resourceUrl;
    const run = await prisma.mandiImportRun.create({
      data: {
        source: MandiSource.name,
        status: "RUNNING",
        sourceUrl,
        fileName: options?.fileName ?? null,
      },
    });
    runId = run.id;

    let rows: RawMandiRow[];
    let checksum: string;
    let availability: "today" | "yesterday" | "historical" | null = null;
    let sourceReportingDate: Date | null = null;
    const fileName = options?.fileName ?? "data.gov.in-current-mandi.json";

    if (options?.buffer) {
      checksum = sha256(options.buffer);
      rows = parseMandiFile(options.buffer, fileName);
    } else {
      const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
      if (!apiKey) {
        throw new Error("DATA_GOV_IN_API_KEY is required for automatic mandi imports.");
      }
      const fetched = await fetchDataGovMandiRows(apiKey);
      rows = fetched.rows;
      availability = fetched.availability;
      sourceReportingDate = fetched.sourceReportingDate;
      checksum = sha256(Buffer.from(JSON.stringify(rows)));
    }

    const priorRun = await prisma.mandiImportRun.findFirst({
      where: { fileChecksum: checksum, status: "SUCCESS" },
    });

    if (priorRun && options?.buffer) {
      await prisma.mandiImportRun.update({
        where: { id: run.id },
        data: {
          status: "SUCCESS",
          completedAt: new Date(),
          fileChecksum: checksum,
          recordsRead: 0,
          recordsImported: 0,
          recordsUpdated: 0,
          recordsRejected: 0,
          recordsMatched: 0,
          recordsSkipped: 0,
          latestReportingDate: priorRun.latestReportingDate,
        },
      });
      console.info("[Mandi] Sync completed", {
        runId: run.id,
        recordsRead: 0,
        added: 0,
        updated: 0,
        rejected: 0,
        latestReportingDate: priorRun.latestReportingDate?.toISOString().slice(0, 10) ?? null,
      });
      return {
        runId: run.id,
        recordsRead: 0,
        imported: 0,
        updated: 0,
        rejected: 0,
        matched: 0,
        skipped: 0,
        latestReportingDate: priorRun.latestReportingDate,
        status: "SUCCESS",
        message: "The file import completed.",
      };
    }

    if (isApiImport && rows.some((row) => clean(row.state)?.toLowerCase() !== "maharashtra")) {
      throw new Error("The data.gov.in API returned records outside Maharashtra.");
    }

    let rejected = 0;
    let duplicateSkipped = 0;
    let latestReportingDate: Date | null = null;
    const stagedRecords = new Map<string, StagedMandiRecord>();

    for (const row of rows) {
      const state = clean(row.state);
      if (!state || !/^maharashtra$/i.test(state.trim())) {
        continue;
      }
      const district = clean(row.district);
      const market = clean(row.market);
      const commodity = clean(row.commodity);
      if (!district || !market || !commodity) {
        rejected += 1;
        continue;
      }
      const arrivalDate = parseArrivalDate(row.arrivalDate);
      if (!arrivalDate) {
        rejected += 1;
        continue;
      }
      const minPrice = parsePrice(row.minPrice);
      const maxPrice = parsePrice(row.maxPrice);
      const modalPrice = parsePrice(row.modalPrice);
      if (
        (clean(row.minPrice) && minPrice === null) ||
        (clean(row.maxPrice) && maxPrice === null) ||
        (clean(row.modalPrice) && modalPrice === null)
      ) {
        rejected += 1;
        continue;
      }

      const canonical = JSON.stringify([
        "Maharashtra",
        district,
        market,
        commodity,
        clean(row.variety),
        clean(row.grade),
        arrivalDate.toISOString().slice(0, 10),
      ]);
      const sourceRecordId = crypto.createHash("sha256").update(canonical).digest("hex");
      if (stagedRecords.has(sourceRecordId)) {
        duplicateSkipped += 1;
        continue;
      }
      stagedRecords.set(sourceRecordId, {
        sourceRecordId,
        data: {
          state: "Maharashtra",
          district,
          market,
          commodity,
          variety: clean(row.variety),
          grade: clean(row.grade),
          arrivalDate,
          minPrice,
          maxPrice,
          modalPrice,
          unit: null,
          source: MandiSource.name,
          sourceRecordId,
          importRunId: run.id,
          officialVerifiedAt: isApiImport ? new Date() : null,
        },
      });
      if (!latestReportingDate || arrivalDate > latestReportingDate) latestReportingDate = arrivalDate;
    }

    if (stagedRecords.size === 0 || !latestReportingDate) {
      throw new Error("No valid Maharashtra mandi records were available to import.");
    }

    const records = Array.from(stagedRecords.values());
    const sourceRecordIds = records.map((record) => record.sourceRecordId);
    const existing = await prisma.mandiPriceRecord.findMany({
      where: { source: MandiSource.name, sourceRecordId: { in: sourceRecordIds } },
      select: {
        sourceRecordId: true,
        minPrice: true,
        maxPrice: true,
        modalPrice: true,
      },
    });
    const existingById = new Map(existing.map((record) => [record.sourceRecordId, record]));
    const newRecords = records.filter(({ sourceRecordId }) => !existingById.has(sourceRecordId));
    const changedRecords: StagedMandiRecord[] = [];
    for (const record of records) {
      const current = existingById.get(record.sourceRecordId);
      if (!current) continue;
      if (mandiPricesChanged(record.data, current)) changedRecords.push(record);
    }
    const matched = existing.length - changedRecords.length;
    const skipped = matched + duplicateSkipped;

    await prisma.$transaction([
      ...newRecords.map(({ data }) =>
        prisma.mandiPriceRecord.create({ data }),
      ),
      ...changedRecords.map(({ data }) =>
        prisma.mandiPriceRecord.update({
          where: {
            source_sourceRecordId: {
              source: MandiSource.name,
              sourceRecordId: data.sourceRecordId,
            },
          },
          data: {
            ...(data.minPrice !== null ? { minPrice: data.minPrice } : {}),
            ...(data.maxPrice !== null ? { maxPrice: data.maxPrice } : {}),
            ...(data.modalPrice !== null ? { modalPrice: data.modalPrice } : {}),
          },
        }),
      ),
    ]);
    const imported = newRecords.length;
    const updated = changedRecords.length;
    const status = mandiSyncStatus(imported, updated);

    await prisma.mandiImportRun.update({
      where: { id: run.id },
      data: {
        status,
        completedAt: new Date(),
        fileChecksum: checksum,
        fileName,
        recordsRead: rows.length,
        recordsImported: imported,
        recordsUpdated: updated,
        recordsRejected: rejected,
        recordsMatched: matched,
        recordsSkipped: skipped,
        latestReportingDate,
        sourceReportingDate,
        maharashtraReportingDate: latestReportingDate,
        fallbackUsed: false,
        dataSource: "Official data.gov.in API",
        officialLiveVerifiedAt: isApiImport ? new Date() : null,
        officialLiveVerifiedCount: isApiImport ? records.length : 0,
      },
    });
    console.info("[Mandi] Sync completed", {
      runId: run.id,
      recordsRead: rows.length,
      added: imported,
      updated,
      rejected,
      matched,
      latestReportingDate: latestReportingDate.toISOString().slice(0, 10),
    });
    const successMessage =
      availability === "today"
        ? "Today's latest Maharashtra mandi prices imported successfully."
        : availability === "yesterday"
          ? "Today's data is unavailable. Latest available Maharashtra prices from yesterday imported."
          : availability === "historical"
            ? "Latest available historical Maharashtra mandi prices imported."
            : "Mandi file import completed.";
    return {
      runId: run.id,
      recordsRead: rows.length,
      imported,
      updated,
      rejected,
      matched,
      skipped,
      latestReportingDate,
      status,
      message: status === "NO_NEW_DATA"
        ? "No newer Maharashtra mandi records or material updates were found."
        : successMessage,
    };
  } catch (error) {
    if (error instanceof MandiNoNewDataError && runId !== null) {
      const message = safeMandiErrorMessage(error);
      const existingLatest = await prisma.mandiPriceRecord.aggregate({
        where: { state: "Maharashtra", source: MandiSource.name },
        _max: { arrivalDate: true },
      });
      const fallbackReportingDate = existingLatest._max.arrivalDate ?? error.latestReportingDate;
      const fallbackUsed = Boolean(existingLatest._max.arrivalDate);
      try {
        await prisma.mandiImportRun.update({
          where: { id: runId },
          data: {
            status: "NO_NEW_DATA",
            completedAt: new Date(),
            recordsRead: error.recordsRead,
            recordsImported: 0,
            recordsUpdated: 0,
            recordsRejected: 0,
            latestReportingDate: fallbackReportingDate,
            sourceReportingDate: error.sourceReportingDate,
            maharashtraReportingDate: fallbackReportingDate,
            fallbackUsed,
            dataSource: fallbackUsed ? "Existing PostgreSQL records" : "No records available",
            errorMessage: null,
          },
        });
      } catch (persistError) {
        console.error("[Mandi] Failed to persist no-new-data status", {
          runId,
          reason: safeMandiErrorMessage(persistError),
        });
      }
      console.info("[Mandi] Sync completed with no new data", {
        runId,
        latestReportingDate: fallbackReportingDate?.toISOString().slice(0, 10) ?? null,
        fallbackUsed,
      });
      return {
        runId,
        recordsRead: error.recordsRead,
        imported: 0,
        updated: 0,
        rejected: 0,
        matched: 0,
        skipped: 0,
        latestReportingDate: fallbackReportingDate,
        status: "NO_NEW_DATA",
        message: fallbackUsed
          ? "No newer Maharashtra data available. Existing PostgreSQL prices retained."
          : "No Maharashtra mandi records are available from the source or database.",
      };
    }
    const message = safeMandiErrorMessage(error);
    console.error("[Mandi] Sync failed", { runId, reason: message });
    if (runId !== null) {
      try {
        await prisma.mandiImportRun.update({
          where: { id: runId },
          data: { status: "FAILED", completedAt: new Date(), errorMessage: message },
        });
      } catch (persistError) {
        console.error("[Mandi] Failed to persist import failure status", {
          runId,
          reason: safeMandiErrorMessage(persistError),
        });
      }
    }
    throw new Error(message);
  } finally {
    importLock = false;
  }
}

export async function getMandiFilters() {
  const [districts, markets, commodities, varieties] = await Promise.all([
    prisma.mandiPriceRecord.findMany({ where: { state: "Maharashtra", district: { not: null } }, distinct: ["district"], orderBy: { district: "asc" }, select: { district: true } }),
    prisma.mandiPriceRecord.findMany({ where: { state: "Maharashtra" }, distinct: ["market"], orderBy: { market: "asc" }, select: { market: true } }),
    prisma.mandiPriceRecord.findMany({ where: { state: "Maharashtra" }, distinct: ["commodity"], orderBy: { commodity: "asc" }, select: { commodity: true } }),
    prisma.mandiPriceRecord.findMany({ where: { state: "Maharashtra", variety: { not: null } }, distinct: ["variety"], orderBy: { variety: "asc" }, select: { variety: true } }),
  ]);
  return {
    districts: districts.map((row) => row.district).filter((value): value is string => Boolean(value)),
    markets: markets.map((row) => row.market),
    commodities: commodities.map((row) => row.commodity),
    varieties: varieties.map((row) => row.variety).filter((value): value is string => Boolean(value)),
  };
}
