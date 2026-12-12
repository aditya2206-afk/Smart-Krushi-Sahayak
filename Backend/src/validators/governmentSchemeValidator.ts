import { z } from "zod";

export const governmentLevels = ["CENTRAL", "MAHARASHTRA", "OTHER"] as const;
export const schemeApplicationMethods = [
  "ONLINE",
  "OFFLINE",
  "THROUGH_DEPARTMENT",
  "THROUGH_PORTAL",
] as const;
export const schemeApplicationStatuses = ["OPEN", "CLOSED", "UPCOMING", "NOT_CONFIRMED"] as const;
export const schemeVerificationStatuses = ["VERIFIED", "NEEDS_REVIEW", "UNVERIFIED"] as const;

const httpsUrl = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .refine((value) => value.startsWith("https://"), "Only HTTPS URLs are accepted")
  .refine((value) => !value.includes("@"), "Credentials are not allowed in URLs");

const dateField = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
  .nullable()
  .optional();

const stringArray = z.array(z.string().trim().min(1).max(300)).max(100).default([]);

export const schemePayloadSchema = z.object({
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must use lowercase letters, numbers and hyphens").max(160).optional(),
  name: z.string().trim().min(3).max(240),
  officialName: z.string().trim().max(240).nullable().optional(),
  shortDescription: z.string().trim().min(10).max(1000),
  fullDescription: z.string().trim().min(10).max(10000),
  governmentLevel: z.enum(governmentLevels),
  departmentName: z.string().trim().min(2).max(240),
  categories: stringArray,
  benefits: stringArray,
  eligibility: stringArray,
  requiredDocuments: stringArray,
  applicationSteps: stringArray,
  eligibleStates: stringArray,
  eligibleDistricts: stringArray,
  eligibleCrops: stringArray,
  farmerCategories: stringArray,
  landholdingRequirements: z.string().trim().max(2000).nullable().optional(),
  applicationMethod: z.enum(schemeApplicationMethods),
  applicationUrl: httpsUrl.nullable().optional(),
  informationUrl: httpsUrl,
  portalName: z.string().trim().max(240).nullable().optional(),
  applicationStatus: z.enum(schemeApplicationStatuses),
  applicationStartDate: dateField,
  applicationEndDate: dateField,
  lastVerifiedAt: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  sourceName: z.string().trim().min(2).max(240),
  sourceUrl: httpsUrl,
  verificationStatus: z.enum(schemeVerificationStatuses),
  isPublished: z.boolean().default(false),
  nameTranslations: z.record(z.string(), z.string()).optional(),
  descriptionTranslations: z.record(z.string(), z.string()).optional(),
  benefitsTranslations: z.record(z.string(), z.array(z.string())).optional(),
  eligibilityTranslations: z.record(z.string(), z.array(z.string())).optional(),
  applicationStepsTranslations: z.record(z.string(), z.array(z.string())).optional(),
}).strict();

export const schemeUpdateSchema = schemePayloadSchema.partial();

export const schemeFilterSchema = z.object({
  search: z.string().trim().min(1).max(160).optional(),
  level: z.enum(governmentLevels).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  status: z.enum(schemeApplicationStatuses).optional(),
  verification: z.enum(schemeVerificationStatuses).optional(),
  published: z.enum(["true", "false"]).optional(),
  missingApplicationLink: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

export type SchemePayload = z.infer<typeof schemePayloadSchema>;
