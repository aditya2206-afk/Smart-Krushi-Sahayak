import type { Request, Response } from "express";
import { z } from "zod";
import {
  getWeatherForecast,
  searchLocations,
} from "../services/weatherService.js";
import { getNearbyServices } from "../services/nearbyServicesService.js";
import {
  weatherForecastQuerySchema,
  locationSearchQuerySchema,
} from "../validators/weatherValidator.js";
import { nearbyServicesQuerySchema } from "../validators/nearbyServicesValidator.js";

/**
 * Weather controller.
 * Endpoints are public (no auth) because Open-Meteo weather data is public
 * information and should be accessible to any farmer without logging in.
 */

function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({ success: false, message });
}

/**
 * GET /api/weather/forecast?lat=&lon=&days=
 */
export async function getForecast(req: Request, res: Response): Promise<void> {
  const parsed = weatherForecastQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    sendError(res, 400, first?.message ?? "Invalid forecast parameters.");
    return;
  }

  const { lat, lon, days } = parsed.data;

  try {
    const forecast = await getWeatherForecast({ lat, lon, days });
    res.json({
      success: true,
      data: forecast,
    });
  } catch (error: unknown) {
    console.error("Weather forecast error:", error);
    if (error instanceof Error) {
      const status = (error as { statusCode?: number }).statusCode ?? 502;
      sendError(res, status, error.message || "Failed to load weather forecast.");
      return;
    }
    sendError(res, 502, "Failed to load weather forecast.");
  }
}

/**
 * GET /api/locations/search?q=
 */
export async function searchLocation(req: Request, res: Response): Promise<void> {
  const parsed = locationSearchQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    sendError(res, 400, first?.message ?? "A search query is required.");
    return;
  }

  const { q } = parsed.data;

  try {
    const results = await searchLocations(q);
    res.json({
      success: true,
      data: results,
      count: results.length,
    });
  } catch (error: unknown) {
    console.error("Location search error:", error);
    if (error instanceof Error) {
      const status = (error as { statusCode?: number }).statusCode ?? 502;
      sendError(res, status, error.message || "Failed to search locations.");
      return;
    }
    sendError(res, 502, "Failed to search locations.");
  }
}

/**
 * GET /api/locations/nearby-services?lat=&lon=&radiusKm=&category=
 */
export async function nearbyServices(
  req: Request,
  res: Response,
): Promise<void> {
  const parsed = nearbyServicesQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    sendError(
      res,
      400,
      parsed.error.issues[0]?.message ?? "Invalid nearby service parameters.",
    );
    return;
  }

  try {
    const result = await getNearbyServices(parsed.data);
    res.json({
      success: true,
      data: result.data,
      source: "OpenStreetMap",
      attribution: "© OpenStreetMap contributors",
      fetchedAt: result.fetchedAt,
      dataTimestamp: result.dataTimestamp,
    });
  } catch (error: unknown) {
    const serviceError =
      error instanceof Error
        ? (error as Error & { statusCode?: number; retryAfterSeconds?: number })
        : null;
    const status = serviceError?.statusCode ?? 503;
    if (serviceError?.retryAfterSeconds) {
      res.setHeader("Retry-After", String(serviceError.retryAfterSeconds));
    }
    const message =
      status === 429
        ? "The map data provider is receiving too many requests. Please wait before searching again."
        : status === 504
          ? "This search took too long. Try a smaller radius or a specific service category."
          : status === 503 || status === 502
            ? "Nearby services are temporarily unavailable. Please try again later."
            : (serviceError?.message ??
              "Nearby services are temporarily unavailable. Please try again later.");
    sendError(res, status, message);
  }
}
