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
}

export interface MandiFilters {
  districts: string[];
  markets: string[];
  commodities: string[];
  varieties: string[];
}

export interface MandiLatestUpdate {
  latestSuccessfulImportAt: string | null;
  latestSourceReportingDate: string | null;
  sourceName: string;
  sourceUrl: string;
  importStatus: string;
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
  latestReportingDate: string | null;
  fileName: string | null;
}

export interface MandiImportResult {
  runId: number;
  imported: number;
  updated: number;
  rejected: number;
  latestReportingDate: string | null;
}

async function readEnvelope<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => null) as { success?: boolean; data?: T; message?: string } | null;
  if (!res.ok) throw new Error(body?.message ?? "Mandi data request failed.");
  if (!body?.success) throw new Error(body?.message ?? "Mandi data request failed.");
  return body.data as T;
}

export async function getMandiPrices(params: URLSearchParams): Promise<MandiPageResponse> {
  const res = await authFetch(`${API_BASE_URL}/api/mandi/prices?${params}`, { method: "GET" });
  const body = await res.json().catch(() => null) as
    | { success?: boolean; data?: MandiPrice[]; pagination?: MandiPageResponse["pagination"]; message?: string }
    | null;
  if (!res.ok || !body?.success) throw new Error(body?.message ?? "Failed to load mandi prices.");
  return {
    data: body.data ?? [],
    pagination: body.pagination ?? { page: 1, limit: 25, total: 0, totalPages: 0 },
  };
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
