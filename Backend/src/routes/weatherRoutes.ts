import { Router, type Request, type Response } from "express";
import {
  getForecast,
  nearbyServices,
  reverseSearchLocation,
  searchLocation,
} from "../controllers/weatherController.js";

const router = Router();
const rateBuckets = new Map<string, { startedAt: number; count: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 20;

function nearbyServicesRateLimit(
  req: Request,
  res: Response,
  next: () => void,
): void {
  const now = Date.now();
  const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
  let bucket = rateBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= RATE_WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;

  if (rateBuckets.size > 1000) {
    for (const [ip, entry] of rateBuckets) {
      if (now - entry.startedAt >= RATE_WINDOW_MS) rateBuckets.delete(ip);
    }
  }
  if (bucket.count > RATE_LIMIT) {
    res.setHeader(
      "Retry-After",
      String(Math.ceil((RATE_WINDOW_MS - (now - bucket.startedAt)) / 1000)),
    );
    res.status(429).json({
      success: false,
      message: "Too many nearby service searches. Please wait a moment.",
    });
    return;
  }
  next();
}

// Public endpoints: Open-Meteo weather data is public information and should
// be accessible to any farmer without requiring authentication.
router.get("/weather/forecast", getForecast);
router.get("/locations/search", searchLocation);
router.get("/locations/reverse", reverseSearchLocation);
router.get(
  "/locations/nearby-services",
  nearbyServicesRateLimit,
  nearbyServices,
);

export default router;
