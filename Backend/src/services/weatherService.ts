import type { WeatherForecastQuery } from "../validators/weatherValidator.js";

/**
 * Weather service backed by the public Open-Meteo APIs.
 *
 * - Forecast: https://api.open-meteo.com/v1/forecast
 * - Geocoding: https://geocoding-api.open-meteo.com/v1/search
 *
 * No API key is required for non-commercial use.
 * Uses native `fetch` only (no extra packages).
 * Results are cached in-memory for ~10 minutes, keyed by coordinates + days.
 * Never fabricates weather data; propagates upstream/network errors honestly.
 */

const FORECAST_BASE = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_BASE = "https://geocoding-api.open-meteo.com/v1/search";

// ~10 minute cache TTL.
const CACHE_TTL_MS = 10 * 60 * 1000;

// Request timeout: 8-10 seconds.
const REQUEST_TIMEOUT_MS = 9000;

interface CacheEntry {
  data: unknown;
  timestamp: number;
}

const cache = new Map<string, CacheEntry>();

function cacheKey(lat: number, lon: number, days: number): string {
  return `${lat.toFixed(4)}:${lon.toFixed(4)}:${days}`;
}

function getFromCache(key: string): unknown | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key: string, data: unknown): void {
  cache.set(key, { data, timestamp: Date.now() });
}

/**
 * Fetch JSON with a built-in timeout. Aborts the request if it exceeds
 * REQUEST_TIMEOUT_MS and throws a descriptive error.
 */
