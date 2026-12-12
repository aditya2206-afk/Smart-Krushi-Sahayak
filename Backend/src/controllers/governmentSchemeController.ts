import type { Response } from "express";
import { z } from "zod";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { AppError } from "../services/authService.js";
import {
  createAdminScheme,
  deleteAdminScheme,
  findEligibleSchemes,
  getPublicScheme,
  listAdminSchemes,
  listPublicSchemes,
  listSavedSchemes,
  listSchemeCategories,
  removeSavedScheme,
  saveScheme,
  setSchemePublished,
  updateAdminScheme,
  verifyAdminScheme,
} from "../services/governmentSchemeService.js";
import { schemeFilterSchema, schemePayloadSchema, schemeUpdateSchema } from "../validators/governmentSchemeValidator.js";

function zodMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Validation failed";
}

function handleError(res: Response, error: unknown): void {
  if (error instanceof AppError) {
    res.status(error.statusCode).json({ success: false, message: error.message });
    return;
  }
  console.error("Government scheme error:", error);
  res.status(500).json({ success: false, message: "Internal server error" });
}

function parseId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function getSchemes(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parsed = schemeFilterSchema.safeParse({
      search: req.query["search"],
      level: req.query["level"],
      category: req.query["category"],
      status: req.query["status"],
      page: req.query["page"],
      limit: req.query["limit"],
    });
    if (!parsed.success) {
      res.status(400).json({ success: false, message: zodMessage(parsed.error) });
      return;
    }
    const result = await listPublicSchemes(parsed.data);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getScheme(req: AuthRequest, res: Response): Promise<void> {
  try {
    const slug = String(req.params["slug"] ?? "");
    const scheme = await getPublicScheme(slug);
    res.status(200).json({ success: true, scheme });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getCategories(_req: AuthRequest, res: Response): Promise<void> {
  try {
    res.status(200).json({ success: true, categories: await listSchemeCategories() });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getFilters(_req: AuthRequest, res: Response): Promise<void> {
  res.status(200).json({
    success: true,
    levels: ["CENTRAL", "MAHARASHTRA", "OTHER"],
    applicationStatuses: ["OPEN", "CLOSED", "UPCOMING", "NOT_CONFIRMED"],
  });
}

export async function getEligible(req: AuthRequest, res: Response): Promise<void> {
  try {
    const cropsRaw = req.query["crops"];
    const crops = typeof cropsRaw === "string"
      ? cropsRaw.split(",").map((crop) => crop.trim()).filter(Boolean)
      : undefined;
    const landholdingRaw = req.query["landholding"];
    const landholding = typeof landholdingRaw === "string" && landholdingRaw.trim()
      ? Number(landholdingRaw)
      : undefined;
    const result = await findEligibleSchemes({
      district: typeof req.query["district"] === "string" ? req.query["district"] : undefined,
      taluka: typeof req.query["taluka"] === "string" ? req.query["taluka"] : undefined,
      village: typeof req.query["village"] === "string" ? req.query["village"] : undefined,
      landholding,
      crops,
      irrigation: typeof req.query["irrigation"] === "string" ? req.query["irrigation"] : undefined,
      farmerType: typeof req.query["farmerType"] === "string" ? req.query["farmerType"] : undefined,
      socialCategory: typeof req.query["socialCategory"] === "string" ? req.query["socialCategory"] : undefined,
    });
    res.status(200).json({ success: true, results: result });
  } catch (error) {
    handleError(res, error);
  }
}

export async function getSaved(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    res.status(200).json({ success: true, schemes: await listSavedSchemes(req.user.userId) });
  } catch (error) {
    handleError(res, error);
  }
}

export async function postSaved(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    const schemeId = parseId(req.params["id"]);
    if (!schemeId) throw new AppError("Invalid scheme id", 400);
    const scheme = await saveScheme(req.user.userId, schemeId);
    res.status(200).json({ success: true, scheme });
  } catch (error) {
    handleError(res, error);
  }
}

export async function deleteSaved(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    const schemeId = parseId(req.params["id"]);
    if (!schemeId) throw new AppError("Invalid scheme id", 400);
    const result = await removeSavedScheme(req.user.userId, schemeId);
    res.status(200).json({ success: true, ...result });
  } catch (error) {
    handleError(res, error);
  }
}

export async function adminGetSchemes(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parsed = schemeFilterSchema.safeParse({
      search: req.query["search"],
      level: req.query["level"],
      category: req.query["category"],
      status: req.query["status"],
      verification: req.query["verification"],
      published: req.query["published"],
      missingApplicationLink: req.query["missingApplicationLink"],
      page: req.query["page"],
      limit: req.query["limit"],
    });
    if (!parsed.success) {
      res.status(400).json({ success: false, message: zodMessage(parsed.error) });
      return;
    }
    res.status(200).json({ success: true, ...(await listAdminSchemes(parsed.data)) });
  } catch (error) {
    handleError(res, error);
  }
}

export async function adminCreateScheme(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    const parsed = schemePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: zodMessage(parsed.error) });
      return;
    }
    const scheme = await createAdminScheme(parsed.data, req.user.userId);
    res.status(201).json({ success: true, scheme });
  } catch (error) {
    handleError(res, error);
  }
}

export async function adminUpdateScheme(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    const id = parseId(req.params["id"]);
    if (!id) throw new AppError("Invalid scheme id", 400);
    const parsed = schemeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ success: false, message: zodMessage(parsed.error) });
      return;
    }
    const scheme = await updateAdminScheme(id, parsed.data, req.user.userId);
    res.status(200).json({ success: true, scheme });
  } catch (error) {
    handleError(res, error);
  }
}

export async function adminDeleteScheme(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = parseId(req.params["id"]);
    if (!id) throw new AppError("Invalid scheme id", 400);
    res.status(200).json({ success: true, ...(await deleteAdminScheme(id)) });
  } catch (error) {
    handleError(res, error);
  }
}

export async function adminPublishScheme(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    const id = parseId(req.params["id"]);
    if (!id) throw new AppError("Invalid scheme id", 400);
    const parsed = z.object({ isPublished: z.boolean() }).strict().safeParse(req.body);
    if (!parsed.success) throw new AppError(zodMessage(parsed.error), 400);
    const scheme = await setSchemePublished(id, parsed.data.isPublished, req.user.userId);
    res.status(200).json({ success: true, scheme });
  } catch (error) {
    handleError(res, error);
  }
}

export async function adminVerifyScheme(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) throw new AppError("Authentication required", 401);
    const id = parseId(req.params["id"]);
    if (!id) throw new AppError("Invalid scheme id", 400);
    const parsed = z.object({
      verificationStatus: z.enum(["VERIFIED", "NEEDS_REVIEW", "UNVERIFIED"]),
    }).strict().safeParse(req.body);
    if (!parsed.success) throw new AppError(zodMessage(parsed.error), 400);
    const scheme = await verifyAdminScheme(id, parsed.data.verificationStatus, req.user.userId);
    res.status(200).json({ success: true, scheme });
  } catch (error) {
    handleError(res, error);
  }
}
