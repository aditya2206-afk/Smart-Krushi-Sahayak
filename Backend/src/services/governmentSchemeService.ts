import { prisma } from "../lib/prisma.js";
import { AppError } from "./authService.js";
import type { SchemePayload } from "../validators/governmentSchemeValidator.js";

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 160);
}

function cleanSchemePayload(payload: Partial<SchemePayload>, modifiedById?: number) {
  const data: Record<string, unknown> = { ...payload };
  for (const key of ["applicationStartDate", "applicationEndDate", "lastVerifiedAt"] as const) {
    if (typeof data[key] === "string") data[key] = new Date(`${data[key]}T00:00:00.000Z`);
  }
  if (typeof payload.lastVerifiedAt === "string") data.lastVerifiedAt = new Date(`${payload.lastVerifiedAt}T00:00:00.000Z`);
  if (modifiedById) data.lastModifiedById = modifiedById;
  return data;
}

export async function listPublicSchemes(filters: {
  search?: string;
  level?: string;
  category?: string;
  status?: string;
  page: number;
  limit: number;
}) {
  const where: Record<string, unknown> = {
    isPublished: true,
    verificationStatus: { not: "UNVERIFIED" },
  };
  if (filters.level) where.governmentLevel = filters.level;
  if (filters.status) where.applicationStatus = filters.status;
  if (filters.category) where.categories = { has: filters.category };
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { officialName: { contains: filters.search, mode: "insensitive" } },
      { shortDescription: { contains: filters.search, mode: "insensitive" } },
      { categories: { hasSome: [filters.search] } },
      { benefits: { hasSome: [filters.search] } },
    ];
  }
  const [schemes, total] = await Promise.all([
    prisma.governmentScheme.findMany({
      where,
      orderBy: [{ verificationStatus: "asc" }, { name: "asc" }],
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
    prisma.governmentScheme.count({ where }),
  ]);
  return { schemes, pagination: { page: filters.page, limit: filters.limit, total, pages: Math.ceil(total / filters.limit) } };
}

export async function getPublicScheme(slug: string) {
  const scheme = await prisma.governmentScheme.findFirst({
    where: { slug, isPublished: true, verificationStatus: { not: "UNVERIFIED" } },
  });
  if (!scheme) throw new AppError("Scheme not found", 404);
  return scheme;
}

export async function listSchemeCategories() {
  const schemes = await prisma.governmentScheme.findMany({
    where: { isPublished: true, verificationStatus: { not: "UNVERIFIED" } },
    select: { categories: true },
  });
  return [...new Set(schemes.flatMap((scheme) => scheme.categories))].sort();
}

export async function findEligibleSchemes(filters: {
  district?: string;
  taluka?: string;
  village?: string;
  landholding?: number;
  crops?: string[];
  irrigation?: string;
  farmerType?: string;
  socialCategory?: string;
}) {
  const schemes = await prisma.governmentScheme.findMany({
    where: { isPublished: true, verificationStatus: { not: "UNVERIFIED" } },
  });
  return schemes.map((scheme) => {
    const reasons: string[] = [];
    let status: "POTENTIALLY_ELIGIBLE" | "MORE_INFORMATION_REQUIRED" | "DOES_NOT_APPEAR_TO_MEET_CRITERIA" = "POTENTIALLY_ELIGIBLE";

    if (scheme.eligibleStates.length > 0 && !scheme.eligibleStates.some((state) => state.toLowerCase() === "maharashtra")) {
      status = "DOES_NOT_APPEAR_TO_MEET_CRITERIA";
      reasons.push("The listed state eligibility does not include your location.");
    }
    if (filters.district && scheme.eligibleDistricts.length > 0) {
      if (!scheme.eligibleDistricts.some((district) => district.toLowerCase() === filters.district?.toLowerCase())) {
        status = "DOES_NOT_APPEAR_TO_MEET_CRITERIA";
        reasons.push("The listed district eligibility does not include the selected district.");
      }
    } else if (scheme.eligibleDistricts.length > 0) {
      status = "MORE_INFORMATION_REQUIRED";
      reasons.push("District information is needed.");
    }
    if (filters.crops && filters.crops.length > 0 && scheme.eligibleCrops.length > 0) {
      if (!filters.crops.some((crop) => scheme.eligibleCrops.some((eligible) => eligible.toLowerCase() === crop.toLowerCase()))) {
        status = "DOES_NOT_APPEAR_TO_MEET_CRITERIA";
        reasons.push("The listed crop eligibility does not include a selected crop.");
      }
    } else if (scheme.eligibleCrops.length > 0) {
      status = status === "POTENTIALLY_ELIGIBLE" ? "MORE_INFORMATION_REQUIRED" : status;
      reasons.push("Crop information is needed.");
    }
    if (scheme.eligibility.length === 0) {
      status = "MORE_INFORMATION_REQUIRED";
      reasons.push("Official eligibility details need review.");
    }
    if (scheme.verificationStatus === "NEEDS_REVIEW") {
      status = status === "POTENTIALLY_ELIGIBLE" ? "MORE_INFORMATION_REQUIRED" : status;
      reasons.push("Scheme details still need final official verification.");
    }
    if (reasons.length === 0) reasons.push("Listed general eligibility appears to match the information provided.");
    return { scheme, result: status, reasons };
  });
}

export async function listAdminSchemes(filters: {
  search?: string;
  level?: string;
  category?: string;
  status?: string;
  verification?: string;
  published?: string;
  missingApplicationLink?: string;
  page: number;
  limit: number;
}) {
  const where: Record<string, unknown> = {};
  if (filters.level) where.governmentLevel = filters.level;
  if (filters.status) where.applicationStatus = filters.status;
  if (filters.verification) where.verificationStatus = filters.verification;
  if (filters.category) where.categories = { has: filters.category };
  if (filters.published) where.isPublished = filters.published === "true";
  if (filters.missingApplicationLink === "true") where.applicationUrl = null;
  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search, mode: "insensitive" } },
      { officialName: { contains: filters.search, mode: "insensitive" } },
      { departmentName: { contains: filters.search, mode: "insensitive" } },
    ];
  }
  const [schemes, total] = await Promise.all([
    prisma.governmentScheme.findMany({
      where,
      include: { lastModifiedBy: { select: { id: true, name: true, email: true } } },
      orderBy: { updatedAt: "desc" },
      skip: (filters.page - 1) * filters.limit,
      take: filters.limit,
    }),
    prisma.governmentScheme.count({ where }),
  ]);
  return { schemes, pagination: { page: filters.page, limit: filters.limit, total, pages: Math.ceil(total / filters.limit) } };
}

