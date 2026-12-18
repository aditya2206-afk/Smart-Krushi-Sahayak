import type {
  NearbyServiceCategory,
  NearbyServicesQuery,
} from "../validators/nearbyServicesValidator.js";

const DEFAULT_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];
const DEFAULT_QUERY_TIMEOUT_SECONDS = 12;
const DEFAULT_HTTP_TIMEOUT_MS = 15_000;
const DEFAULT_TOTAL_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_RESULTS = 80;
const DEFAULT_MAX_CONCURRENCY = 2;
const SUCCESS_CACHE_TTL_MS = 10 * 60 * 1000;
const EMPTY_CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;
const QUERY_TIMEOUT_COOLDOWN_MS = 30_000;
const UNAVAILABLE_MESSAGE =
  "Nearby services are temporarily unavailable. Please try again later.";
const RATE_LIMIT_MESSAGE =
  "The map data provider is receiving too many requests. Please wait before searching again.";
const TIMEOUT_MESSAGE =
  "This search took too long. Try a smaller radius or a specific service category.";

type TagFilter = readonly [key: string, value: string];
type TagValuesFilter = readonly [key: string, values: readonly string[]];
type QuerySelector =
  | {
      tags: readonly TagFilter[];
      tagValues?: readonly TagValuesFilter[];
    }
  | { namePattern: string };
type ConcreteCategory = Exclude<NearbyServiceCategory, "all">;
type ServiceError = Error & {
  statusCode: number;
  retryAfterSeconds?: number;
  fallbackEligible: boolean;
  reason: string;
};

const soilTestingNamePattern = "soil.*(test|testing|lab|analysis)";
const AGRARIAN_INPUT_VALUES = [
  "pesticide",
  "fertilizer",
  "seed",
  "feed",
  "tools",
  "machine_parts",
  "agricultural_machinery",
] as const;
const AGRARIAN_TOOLS_VALUES = [
  "tools",
  "machine_parts",
  "agricultural_machinery",
] as const;
const querySelectors = {
  agricultural_market: [{ tags: [["amenity", "marketplace"]] }],
  veterinary: [{ tags: [["amenity", "veterinary"]] }],
  farm_machinery: [{ tags: [["shop", "machinery"]] }],
  warehouse: [{ tags: [["building", "warehouse"]] }],
  fuel: [{ tags: [["amenity", "fuel"]] }],
  bank_atm: [{ tags: [["amenity", "bank"]] }, { tags: [["amenity", "atm"]] }],
  soil_testing_agriculture_office: [
    { tags: [["government", "agriculture"]] },
    { tags: [["office", "agricultural"]] },
    { namePattern: soilTestingNamePattern },
  ],
  irrigation_water: [
    {
      tags: [
        ["waterway", "canal"],
        ["usage", "irrigation"],
      ],
    },
    {
      tags: [
        ["waterway", "ditch"],
        ["usage", "irrigation"],
      ],
    },
    {
      tags: [
        ["waterway", "canal"],
        ["irrigation", "yes"],
      ],
    },
    {
      tags: [
        ["waterway", "ditch"],
        ["irrigation", "yes"],
      ],
    },
  ],
  pesticide_shops: [
    {
      tags: [["shop", "agrarian"]],
      tagValues: [["agrarian", ["pesticide"]]],
    },
  ],
  fertilizer_shops: [
    {
      tags: [["shop", "agrarian"]],
      tagValues: [["agrarian", ["fertilizer"]]],
    },
  ],
  seed_shops: [
    {
      tags: [["shop", "agrarian"]],
      tagValues: [["agrarian", ["seed"]]],
    },
  ],
  agricultural_input_shops: [
    {
      tags: [["shop", "agrarian"]],
      tagValues: [["agrarian", AGRARIAN_INPUT_VALUES]],
    },
    {
      tags: [
        ["shop", "trade"],
        ["trade", "agricultural_supplies"],
      ],
    },
  ],
  agricultural_tools_machinery_parts: [
    {
      tags: [["shop", "agrarian"]],
      tagValues: [["agrarian", AGRARIAN_TOOLS_VALUES]],
    },
    { tags: [["shop", "tractor"]] },
  ],
} as const satisfies Record<ConcreteCategory, readonly QuerySelector[]>;