async function fetchWithTimeout(
  url: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
  init: RequestInit = {},
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Normalised current weather shape returned by the service.
 */
export interface CurrentWeather {
  time: string;
  temperatureC: number | null;
  feelsLikeC: number | null;
  humidityPercent: number | null;
  windSpeedKmh: number | null;
  windDirectionDegrees: number | null;
  precipitationMm: number | null;
  weatherCode: number | null;
  isDay: number | null;
}

export interface HourlyForecast {
  time: string;
  temperatureC: number | null;
  relativeHumidityPercent: number | null;
  precipitationProbability: number | null;
  precipitationMm: number | null;
  weatherCode: number | null;
  windSpeedKmh: number | null;
}

export interface DailyForecast {
  date: string;
  weatherCode: number | null;
  temperatureMaxC: number | null;
  temperatureMinC: number | null;
  precipitationSumMm: number | null;
  precipitationProbabilityMax: number | null;
  sunrise: string | null;
  sunset: string | null;
}

export interface WeatherLocation {
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface WeatherForecastResult {
  location: WeatherLocation;
  current: CurrentWeather;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
}

export interface GeocodingResult {
  name: string;
  admin1?: string | null;
  admin2?: string | null;
  country: string;
  latitude: number;
  longitude: number;
}

function normalizeLocationName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function isMaharashtraResult(location: GeocodingResult): boolean {
  const country = normalizeLocationName(location.country);
  return (
    normalizeLocationName(location.admin1 ?? "") === "maharashtra" &&
    (country === "india" || country === "ind" || country === "republic of india")
  );
}

/**
 * WMO weather code -> human-readable description (English).
 * Used by the frontend for readable descriptions.
 */
export function weatherCodeDescription(code: number | null): string {
  if (code === null || code === undefined) return "Unknown";
  const map: Record<number, string> = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
  };
  return map[code] ?? "Unknown";
}

/**
 * Fetch the weather forecast from Open-Meteo and normalise it.
 * Results are cached for ~10 minutes keyed by coordinates and forecast days.
 */
export async function getWeatherForecast(
  input: WeatherForecastQuery,
): Promise<WeatherForecastResult> {
  const { lat, lon, days } = input;

  const key = cacheKey(lat, lon, days);
  const cached = getFromCache(key);
  if (cached) return cached as WeatherForecastResult;

  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m",
    hourly:
      "temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,sunrise,sunset",
    forecast_days: String(days),
    timezone: "auto",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
  });

  const url = `${FORECAST_BASE}?${params.toString()}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(url);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      const err = new Error(
        "Weather request timed out. Please try again later.",
      ) as Error & { statusCode?: number };
      err.statusCode = 504;
      throw err;
    }
    const err = new Error(
      "Unable to reach the weather service. Please check your connection.",
    ) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }

  if (!res.ok) {
    const err = new Error(
      `Weather service returned an error (${res.status}).`,
    ) as Error & { statusCode?: number };
    err.statusCode = res.status >= 500 ? 502 : 400;
    throw err;
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    const err = new Error("Invalid response from the weather service.") as Error & {
      statusCode?: number;
    };
    err.statusCode = 502;
    throw err;
  }

  const raw = data as {
    latitude?: number;
    longitude?: number;
    timezone?: string;
    current?: Record<string, unknown>;
    hourly?: Record<string, unknown[]>;
    daily?: Record<string, unknown[]>;
  };

  const current = mapCurrent(raw.current);
  const hourly = mapHourly(raw.hourly);
  const daily = mapDaily(raw.daily);

  const result: WeatherForecastResult = {
    location: {
      latitude: raw.latitude ?? lat,
      longitude: raw.longitude ?? lon,
      timezone: raw.timezone ?? "auto",
    },
    current,
    hourly,
    daily,
  };

  setCache(key, result);
  return result;
}

/**
 * Search locations using the Open-Meteo Geocoding API.
 * Supports Indian villages, towns, cities and districts.
 */
export async function searchLocations(
  query: string,
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const queryParts = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  const name = queryParts[0] ?? trimmed;
  const params = new URLSearchParams({
    name,
    count: "10",
    language: "en",
    format: "json",
  });

  const url = `${GEOCODING_BASE}?${params.toString()}`;

  let res: Response;
  try {
    res = await fetchWithTimeout(url);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      const err = new Error(
        "Location search timed out. Please try again.",
      ) as Error & { statusCode?: number };
      err.statusCode = 504;
      throw err;
    }
    const err = new Error(
      "Unable to reach the location service. Please check your connection.",
    ) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }

  if (!res.ok) {
    const err = new Error(
      `Location service returned an error (${res.status}).`,
    ) as Error & { statusCode?: number };
    err.statusCode = res.status >= 500 ? 502 : 400;
    throw err;
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    const err = new Error("Invalid response from the location service.") as Error & {
      statusCode?: number;
    };
    err.statusCode = 502;
    throw err;
  }

  const raw = data as {
    results?: Array<{
      name: string;
      admin1?: string | null;
      admin2?: string | null;
      country: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const results = (raw.results ?? []).filter((location) =>
    isMaharashtraResult({
      name: location.name,
      admin1: location.admin1 ?? null,
      admin2: location.admin2 ?? null,
      country: location.country,
      latitude: location.latitude,
      longitude: location.longitude,
    }),
  );
  const locations = results.map((r) => ({
    name: r.name,
    admin1: r.admin1 ?? null,
    admin2: r.admin2 ?? null,
    country: r.country,
    latitude: r.latitude,
    longitude: r.longitude,
  }));
  const context = queryParts.slice(1);
  if (context.length === 0) return locations;

  const normalize = (value: string) =>
    value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return locations.filter((location) => {
    const fields = [location.name, location.admin1, location.admin2, location.country]
      .filter((value): value is string => Boolean(value))
      .map(normalize);
    return context.every((part) => fields.some((field) => field.includes(normalize(part))));
  });
}

/**
 * Resolve a GPS coordinate to a human-readable locality using OpenStreetMap.
 */
export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number,
): Promise<GeocodingResult | null> {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "12",
    addressdetails: "1",
  });
  const response = await fetchWithTimeout(
    `https://nominatim.openstreetmap.org/reverse?${params}`,
    REQUEST_TIMEOUT_MS,
    { headers: { "User-Agent": "SmartKrushiSahayak/1.0 (location lookup)" } },
  );

  if (!response.ok) {
    const error = new Error(`Reverse geocoding failed (${response.status}).`) as Error & {
      statusCode?: number;
    };
    error.statusCode = response.status >= 500 ? 502 : response.status;
    throw error;
  }

  let raw: {
    name?: unknown;
    address?: {
      village?: string;
      town?: string;
      city?: string;
      municipality?: string;
      hamlet?: string;
      county?: string;
      state_district?: string;
      state?: string;
      country?: string;
    };
  };
  try {
    raw = (await response.json()) as typeof raw;
  } catch {
    const error = new Error("Invalid response from the reverse geocoding service.") as Error & {
      statusCode?: number;
    };
    error.statusCode = 502;
    throw error;
  }

  const address = raw.address;
  const name =
    (typeof raw.name === "string" && raw.name) ||
    address?.village ||
    address?.town ||
    address?.city ||
    address?.municipality ||
    address?.hamlet ||
    address?.county;
  if (!name || !address?.country) return null;

  const result = {
    name,
    admin1: address.state ?? null,
    admin2: address.state_district ?? address.county ?? null,
    country: address.country,
    latitude,
    longitude,
  };
  if (!isMaharashtraResult(result)) {
    const error = new Error(
      "The detected location is outside Maharashtra, India.",
    ) as Error & { statusCode?: number };
    error.statusCode = 422;
    throw error;
  }
  return result;
}