export async function createAdminScheme(payload: SchemePayload, adminId: number) {
  const slug = payload.slug ?? slugify(payload.name);
  if (!slug) throw new AppError("A valid slug could not be generated", 400);
  const existing = await prisma.governmentScheme.findUnique({ where: { slug } });
  if (existing) throw new AppError("A scheme with this slug already exists", 409);
  return prisma.governmentScheme.create({
    data: cleanSchemePayload({ ...payload, slug }, adminId) as Parameters<typeof prisma.governmentScheme.create>[0]["data"],
  });
}

export async function updateAdminScheme(id: number, payload: Partial<SchemePayload>, adminId: number) {
  const existing = await prisma.governmentScheme.findUnique({ where: { id } });
  if (!existing) throw new AppError("Scheme not found", 404);
  if (payload.slug) {
    const duplicate = await prisma.governmentScheme.findFirst({ where: { slug: payload.slug, NOT: { id } } });
    if (duplicate) throw new AppError("A scheme with this slug already exists", 409);
  }
  return prisma.governmentScheme.update({
    where: { id },
    data: cleanSchemePayload(payload, adminId) as Parameters<typeof prisma.governmentScheme.update>[0]["data"],
  });
}

export async function deleteAdminScheme(id: number) {
  const existing = await prisma.governmentScheme.findUnique({ where: { id } });
  if (!existing) throw new AppError("Scheme not found", 404);
  await prisma.governmentScheme.delete({ where: { id } });
  return { id };
}

export async function setSchemePublished(id: number, isPublished: boolean, adminId: number) {
  const existing = await prisma.governmentScheme.findUnique({ where: { id } });
  if (!existing) throw new AppError("Scheme not found", 404);
  return prisma.governmentScheme.update({
    where: { id },
    data: { isPublished, lastModifiedById: adminId },
  });
}

export async function verifyAdminScheme(id: number, verificationStatus: string, adminId: number) {
  const existing = await prisma.governmentScheme.findUnique({ where: { id } });
  if (!existing) throw new AppError("Scheme not found", 404);
  return prisma.governmentScheme.update({
    where: { id },
    data: { verificationStatus: verificationStatus as "VERIFIED" | "NEEDS_REVIEW" | "UNVERIFIED", lastVerifiedAt: new Date(), lastModifiedById: adminId },
  });
}

export async function saveScheme(userId: number, schemeId: number) {
  const scheme = await prisma.governmentScheme.findFirst({ where: { id: schemeId, isPublished: true } });
  if (!scheme) throw new AppError("Scheme not found", 404);
  await prisma.governmentSchemeSave.upsert({
    where: { schemeId_userId: { schemeId, userId } },
    create: { schemeId, userId },
    update: {},
  });
  return scheme;
}

export async function removeSavedScheme(userId: number, schemeId: number) {
  await prisma.governmentSchemeSave.deleteMany({ where: { schemeId, userId } });
  return { id: schemeId };
}

export async function listSavedSchemes(userId: number) {
  const saves = await prisma.governmentSchemeSave.findMany({
    where: { userId },
    include: { scheme: true },
    orderBy: { createdAt: "desc" },
  });
  return saves.map((save) => save.scheme);
}