const allQuerySelectors: readonly QuerySelector[] = [
  ...querySelectors.agricultural_market,
  ...querySelectors.veterinary,
  ...querySelectors.farm_machinery,
  ...querySelectors.warehouse,
  ...querySelectors.fuel,
  ...querySelectors.bank_atm,
  ...querySelectors.soil_testing_agriculture_office,
  ...querySelectors.irrigation_water,
  {
    tags: [["shop", "agrarian"]],
    tagValues: [["agrarian", AGRARIAN_INPUT_VALUES]],
  },
  {
    tags: [
      ["shop", "trade"],
      ["trade", "agricultural_supplies"],
    ],
  },
  { tags: [["shop", "tractor"]] },
];

const categoryLabels: Record<ConcreteCategory, string> = {
  agricultural_market: "Agricultural market",
  veterinary: "Veterinary service",
  farm_machinery: "Farm machinery",
  warehouse: "Warehouse / storage",
  fuel: "Fuel station",
  bank_atm: "Bank / ATM",
  soil_testing_agriculture_office: "Agriculture office",
  irrigation_water: "Irrigation / water",
  pesticide_shops: "Pesticide shop",
  fertilizer_shops: "Fertilizer shop",
  seed_shops: "Seed shop",
  agricultural_input_shops: "Agricultural input shop",
  agricultural_tools_machinery_parts: "Agricultural tools / machinery parts",
};

export interface NearbyService {
  id: string;
  name: string | null;
  category: ConcreteCategory;
  categoryLabel: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
}

export interface NearbyServicesData {
  data: NearbyService[];
  fetchedAt: string;
  dataTimestamp: string | null;
  cached: boolean;
  cacheAgeSeconds: number;
}

interface OverpassElement {
  type?: unknown;
  id?: unknown;
  lat?: unknown;
  lon?: unknown;
  center?: { lat?: unknown; lon?: unknown };
  tags?: Record<string, unknown>;
}

interface OverpassResponse {
  elements?: unknown;
  remark?: unknown;
  osm3s?: { timestamp_osm_base?: unknown };
}

interface CacheEntry {
  data: NearbyServicesData;
  expiresAt: number;
}

interface EndpointHealth {
  cooldownUntil: number;
  failures: number;
  lastStatus: number;
}

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<NearbyServicesData>>();
const timedOutQueries = new Map<string, number>();
const endpointHealth = new Map<string, EndpointHealth>();
const concurrencyWaiters: Array<() => void> = [];
let activeRequests = 0;

function makeError(
  message: string,
  statusCode: number,
  reason: string,
  options: { retryAfterSeconds?: number; fallbackEligible?: boolean } = {},
): ServiceError {
  return Object.assign(new Error(message), {
    statusCode,
    reason,
    fallbackEligible: options.fallbackEligible ?? false,
    ...(options.retryAfterSeconds !== undefined
      ? { retryAfterSeconds: options.retryAfterSeconds }
      : {}),
  });
}

function integerConfig(
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (Number.isInteger(value) && value >= min && value <= max) return value;
  throw makeError(
    `${name} must be an integer between ${min} and ${max}.`,
    500,
    "invalid config",
  );
}

function configuredEndpoints(): string[] {
  const configured = process.env["OVERPASS_ENDPOINTS"];
  const candidates = (
    configured ? configured.split(/[,\r\n;]/) : DEFAULT_ENDPOINTS
  )
    .map((endpoint) => endpoint.trim())
    .filter(Boolean);

  if (!candidates.length || candidates.length > 2) {
    throw makeError(
      "Configure one Overpass endpoint and at most one fallback endpoint.",
      500,
      "invalid endpoint configuration",
    );
  }

  const endpoints = candidates.map((candidate) => {
    let url: URL;
    try {
      url = new URL(candidate);
    } catch {
      throw makeError(
        "An Overpass endpoint is not a valid URL.",
        500,
        "invalid endpoint URL",
      );
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      throw makeError(
        "Overpass endpoints must be HTTPS URLs without credentials or query parameters.",
        500,
        "unsafe endpoint configuration",
      );
    }
    return url.toString().replace(/\/$/, "");
  });

  return [...new Set(endpoints)];
}

function safeEndpointLabel(endpoint: string): string {
  const url = new URL(endpoint);
  return `${url.origin}${url.pathname}`;
}

