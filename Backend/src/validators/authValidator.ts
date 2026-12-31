import { z } from "zod";

// Roles allowed through the PUBLIC JSON registration endpoint.
// OFFICER must use POST /api/auth/register-officer (multipart + documents).
// ADMIN must never be self-registrable.
export const publicRoles = ["FARMER", "SELLER", "BUYER"] as const;
const mobileField = z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number");
const pincodeField = z.string().trim().regex(/^\d{6}$/, "Pincode must be exactly 6 digits");
const requiredText = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} is required`).max(max);

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().toLowerCase().email("Invalid email address").max(255),
  password: z.string().min(8, "Password must be at least 8 characters long").max(64),
  role: z.enum(publicRoles, {
    error: "Role must be one of: FARMER, SELLER, BUYER",
  }),
  farmerProfile: z
    .object({
      phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number"),
      village: z.string().trim().min(1, "Village is required").max(120),
      district: z.string().trim().min(1, "District is required").max(120),
      state: z.string().trim().min(1, "State is required").max(120),
      preferredLanguage: z.enum(["English", "Marathi", "Hindi"]),
      farmSize: z
        .string()
        .trim()
        .regex(/^\d+(?:\.\d{1,2})? (?:Acres|Hectares)$/, "Enter a valid farm size and unit")
        .refine(
          (value) => Number.parseFloat(value) > 0 && Number.parseFloat(value) <= 100000,
          "Farm size must be greater than zero and no more than 100,000",
        ),
      mainCrops: z.array(z.string().trim().min(1).max(60)).min(1, "Enter at least one main crop").max(30),
    })
    .strict()
    .optional(),
  sellerProfile: z
    .object({
      phone: mobileField,
      businessName: requiredText("Shop / Business Name", 120),
      state: z.literal("Maharashtra", { error: "State must be Maharashtra" }),
      district: requiredText("District"),
      taluka: requiredText("Taluka"),
      village: requiredText("Village"),
      pincode: pincodeField,
      address: requiredText("Complete Address", 300),
      productCategories: z
        .array(z.enum(["VEGETABLE", "FRUIT", "GRAIN", "PULSE", "COMMERCIAL_CROP", "OTHER"]))
        .min(1, "Select at least one product category")
        .max(6),
    })
    .strict()
    .optional(),
  buyerProfile: z
    .object({
      phone: mobileField,
      state: z.literal("Maharashtra", { error: "State must be Maharashtra" }),
      district: requiredText("District"),
      taluka: requiredText("Taluka"),
      village: requiredText("Village"),
      pincode: pincodeField,
      address: requiredText("Complete Address", 300),
    })
    .strict()
    .optional(),
}).superRefine((input, ctx) => {
  if (input.role === "FARMER" && !input.farmerProfile) {
    ctx.addIssue({
      code: "custom",
      path: ["farmerProfile"],
      message: "Farmer information is required",
    });
  }
  if (input.role === "SELLER" && !input.sellerProfile) {
    ctx.addIssue({ code: "custom", path: ["sellerProfile"], message: "Seller information is required" });
  }
  if (input.role === "BUYER" && !input.buyerProfile) {
    ctx.addIssue({ code: "custom", path: ["buyerProfile"], message: "Buyer information is required" });
  }
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const googleAuthSchema = z.object({
  credential: z.string().trim().min(1, "Google credential is required"),
  role: z.enum(publicRoles).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
