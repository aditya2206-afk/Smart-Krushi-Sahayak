import { z } from "zod";

export const nearbyServicesCategories = [
  "all",
  "agricultural_market",
  "veterinary",
  "farm_machinery",
  "warehouse",
  "fuel",
  "bank_atm",
  "soil_testing_agriculture_office",
  "irrigation_water",
  "pesticide_shops",
  "fertilizer_shops",
  "seed_shops",
  "agricultural_input_shops",
  "agricultural_tools_machinery_parts",
] as const;

export const nearbyServicesQuerySchema = z.object({
  lat: z
    .string()
    .trim()
    .min(1, "Latitude must be a number between -90 and 90")
    .refine((value) => {
      const number = Number(value);
      return Number.isFinite(number) && number >= -90 && number <= 90;
    }, "Latitude must be a number between -90 and 90")
    .transform(Number),
  lon: z
    .string()
    .trim()
    .min(1, "Longitude must be a number between -180 and 180")
    .refine((value) => {
      const number = Number(value);
      return Number.isFinite(number) && number >= -180 && number <= 180;
    }, "Longitude must be a number between -180 and 180")
    .transform(Number),
  radiusKm: z
    .string()
    .trim()
    .refine((value) => {
      const number = Number(value);
      return Number.isFinite(number) && number >= 1 && number <= 25;
    }, "Radius must be between 1 and 25 km")
    .transform(Number),
  category: z.enum(nearbyServicesCategories).default("all"),
});

export type NearbyServicesQuery = z.infer<typeof nearbyServicesQuerySchema>;
export type NearbyServiceCategory = (typeof nearbyServicesCategories)[number];
