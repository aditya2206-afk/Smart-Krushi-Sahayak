import { Router } from "express";
import { getForecast, searchLocation } from "../controllers/weatherController.js";

const router = Router();

// Public endpoints: Open-Meteo weather data is public information and should
// be accessible to any farmer without requiring authentication.
router.get("/weather/forecast", getForecast);
router.get("/locations/search", searchLocation);

export default router;