function queryLimit(): number {
  return integerConfig("OVERPASS_MAX_RESULTS", DEFAULT_MAX_RESULTS, 1, 200);
}

function queryTimeoutSeconds(): number {
  return integerConfig(
    "OVERPASS_QUERY_TIMEOUT_SECONDS",
    DEFAULT_QUERY_TIMEOUT_SECONDS,
    5,
    20,
  );
}

function httpTimeoutMs(): number {
  return Math.max(
    integerConfig(
      "OVERPASS_HTTP_TIMEOUT_MS",
      DEFAULT_HTTP_TIMEOUT_MS,
      5_000,
      30_000,
    ),
    queryTimeoutSeconds() * 1000 + 2_000,
  );
}

function totalTimeoutMs(): number {
  return integerConfig(
    "OVERPASS_TOTAL_TIMEOUT_MS",
    DEFAULT_TOTAL_TIMEOUT_MS,
    10_000,
    60_000,
  );
}

function maxConcurrency(): number {
  return integerConfig(
    "OVERPASS_MAX_CONCURRENCY",
    DEFAULT_MAX_CONCURRENCY,
    1,
    8,
  );
}

function selectorToQL(selector: QuerySelector): string {
  if ("namePattern" in selector) {
    return `[name~${JSON.stringify(selector.namePattern)},i]`;
  }
  const exactFilters = selector.tags
    .map(([key, value]) => `[${key}=${JSON.stringify(value)}]`)
    .join("");
  const valueFilters = (selector.tagValues ?? [])
    .map(([key, values]) => {
      const pattern = `(^|;)[[:space:]]*(${values.join("|")})[[:space:]]*(;|$)`;
      return `[${key}~${JSON.stringify(pattern)},i]`;
    })
    .join("");
  return `${exactFilters}${valueFilters}`;
}

export function buildOverpassQuery(input: NearbyServicesQuery): string {
  const selectors =
    input.category === "all"
      ? allQuerySelectors
      : querySelectors[input.category];
  const statements = selectors.map(
    (selector) =>
      `nwr(around:${input.radiusKm * 1000},${input.lat},${input.lon})${selectorToQL(selector)};`,
  );
  return `[out:json][timeout:${queryTimeoutSeconds()}];(${statements.join("")});out center tags ${queryLimit()};`;
}

function categoriesFromTags(
  tags: Record<string, unknown>,
  requestedCategory: NearbyServicesQuery["category"],
): ConcreteCategory[] {
  const categories: ConcreteCategory[] =
    requestedCategory === "all"
      ? (Object.keys(querySelectors) as ConcreteCategory[])
      : [requestedCategory];
  return categories.filter((category) =>
    querySelectors[category].some((selector) =>
      matchesSelector(tags, selector),
    ),
  );
}

function matchesSelector(
  tags: Record<string, unknown>,
  selector: QuerySelector,
): boolean {
  if ("namePattern" in selector) {
    const name = tags["name"];
    return (
      typeof name === "string" &&
      new RegExp(selector.namePattern, "i").test(name)
    );
  }
  return (
    selector.tags.every(([key, value]) => tags[key] === value) &&
    (selector.tagValues ?? []).every(([key, values]) => {
      const actual = tags[key];
      if (typeof actual !== "string") return false;
      const actualValues = actual
        .split(";")
        .map((item) => item.trim().toLowerCase());
      return values.some((value) => actualValues.includes(value));
    })
  );
}

function categoryLabelFor(
  category: ConcreteCategory,
  tags: Record<string, unknown>,
): string {
  if (category === "bank_atm") {
    return tags["amenity"] === "atm" ? "ATM" : "Bank";
  }
  if (category === "soil_testing_agriculture_office") {
    return typeof tags["name"] === "string" &&
      new RegExp(soilTestingNamePattern, "i").test(tags["name"])
      ? "Soil testing facility"
      : "Agriculture office";
  }
  if (category === "irrigation_water") {
    return tags["waterway"] === "ditch"
      ? "Irrigation ditch"
      : "Irrigation canal";
  }
  return categoryLabels[category];
}

function numericCoordinate(
  value: unknown,
  min: number,
  max: number,
): number | null {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : null;
}

