import { z } from "zod";

/**
 * Validation schemas for the Weather API.
 * Open-Meteo is a public, key-free service; these endpoints are intentionally
 * unauthenticated so any farmer can check the forecast without logging in.
 */

export const weatherForecastQuerySchema = z.object({
  lat: z
    .string()
    .trim()
    .refine(
      (val) => {
        const n = Number(val);
        return !Number.isNaN(n) && n >= -90 && n <= 90;
      },
      { message: "Latitude must be a number between -90 and 90" },
    )
    .transform((val) => Number(val)),
  lon: z
    .string()
    .trim()
    .refine(
      (val) => {
        const n = Number(val);
        return !Number.isNaN(n) && n >= -180 && n <= 180;
      },
      { message: "Longitude must be a number between -180 and 180" },
    )
    .transform((val) => Number(val)),
  days: z
    .string()
    .trim()
    .optional()
    .default("7")
    .refine(
      (val) => {
        const n = Number(val);
        return !Number.isNaN(n) && Number.isInteger(n) && n >= 1 && n <= 7;
      },
      { message: "Days must be an integer between 1 and 7" },
    )
    .transform((val) => Number(val)),
});

export type WeatherForecastQuery = z.infer<typeof weatherForecastQuerySchema>;

export const locationSearchQuerySchema = z.object({
  q: z.string().trim().min(1, "Search query is required"),
});

export type LocationSearchQuery = z.infer<typeof locationSearchQuerySchema>;

export const locationReverseQuerySchema = z.object({
  lat: weatherForecastQuerySchema.shape.lat,
  lon: weatherForecastQuerySchema.shape.lon,
});

export type LocationReverseQuery = z.infer<typeof locationReverseQuerySchema>;
