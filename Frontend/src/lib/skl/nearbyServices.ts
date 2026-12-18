import { API_BASE_URL, authFetch } from "./auth";

export const SERVICE_CATEGORIES = [
  { value: "all", label: "All Services" },
  { value: "agricultural_market", label: "Agricultural Markets / Mandis" },
  { value: "veterinary", label: "Veterinary Services" },
  { value: "farm_machinery", label: "Farm Machinery" },
  { value: "warehouse", label: "Warehouses / Storage" },
  { value: "fuel", label: "Fuel Stations" },
  { value: "bank_atm", label: "Banks / ATMs" },
  {
    value: "soil_testing_agriculture_office",
    label: "Soil Testing / Agriculture Offices",
  },
  { value: "irrigation_water", label: "Irrigation / Water" },
  { value: "pesticide_shops", label: "Pesticide Shops" },
  { value: "fertilizer_shops", label: "Fertilizer Shops" },
  { value: "seed_shops", label: "Seed Shops" },
  { value: "agricultural_input_shops", label: "Agricultural Input Shops (all inputs)" },
  {
    value: "agricultural_tools_machinery_parts",
    label: "Agricultural Tools & Machinery Parts",
  },
] as const;

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number]["value"];

export interface NearbyService {
  id: string;
  name: string | null;
  category: Exclude<ServiceCategory, "all">;
  categoryLabel: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
}

interface NearbyServicesEnvelope {
  success: boolean;
  data?: NearbyService[];
  source?: string;
  attribution?: string;
  fetchedAt?: string;
  dataTimestamp?: string | null;
  cached?: boolean;
  cacheAgeSeconds?: number;
  message?: string;
}

export class NearbyServicesError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly retryAfterSeconds: number | null,
  ) {
    super(message);
    this.name = "NearbyServicesError";
  }
}

export interface NearbyServicesResult {
  services: NearbyService[];
  source: string;
  attribution: string;
  fetchedAt: string;
  dataTimestamp: string | null;
  cached: boolean;
  cacheAgeSeconds: number;
}

const SERVICE_CATEGORY_VALUES: readonly string[] = SERVICE_CATEGORIES.filter(
  (item) => item.value !== "all",
).map((item) => item.value);

function isNearbyService(value: unknown): value is NearbyService {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const service = value as Record<string, unknown>;
  return (
    typeof service["id"] === "string" &&
    (typeof service["name"] === "string" || service["name"] === null) &&
    typeof service["category"] === "string" &&
    SERVICE_CATEGORY_VALUES.includes(service["category"]) &&
    typeof service["categoryLabel"] === "string" &&
    typeof service["latitude"] === "number" &&
    Number.isFinite(service["latitude"]) &&
    typeof service["longitude"] === "number" &&
    Number.isFinite(service["longitude"]) &&
    typeof service["distanceKm"] === "number" &&
    Number.isFinite(service["distanceKm"]) &&
    (typeof service["address"] === "string" || service["address"] === null) &&
    (typeof service["phone"] === "string" || service["phone"] === null) &&
    (typeof service["website"] === "string" || service["website"] === null) &&
    (typeof service["openingHours"] === "string" || service["openingHours"] === null)
  );
}

function retryAfterSeconds(value: string | null, statusCode: number): number | null {
  if (value) {
    const seconds = Number(value);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1, Math.ceil(seconds));
    const date = Date.parse(value);
    if (!Number.isNaN(date)) return Math.max(1, Math.ceil((date - Date.now()) / 1000));
  }
  if (statusCode === 429) return 60;
  if (statusCode === 503) return 15;
  return null;
}

export async function getNearbyServices(input: {
  latitude: number;
  longitude: number;
  radiusKm: number;
  category: ServiceCategory;
  signal?: AbortSignal;
}): Promise<NearbyServicesResult> {
  const params = new URLSearchParams({
    lat: String(input.latitude),
    lon: String(input.longitude),
    radiusKm: String(input.radiusKm),
    category: input.category,
  });
  let res: Response;
  try {
    res = await authFetch(`${API_BASE_URL}/api/locations/nearby-services?${params}`, {
      method: "GET",
      ...(input.signal ? { signal: input.signal } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new NearbyServicesError(
      "Nearby services are temporarily unavailable. Please try again later.",
      503,
      15,
    );
  }

  let responseBody: unknown;
  try {
    responseBody = await res.json();
  } catch {
    throw new NearbyServicesError(
      "The nearby services service returned an invalid response.",
      res.status || 502,
      retryAfterSeconds(res.headers.get("Retry-After"), res.status || 502),
    );
  }
  if (!responseBody || typeof responseBody !== "object" || Array.isArray(responseBody)) {
    throw new NearbyServicesError(
      "The nearby services service returned an invalid response.",
      502,
      null,
    );
  }
  const body = responseBody as NearbyServicesEnvelope;
  if (
    !res.ok ||
    body.success !== true ||
    !Array.isArray(body.data) ||
    !body.data.every(isNearbyService)
  ) {
    const statusCode = res.status || 502;
    throw new NearbyServicesError(
      typeof body.message === "string"
        ? body.message
        : "Failed to load nearby services. Please try again.",
      statusCode,
      retryAfterSeconds(res.headers.get("Retry-After"), statusCode),
    );
  }

  return {
    services: body.data,
    source: typeof body.source === "string" ? body.source : "OpenStreetMap",
    attribution:
      typeof body.attribution === "string" ? body.attribution : "© OpenStreetMap contributors",
    fetchedAt: typeof body.fetchedAt === "string" ? body.fetchedAt : new Date().toISOString(),
    dataTimestamp: typeof body.dataTimestamp === "string" ? body.dataTimestamp : null,
    cached: body.cached === true,
    cacheAgeSeconds:
      typeof body.cacheAgeSeconds === "number" && Number.isFinite(body.cacheAgeSeconds)
        ? Math.max(0, body.cacheAgeSeconds)
        : 0,
  };
}