function tag(tags: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = tags[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function addressFrom(tags: Record<string, unknown>): string | null {
  const full = tag(tags, "addr:full");
  if (full) return full;
  const parts = [
    tag(tags, "addr:housenumber"),
    tag(tags, "addr:street"),
    tag(tags, "addr:city", "addr:town", "addr:village"),
    tag(tags, "addr:postcode"),
  ].filter((part): part is string => part !== null);
  return parts.length ? [...new Set(parts)].join(", ") : null;
}

function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeElements(
  elements: unknown[],
  input: NearbyServicesQuery,
): NearbyService[] {
  const seen = new Set<string>();
  const services: NearbyService[] = [];

  for (const value of elements) {
    if (!value || typeof value !== "object") continue;
    const element = value as OverpassElement;
    const tags = element.tags;
    if (
      (element.type !== "node" &&
        element.type !== "way" &&
        element.type !== "relation") ||
      (typeof element.id !== "number" && typeof element.id !== "string") ||
      !tags ||
      typeof tags !== "object" ||
      Array.isArray(tags)
    ) {
      continue;
    }
    const latitude =
      numericCoordinate(element.lat, -90, 90) ??
      numericCoordinate(element.center?.lat, -90, 90);
    const longitude =
      numericCoordinate(element.lon, -180, 180) ??
      numericCoordinate(element.center?.lon, -180, 180);
    if (latitude === null || longitude === null) continue;

    const categories = categoriesFromTags(tags, input.category);
    if (categories.length === 0) continue;
    const primaryCategory = categories[0];
    if (!primaryCategory) continue;
    const distance = distanceKm(input.lat, input.lon, latitude, longitude);
    if (distance > input.radiusKm) continue;

    const id = `${element.type}/${element.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    services.push({
      id,
      name: tag(tags, "name", "official_name", "short_name"),
      category: primaryCategory,
      categoryLabel: [
        ...new Set(
          categories.map((category) => categoryLabelFor(category, tags)),
        ),
      ].join(" · "),
      latitude,
      longitude,
      distanceKm: Math.round(distance * 10) / 10,
      address: addressFrom(tags),
      phone: tag(tags, "phone", "contact:phone"),
      website: tag(tags, "website", "contact:website"),
      openingHours: tag(tags, "opening_hours"),
    });
  }

  return services
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, queryLimit());
}

function cacheKey(input: NearbyServicesQuery): string {
  return `${input.lat}:${input.lon}:${input.radiusKm}:${input.category}`;
}

function getCached(key: string): NearbyServicesData | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return {
    ...entry.data,
    cached: true,
    cacheAgeSeconds: Math.max(
      0,
      Math.floor((Date.now() - Date.parse(entry.data.fetchedAt)) / 1000),
    ),
  };
}

function putCache(key: string, data: NearbyServicesData): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  const ttl = data.data.length ? SUCCESS_CACHE_TTL_MS : EMPTY_CACHE_TTL_MS;
  cache.set(key, {
    data: { ...data, cached: false, cacheAgeSeconds: 0 },
    expiresAt: Date.now() + ttl,
  });
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0)
    return Math.max(1, Math.ceil(seconds));
  const timestamp = Date.parse(value);
  if (!Number.isNaN(timestamp)) {
    return Math.max(1, Math.ceil((timestamp - Date.now()) / 1000));
  }
  return undefined;
}

function logProviderResult(
  endpoint: string,
  status: number | string,
  elapsedMs: number,
  reason?: string,
): void {
  const metadata = {
    endpoint: safeEndpointLabel(endpoint),
    status,
    elapsedMs,
    ...(reason ? { reason } : {}),
  };
  if (reason)
    console.warn("[nearby-services] Overpass request failed", metadata);
  else console.info("[nearby-services] Overpass request completed", metadata);
}

async function requestEndpoint(
  endpoint: string,
  input: NearbyServicesQuery,
): Promise<NearbyServicesData> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), httpTimeoutMs());
  const startedAt = Date.now();
  let responseStatus: number | string = "network error";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        "User-Agent":
          "SmartKrushiSahayak/1.0 (nearby services; OpenStreetMap data)",
      },
      body: new URLSearchParams({ data: buildOverpassQuery(input) }),
      signal: controller.signal,
    });
    responseStatus = response.status;

    if (!response.ok) {
      const retryAfterSeconds = parseRetryAfter(
        response.headers.get("retry-after"),
      );
      const isRateLimited = response.status === 429;
      const isUnavailable = response.status === 503;
      const isTimeout = response.status === 504;
      const status = isRateLimited
        ? 429
        : isTimeout
          ? 504
          : response.status === 400
            ? 502
            : 503;
      const fallbackEligible =
        !isRateLimited && (isUnavailable || response.status >= 500);
      const reason = `HTTP ${response.status}`;
      logProviderResult(
        endpoint,
        response.status,
        Date.now() - startedAt,
        reason,
      );
      throw makeError(
        isRateLimited
          ? RATE_LIMIT_MESSAGE
          : isTimeout
            ? TIMEOUT_MESSAGE
            : UNAVAILABLE_MESSAGE,
        status,
        reason,
        {
          ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
          fallbackEligible,
        },
      );
    }

    const body = await response.text();
    let parsed: OverpassResponse;
    try {
      parsed = JSON.parse(body) as OverpassResponse;
    } catch {
      const contentType =
        response.headers.get("content-type") ?? "missing content-type";
      const reason = `invalid JSON response (${contentType})`;
      logProviderResult(
        endpoint,
        response.status,
        Date.now() - startedAt,
        reason,
      );
      throw makeError(UNAVAILABLE_MESSAGE, 503, reason, {
        fallbackEligible: true,
      });
    }

    if (typeof parsed.remark === "string" && parsed.remark.trim()) {
      const remark = parsed.remark.toLowerCase();
      const isTimeout = /timed?\s*out|timeout|run out of time|time limit/.test(
        remark,
      );
      const isRateLimited = /too many requests|rate.?limit/.test(remark);
      const isUnavailable =
        /memory|server load|busy|temporarily unavailable/.test(remark);
      const status = isTimeout ? 504 : isRateLimited ? 429 : 503;
      const reason = isTimeout
        ? "query timeout remark"
        : isRateLimited
          ? "rate-limit remark"
          : isUnavailable
            ? "provider unavailable remark"
            : "provider remark";
      logProviderResult(
        endpoint,
        response.status,
        Date.now() - startedAt,
        reason,
      );
      throw makeError(
        isTimeout
          ? TIMEOUT_MESSAGE
          : isRateLimited
            ? RATE_LIMIT_MESSAGE
            : UNAVAILABLE_MESSAGE,
        status,
        reason,
        { fallbackEligible: !isRateLimited },
      );
    }

    if (!Array.isArray(parsed.elements)) {
      const reason = "missing elements array";
      logProviderResult(
        endpoint,
        response.status,
        Date.now() - startedAt,
        reason,
      );
      throw makeError(UNAVAILABLE_MESSAGE, 503, reason, {
        fallbackEligible: true,
      });
    }

    const dataTimestamp = parsed.osm3s?.timestamp_osm_base;
    logProviderResult(endpoint, response.status, Date.now() - startedAt);
    return {
      data: normalizeElements(parsed.elements, input),
      fetchedAt: new Date().toISOString(),
      dataTimestamp: typeof dataTimestamp === "string" ? dataTimestamp : null,
      cached: false,
      cacheAgeSeconds: 0,
    };
  } catch (error) {
    if (error instanceof Error && "statusCode" in error) throw error;
    const timedOut = error instanceof Error && error.name === "AbortError";
    const reason = timedOut
      ? "backend request timeout"
      : "network request failed";
    const status = timedOut ? 504 : 503;
    responseStatus = status;
    logProviderResult(endpoint, responseStatus, Date.now() - startedAt, reason);
    throw makeError(
      timedOut ? TIMEOUT_MESSAGE : UNAVAILABLE_MESSAGE,
      status,
      reason,
      { fallbackEligible: true },
    );
  } finally {
    clearTimeout(timeout);
  }
}

function recordFailure(endpoint: string, error: ServiceError): void {
  const previous = endpointHealth.get(endpoint);
  const failures = (previous?.failures ?? 0) + 1;
  const cooldownSeconds =
    error.statusCode === 429
      ? (error.retryAfterSeconds ?? 60)
      : error.statusCode === 504
        ? 30
        : Math.min(300, 15 * 2 ** Math.min(failures - 1, 4));
  endpointHealth.set(endpoint, {
    failures,
    lastStatus: error.statusCode,
    cooldownUntil: Date.now() + cooldownSeconds * 1000,
  });
  if (error.retryAfterSeconds === undefined) {
    error.retryAfterSeconds = cooldownSeconds;
  }
}

async function queryOverpass(
  input: NearbyServicesQuery,
): Promise<NearbyServicesData> {
  const endpoints = configuredEndpoints();
  const now = Date.now();
  const readyEndpoints = endpoints.filter(
    (endpoint) => (endpointHealth.get(endpoint)?.cooldownUntil ?? 0) <= now,
  );

  if (!readyEndpoints.length) {
    const states = endpoints
      .map((endpoint) => endpointHealth.get(endpoint))
      .filter(Boolean);
    const cooldownUntil = Math.min(
      ...states.map((state) => state!.cooldownUntil),
    );
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((cooldownUntil - now) / 1000),
    );
    const rateLimited =
      states.length > 0 && states.every((state) => state!.lastStatus === 429);
    throw makeError(
      rateLimited ? RATE_LIMIT_MESSAGE : UNAVAILABLE_MESSAGE,
      rateLimited ? 429 : 503,
      "all configured endpoints are cooling down",
      { retryAfterSeconds },
    );
  }

  const attempts = readyEndpoints.slice(0, 2);
  let lastError: ServiceError | null = null;
  for (let index = 0; index < attempts.length; index += 1) {
    const endpoint = attempts[index];
    if (!endpoint) continue;
    try {
      const result = await requestEndpoint(endpoint, input);
      endpointHealth.delete(endpoint);
      return result;
    } catch (error) {
      const serviceError =
        error instanceof Error && "statusCode" in error
          ? (error as ServiceError)
          : makeError(UNAVAILABLE_MESSAGE, 503, "unexpected provider error");
      recordFailure(endpoint, serviceError);
      lastError = serviceError;
      if (index > 0 || !serviceError.fallbackEligible || attempts.length < 2)
        break;
    }
  }

  throw (
    lastError ??
    makeError(UNAVAILABLE_MESSAGE, 503, "no provider endpoint available")
  );
}

async function acquireConcurrencySlot(): Promise<void> {
  if (activeRequests < maxConcurrency()) {
    activeRequests += 1;
    return;
  }
  await new Promise<void>((resolve) => concurrencyWaiters.push(resolve));
}

function releaseConcurrencySlot(): void {
  const next = concurrencyWaiters.shift();
  if (next) next();
  else activeRequests = Math.max(0, activeRequests - 1);
}

export async function getNearbyServices(
  input: NearbyServicesQuery,
): Promise<NearbyServicesData> {
  const key = cacheKey(input);
  const cached = getCached(key);
  if (cached) return cached;

  const timeoutCooldownUntil = timedOutQueries.get(key);
  if (timeoutCooldownUntil && timeoutCooldownUntil > Date.now()) {
    throw makeError(TIMEOUT_MESSAGE, 504, "identical query timeout cooldown", {
      retryAfterSeconds: Math.ceil((timeoutCooldownUntil - Date.now()) / 1000),
    });
  }

  if (timeoutCooldownUntil) timedOutQueries.delete(key);

  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = (async () => {
    await acquireConcurrencySlot();
    try {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () =>
            reject(
              makeError(
                TIMEOUT_MESSAGE,
                504,
                "nearby services operation deadline exceeded",
                { fallbackEligible: false },
              ),
            ),
          totalTimeoutMs(),
        );
      });
      const data = await Promise.race([queryOverpass(input), deadline]).finally(
        () => {
          if (timeout) clearTimeout(timeout);
        },
      );
      putCache(key, data);
      return data;
    } catch (error) {
      if (
        error instanceof Error &&
        "statusCode" in error &&
        error.statusCode === 504
      ) {
        if (timedOutQueries.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = timedOutQueries.keys().next().value;
          if (oldestKey) timedOutQueries.delete(oldestKey);
        }
        timedOutQueries.set(key, Date.now() + QUERY_TIMEOUT_COOLDOWN_MS);
      }
      throw error;
    } finally {
      releaseConcurrencySlot();
    }
  })().finally(() => inFlight.delete(key));

  inFlight.set(key, request);
  return request;
}

export function clearNearbyServicesCacheForTests(): void {
  cache.clear();
  inFlight.clear();
  timedOutQueries.clear();
  endpointHealth.clear();
}
