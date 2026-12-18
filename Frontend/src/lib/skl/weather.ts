import { API_BASE_URL, authFetch } from "./auth";

/**
 * Weather API client for Smart Krushi Sahayak.
 *
 * Calls the backend weather endpoints (which proxy Open-Meteo):
 *   GET /api/weather/forecast?lat=&lon=&days=
 *   GET /api/locations/search?q=
 *
 * Reuses the existing authFetch helper so the bearer token is attached
 * automatically when a session exists. Endpoints are public on the backend,
 * but authFetch is reused for consistency with the rest of the platform.
 */

export const WEATHER_ATTRIBUTION = {
  provider: "Open-Meteo",
  url: "https://open-meteo.com/",
  label: "Weather data by Open-Meteo",
} as const;

/**
 * WMO weather code -> human-readable description.
 * Mirrors the backend mapping so the frontend can display readable
 * descriptions without exposing raw codes to farmers.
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
 * Weather icon name (lucide-react) for a given WMO code and day/night flag.
 */
export function weatherIconFor(code: number | null, isDay: number | null): string {
  const c = code ?? -1;
  const day = isDay === 1;

  switch (c) {
    case 0:
      return day ? "Sun" : "Moon";
    case 1:
      return day ? "CloudSun" : "CloudMoon";
    case 2:
      return day ? "CloudSun" : "CloudMoon";
    case 3:
      return "Cloud";
    case 45:
    case 48:
      return "Wind";
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return "CloudDrizzle";
    case 61:
    case 63:
    case 65:
    case 66:
    case 67:
      return "CloudRain";
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
      return "CloudSnow";
    case 80:
    case 81:
    case 82:
      return "CloudRain";
    case 95:
    case 96:
    case 99:
      return "CloudLightning";
    default:
      return day ? "Sun" : "Moon";
  }
}

/* ---------------------------------------------------------------- */
/* Types                                                            */
/* ---------------------------------------------------------------- */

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

/* ---------------------------------------------------------------- */
/* API functions                                                    */
/* ---------------------------------------------------------------- */

async function parseJson<T>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    return null as unknown as T;
  }
}

interface BackendForecastEnvelope {
  success: boolean;
  data?: WeatherForecastResult;
  message?: string;
}

interface BackendLocationEnvelope {
  success: boolean;
  data?: GeocodingResult[];
  count?: number;
  message?: string;
}

interface BackendReverseLocationEnvelope {
  success: boolean;
  data?: GeocodingResult | null;
  message?: string;
}

/**
 * Fetch the weather forecast for a location.
 */
export async function getWeatherForecast(
  latitude: number,
  longitude: number,
  days = 7,
): Promise<WeatherForecastResult> {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
    days: String(days),
  });
  const res = await authFetch(`${API_BASE_URL}/api/weather/forecast?${params}`, {
    method: "GET",
  });

  const body = (await parseJson<BackendForecastEnvelope>(res)) as BackendForecastEnvelope;
  if (!res.ok || !body?.data) {
    const msg = (body as { message?: string })?.message || "Failed to load weather forecast.";
    throw new Error(msg);
  }
  return body.data;
}

/**
 * Search locations by name query using the Open-Meteo geocoding API.
 */
export async function searchWeatherLocations(
  query: string,
): Promise<GeocodingResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const params = new URLSearchParams({ q: trimmed });
  const res = await authFetch(`${API_BASE_URL}/api/locations/search?${params}`, {
    method: "GET",
  });

  const body = (await parseJson<BackendLocationEnvelope>(res)) as BackendLocationEnvelope;
  if (!res.ok) {
    const msg = body?.message || "Failed to search locations.";
    throw new Error(msg);
  }
  return body?.data ?? [];
}

export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number,
): Promise<GeocodingResult | null> {
  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
  });
  const res = await authFetch(`${API_BASE_URL}/api/locations/reverse?${params}`, {
    method: "GET",
  });
  const body = (await parseJson<BackendReverseLocationEnvelope>(res)) as BackendReverseLocationEnvelope;
  if (!res.ok || body?.success !== true) {
    throw new Error(body?.message || "Failed to resolve the current location.");
  }
  return body.data ?? null;
}

/**
 * Format a temperature value for display.
 */
export function formatTemp(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value)}°C`;
}

/**
 * Format a wind speed value for display.
 */
export function formatWind(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value)} km/h`;
}

/**
 * Format a precipitation value for display.
 */
export function formatPrecip(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${value.toFixed(1)} mm`;
}

/**
 * Format a percentage value for display.
 */
export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value)}%`;
}

/**
 * Format an ISO time/date string to a short readable form.
 */
export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return iso;
  }
}

/**
 * Format an ISO date string to a short day name.
 */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
  } catch {
    return iso;
  }
}