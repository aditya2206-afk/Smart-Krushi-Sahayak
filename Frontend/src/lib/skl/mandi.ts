import { API_BASE_URL, authFetch } from "./auth";

export interface MandiPrice {
  id: number;
  state: string;
  district: string | null;
  market: string;
  commodity: string;
  variety: string | null;
  grade: string | null;
  arrivalDate: string;
  minPrice: string | number | null;
  maxPrice: string | number | null;
  modalPrice: string | number | null;
  unit: string | null;
  source: string;
  importedAt: string;
  importRunId: number | null;
  officialVerifiedAt: string | null;
}

export interface MandiFilters {
  districts: string[];
  markets: string[];
  commodities: string[];
  varieties: string[];
}

export interface MandiLatestUpdate {
  latestSuccessfulImportAt: string | null;
  latestAttemptAt: string | null;
  latestSourceReportingDate: string | null;
  latestMaharashtraReportingDate: string | null;
  sourceName: string;
  sourceUrl: string;
  importStatus: string;
  recordsRead: number;
  recordsImported: number;
  recordsUpdated: number;
  recordsRejected: number;
  recordsMatched: number;
  recordsSkipped: number;
  fallbackUsed: boolean;
  dataSource: string;
  officialLiveVerifiedCount: number;
  officialLiveVerifiedAt: string | null;
  failureReason: string | null;
  freshness: string;
}

export interface MandiPageResponse {
  data: MandiPrice[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface MandiImportRun {
  id: number;
  source: string;
  startedAt: string;
  completedAt: string | null;
  status: string;
  recordsRead: number;
  recordsImported: number;
  recordsUpdated: number;
  recordsRejected: number;
  recordsMatched: number;
  recordsSkipped: number;
  latestReportingDate: string | null;
  fileName: string | null;
  errorMessage: string | null;
}

export interface MandiImportResult {
  runId: number;
  recordsRead: number;
  imported: number;
  updated: number;
  rejected: number;
  matched: number;
  skipped: number;
  latestReportingDate: string | null;
  status: "SUCCESS" | "NO_NEW_DATA";
  message: string;
}

function httpErrorMessage(status: number, message: string | undefined, fallback: string): string {
  if (message) return message;
  if (status === 404) {
    return "Mandi endpoint not found. Check VITE_API_URL and the backend route.";
  }
  if (status >= 500) {
    return `Mandi service unavailable (HTTP ${status}). Check the backend and database logs.`;
  }
  return fallback;
}

async function readEnvelope<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null) as { success?: boolean; data?: T; message?: string } | null;
  if (!res.ok) {
    throw new Error(httpErrorMessage(res.status, body?.message, "Mandi data request failed."));
  }
  if (!body?.success || body.data === undefined) {
    throw new Error(body?.message ?? "The Mandi API returned an invalid response.");
  }
  return body.data as T;
}

export async function getMandiPrices(params: URLSearchParams): Promise<MandiPageResponse> {
  const res = await authFetch(`${API_BASE_URL}/api/mandi/prices?${params}`, { method: "GET" });
  const body = await res.json().catch(() => null) as
    | { success?: boolean; data?: MandiPrice[]; pagination?: MandiPageResponse["pagination"]; message?: string }
    | null;
  if (!res.ok) {
    throw new Error(httpErrorMessage(res.status, body?.message, "Failed to load mandi prices."));
  }
  if (!body?.success || !Array.isArray(body.data) || !body.pagination) {
    throw new Error(body?.message ?? "The Mandi API returned an invalid prices response.");
  }
  return {
    data: body.data,
    pagination: body.pagination,
  };
}

export function mandiErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (/failed to fetch|networkerror|load failed/i.test(error.message)) {
      return `Cannot reach Mandi data at ${API_BASE_URL}. Check the backend connection and try again.`;
    }
    if (error.message.trim()) return error.message;
  }
  return "Mandi data is unavailable. Please try again.";
}

export async function getMandiFilters(): Promise<MandiFilters> {
  const res = await authFetch(`${API_BASE_URL}/api/mandi/filters`, { method: "GET" });
  return readEnvelope<MandiFilters>(res);
}

export async function getMandiLatestUpdate(): Promise<MandiLatestUpdate> {
  const res = await authFetch(`${API_BASE_URL}/api/mandi/latest-update`, { method: "GET" });
  return readEnvelope<MandiLatestUpdate>(res);
}

export async function getMandiPriceHistory(commodity: string, market: string, district?: string): Promise<MandiPrice[]> {
  const params = new URLSearchParams({ commodity, market });
  if (district) params.set("district", district);
  const res = await authFetch(`${API_BASE_URL}/api/mandi/price-history?${params}`, { method: "GET" });
  return readEnvelope<MandiPrice[]>(res);
}

export async function uploadMandiFile(file: File): Promise<MandiImportResult> {
  const form = new FormData();
  form.set("file", file, file.name);
  const res = await authFetch(`${API_BASE_URL}/api/mandi/import`, {
    method: "POST",
    body: form,
  });
  return readEnvelope<MandiImportResult>(res);
}

export async function syncMandiSource(): Promise<MandiImportResult> {
  const res = await authFetch(`${API_BASE_URL}/api/mandi/import`, { method: "POST" });
  return readEnvelope<MandiImportResult>(res);
}

export async function getMandiImportRuns(): Promise<MandiImportRun[]> {
  const res = await authFetch(`${API_BASE_URL}/api/mandi/import-runs`, { method: "GET" });
  return readEnvelope<MandiImportRun[]>(res);
}
