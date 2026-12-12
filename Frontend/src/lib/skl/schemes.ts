import { API_BASE_URL, authFetch } from "./auth";
import type { Lang } from "./i18n";

type TranslationMap = Partial<Record<Lang, string>>;
type TranslationArrayMap = Partial<Record<Lang, string[]>>;

export type GovernmentLevel = "CENTRAL" | "MAHARASHTRA" | "OTHER";
export type ApplicationStatus = "OPEN" | "CLOSED" | "UPCOMING" | "NOT_CONFIRMED";
export type VerificationStatus = "VERIFIED" | "NEEDS_REVIEW" | "UNVERIFIED";

export interface GovernmentScheme {
  id: number;
  slug: string;
  name: string;
  officialName: string | null;
  shortDescription: string;
  fullDescription: string;
  governmentLevel: GovernmentLevel;
  departmentName: string;
  categories: string[];
  benefits: string[];
  eligibility: string[];
  requiredDocuments: string[];
  applicationSteps: string[];
  eligibleStates: string[];
  eligibleDistricts: string[];
  eligibleCrops: string[];
  farmerCategories: string[];
  landholdingRequirements: string | null;
  applicationMethod: "ONLINE" | "OFFLINE" | "THROUGH_DEPARTMENT" | "THROUGH_PORTAL";
  applicationUrl: string | null;
  informationUrl: string;
  portalName: string | null;
  applicationStatus: ApplicationStatus;
  applicationStartDate: string | null;
  applicationEndDate: string | null;
  lastVerifiedAt: string;
  sourceName: string;
  sourceUrl: string;
  verificationStatus: VerificationStatus;
  isPublished: boolean;
  nameTranslations?: TranslationMap | null;
  descriptionTranslations?: TranslationMap | null;
  benefitsTranslations?: TranslationArrayMap | null;
  eligibilityTranslations?: TranslationArrayMap | null;
  applicationStepsTranslations?: TranslationArrayMap | null;
  createdAt: string;
  updatedAt: string;
}

export interface SchemeListResult {
  schemes: GovernmentScheme[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

interface SchemeApiResponse {
  success?: boolean;
  message?: string;
  scheme?: GovernmentScheme;
  schemes?: GovernmentScheme[];
  categories?: string[];
  pagination?: { page: number; limit: number; total: number; pages: number };
  results?: Array<{ scheme: GovernmentScheme; result: "POTENTIALLY_ELIGIBLE" | "MORE_INFORMATION_REQUIRED" | "DOES_NOT_APPEAR_TO_MEET_CRITERIA"; reasons: string[] }>;
}

async function parseResponse(res: Response): Promise<SchemeApiResponse | null> {
  try {
    return await res.json() as SchemeApiResponse;
  } catch {
    return null;
  }
}

export async function fetchPublicSchemes(params: {
  search?: string;
  level?: GovernmentLevel;
  category?: string;
  status?: ApplicationStatus;
  page?: number;
  limit?: number;
} = {}): Promise<SchemeListResult> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.level) query.set("level", params.level);
  if (params.category) query.set("category", params.category);
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const res = await fetch(`${API_BASE_URL}/api/schemes${query.size ? `?${query}` : ""}`);
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not load government schemes.");
  return { schemes: body?.schemes ?? [], pagination: body?.pagination ?? { page: 1, limit: 12, total: 0, pages: 1 } };
}

export async function fetchSchemeCategories(): Promise<string[]> {
  const res = await fetch(`${API_BASE_URL}/api/schemes/categories`);
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not load scheme categories.");
  return body?.categories ?? [];
}

export async function fetchSchemeBySlug(slug: string): Promise<GovernmentScheme> {
  const res = await fetch(`${API_BASE_URL}/api/schemes/${encodeURIComponent(slug)}`);
  const body = await parseResponse(res);
  if (!res.ok || !body?.scheme) throw new Error(body?.message ?? "Scheme not found.");
  return body.scheme;
}

export async function fetchSavedSchemes(): Promise<GovernmentScheme[]> {
  const res = await authFetch(`${API_BASE_URL}/api/schemes/saved`);
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not load saved schemes.");
  return body?.schemes ?? [];
}

export async function saveScheme(id: number): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/api/schemes/${id}/save`, {
    method: "POST",
  });
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not save scheme.");
}

export async function removeSavedScheme(id: number): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/api/schemes/${id}/save`, {
    method: "DELETE",
  });
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not remove saved scheme.");
}

export async function fetchAdminSchemes(params: Record<string, string | number> = {}): Promise<SchemeListResult & { schemes: GovernmentScheme[] }> {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== undefined) query.set(key, String(value));
  });
  const res = await authFetch(`${API_BASE_URL}/api/admin/schemes${query.size ? `?${query}` : ""}`);
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not load scheme administration.");
  return { schemes: body?.schemes ?? [], pagination: body?.pagination ?? { page: 1, limit: 100, total: 0, pages: 1 } };
}

export async function createAdminScheme(payload: Record<string, unknown>): Promise<GovernmentScheme> {
  const res = await authFetch(`${API_BASE_URL}/api/admin/schemes`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await parseResponse(res);
  if (!res.ok || !body?.scheme) throw new Error(body?.message ?? "Could not create scheme.");
  return body.scheme;
}

export async function updateAdminScheme(id: number, payload: Record<string, unknown>): Promise<GovernmentScheme> {
  const res = await authFetch(`${API_BASE_URL}/api/admin/schemes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await parseResponse(res);
  if (!res.ok || !body?.scheme) throw new Error(body?.message ?? "Could not update scheme.");
  return body.scheme;
}

export async function publishAdminScheme(id: number, isPublished: boolean): Promise<GovernmentScheme> {
  const res = await authFetch(`${API_BASE_URL}/api/admin/schemes/${id}/publish`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ isPublished }),
  });
  const body = await parseResponse(res);
  if (!res.ok || !body?.scheme) throw new Error(body?.message ?? "Could not update publication.");
  return body.scheme;
}

export async function verifyAdminScheme(id: number, verificationStatus: VerificationStatus): Promise<GovernmentScheme> {
  const res = await authFetch(`${API_BASE_URL}/api/admin/schemes/${id}/verify`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ verificationStatus }),
  });
  const body = await parseResponse(res);
  if (!res.ok || !body?.scheme) throw new Error(body?.message ?? "Could not update verification.");
  return body.scheme;
}

export async function deleteAdminScheme(id: number): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/api/admin/schemes/${id}`, { method: "DELETE" });
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not delete scheme.");
}

export async function fetchEligibleSchemes(filters: {
  district?: string;
  taluka?: string;
  village?: string;
  landholding?: number;
  crops?: string[];
  irrigation?: string;
  farmerType?: string;
  socialCategory?: string;
}): Promise<Array<{ scheme: GovernmentScheme; result: "POTENTIALLY_ELIGIBLE" | "MORE_INFORMATION_REQUIRED" | "DOES_NOT_APPEAR_TO_MEET_CRITERIA"; reasons: string[] }>> {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === "") return;
    if (Array.isArray(value)) query.set(key, value.join(","));
    else query.set(key, String(value));
  });
  const res = await fetch(`${API_BASE_URL}/api/schemes/eligible${query.size ? `?${query}` : ""}`);
  const body = await parseResponse(res);
  if (!res.ok) throw new Error(body?.message ?? "Could not check eligible schemes.");
  return body?.results ?? [];
}