/** Clear the in-memory cache (mostly useful in tests). */
export function clearWeatherCache(): void {
  cache.clear();
}

function mapCurrent(raw: Record<string, unknown> | undefined): CurrentWeather {
  return {
    time: asString(raw?.time),
    temperatureC: asNumber(raw?.temperature_2m),
    feelsLikeC: asNumber(raw?.apparent_temperature),
    humidityPercent: asNumber(raw?.relative_humidity_2m),
    windSpeedKmh: asNumber(raw?.wind_speed_10m),
    windDirectionDegrees: asNumber(raw?.wind_direction_10m),
    precipitationMm: asNumber(raw?.precipitation),
    weatherCode: asNumber(raw?.weather_code),
    isDay: asNumber(raw?.is_day),
  };
}

function mapHourly(raw: Record<string, unknown[]> | undefined): HourlyForecast[] {
  const times: string[] = (raw?.time ?? []) as string[];
  const get = (key: string, index: number): number | null =>
    asNumber(raw?.[key]?.[index]);

  const rows: HourlyForecast[] = [];
  for (let i = 0; i < times.length; i++) {
    rows.push({
      time: times[i],
      temperatureC: get("temperature_2m", i),
      relativeHumidityPercent: get("relative_humidity_2m", i),
      precipitationProbability: get("precipitation_probability", i),
      precipitationMm: get("precipitation", i),
      weatherCode: get("weather_code", i),
      windSpeedKmh: get("wind_speed_10m", i),
    });
  }
  return rows;
}

function mapDaily(raw: Record<string, unknown[]> | undefined): DailyForecast[] {
  const times: string[] = (raw?.time ?? []) as string[];
  const get = (key: string, index: number): number | null =>
    asNumber(raw?.[key]?.[index]);

  const rows: DailyForecast[] = [];
  for (let i = 0; i < times.length; i++) {
    rows.push({
      date: times[i],
      weatherCode: get("weather_code", i),
      temperatureMaxC: get("temperature_2m_max", i),
      temperatureMinC: get("temperature_2m_min", i),
      precipitationSumMm: get("precipitation_sum", i),
      precipitationProbabilityMax: get("precipitation_probability_max", i),
      sunrise: asString(raw?.sunrise?.[i]) ?? null,
      sunset: asString(raw?.sunset?.[i]) ?? null,
    });
  }
  return rows;
}

function asNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asString(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}