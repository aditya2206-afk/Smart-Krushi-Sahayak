import type { Prisma, QueryPriority, QueryStatus } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "./authService.js";
import type {
  CreateQueryInput,
  OfficerQueryFilterInput,
  RespondToQueryInput,
} from "../validators/queryValidator.js";
import { getUnreadCount } from "./chatService.js";

export const VALID_STATUS_TRANSITIONS: Record<QueryStatus, QueryStatus[]> = {
  PENDING: ["IN_REVIEW"],
  IN_REVIEW: ["ANSWERED"],
  ANSWERED: ["CLOSED"],
  CLOSED: [],
};

const safeFarmerSelect = {
  id: true,
  name: true,
  email: true,
  farmerProfile: { select: { village: true, district: true } },
} satisfies Prisma.UserSelect;

const recommendationSelect = {
  id: true,
  queryId: true,
  officerId: true,
  diagnosis: true,
  recommendation: true,
  fertilizerAdvice: true,
  pesticideAdvice: true,
  additionalNotes: true,
  createdAt: true,
  updatedAt: true,
  officer: { select: { id: true, name: true, email: true } },
} satisfies Prisma.RecommendationSelect;

const queryWithRelations = {
  recommendation: { select: recommendationSelect },
  farmer: { select: safeFarmerSelect },
  mediaAssets: {
    select: {
      id: true,
      mediaType: true,
      purpose: true,
      secureUrl: true,
      publicId: true,
      resourceType: true,
      format: true,
      mimeType: true,
      originalName: true,
      bytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  },
} satisfies Prisma.FarmerQueryInclude;

export type QueryWithRelations = Prisma.FarmerQueryGetPayload<{ include: typeof queryWithRelations }>;

export async function createFarmerQuery(farmerId: number, input: CreateQueryInput) {
  const mediaAssetIds: number[] = input.mediaAssetIds ?? [];

  // Validate that every submitted media asset exists, belongs to the
  // authenticated farmer, and has an appropriate purpose for a query.
  if (mediaAssetIds.length > 0) {
    const assets = await prisma.mediaAsset.findMany({
      where: { id: { in: mediaAssetIds }, userId: farmerId },
      select: { id: true, mediaType: true, purpose: true },
    });

    if (assets.length !== mediaAssetIds.length) {
      throw new AppError(
        "One or more media assets were not found or do not belong to you.",
        400,
      );
    }

    const validPurposes = ["crop-images", "voice-queries"];
    for (const asset of assets) {
      if (!validPurposes.includes(asset.purpose)) {
        throw new AppError(
          `Media asset #${asset.id} has an invalid purpose for a query attachment.`,
          400,
        );
      }
    }
  }

  return prisma.$transaction(async (tx) => {
    const query = await tx.farmerQuery.create({
      data: {
        farmerId,
        title: input.title.trim(),
        cropName: input.cropName.trim(),
        category: input.category.trim(),
        description: input.description.trim(),
        priority: (input.priority ?? "MEDIUM") as QueryPriority,
        mediaAssets: {
          connect: mediaAssetIds.map((id) => ({ id })),
        },
      },
      include: { recommendation: true, mediaAssets: true },
    });
    return query;
  });
}

export async function getMyQueries(farmerId: number) {
  return prisma.farmerQuery.findMany({
    where: { farmerId },
    orderBy: { createdAt: "desc" },
    include: {
      recommendation: { select: recommendationSelect },
      mediaAssets: {
        select: {
          id: true,
          mediaType: true,
          purpose: true,
          secureUrl: true,
          publicId: true,
          resourceType: true,
          format: true,
          mimeType: true,
          originalName: true,
          bytes: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
}

export async function getFarmerDashboardSummary(farmerId: number) {
  const [
    totalQueries,
    statusCounts,
    cropImages,
    audioFiles,
    savedSchemes,
    unreadMessages,
    recentQueries,
  ] = await Promise.all([
    prisma.farmerQuery.count({ where: { farmerId } }),
    prisma.farmerQuery.groupBy({
      by: ["status"],
      where: { farmerId },
      _count: { _all: true },
    }),
    prisma.mediaAsset.count({
      where: { userId: farmerId, purpose: "crop-images", mediaType: "IMAGE" },
    }),
    prisma.mediaAsset.count({
      where: { userId: farmerId, purpose: "voice-queries", mediaType: "AUDIO" },
    }),
    prisma.governmentSchemeSave.count({ where: { userId: farmerId } }),
    getUnreadCount(farmerId),
    prisma.farmerQuery.findMany({
      where: { farmerId },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        title: true,
        cropName: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        mediaAssets: {
          where: { mediaType: "IMAGE" },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { secureUrl: true },
        },
      },
    }),
  ]);

  const byStatus = new Map(
    statusCounts.map((row) => [row.status, row._count._all]),
  );
  return {
    queries: {
      total: totalQueries,
      pending: byStatus.get("PENDING") ?? 0,
      inProgress: byStatus.get("IN_REVIEW") ?? 0,
      answered: byStatus.get("ANSWERED") ?? 0,
      resolved: byStatus.get("CLOSED") ?? 0,
    },
    media: {
      cropImages,
      audioFiles,
    },
    savedSchemes,
    unreadMessages,
    recentQueries,
  };
}

export type FarmerDashboardActivityType =
  | "QUERY_SUBMITTED"
  | "ATTACHMENT_UPLOADED"
  | "OFFICER_REPLIED";

export interface FarmerDashboardActivity {
  id: string;
  type: FarmerDashboardActivityType;
  title: string;
  description: string;
  occurredAt: Date;
  queryId?: number;
}

export async function getFarmerDashboardActivities(
  farmerId: number,
  offset: number,
  limit: number,
) {
  const take = offset + limit;
  const [queries, attachments, replies, queryCount, attachmentCount, replyCount] = await Promise.all([
    prisma.farmerQuery.findMany({
      where: { farmerId },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, title: true, createdAt: true },
    }),
    prisma.mediaAsset.findMany({
      where: { userId: farmerId, farmerQueryId: { not: null } },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        farmerQueryId: true,
        mediaType: true,
        purpose: true,
        createdAt: true,
        farmerQuery: { select: { title: true } },
      },
    }),
    prisma.recommendation.findMany({
      where: { query: { farmerId } },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        createdAt: true,
        queryId: true,
        query: { select: { title: true } },
        officer: { select: { name: true } },
      },
    }),
    prisma.farmerQuery.count({ where: { farmerId } }),
    prisma.mediaAsset.count({
      where: { userId: farmerId, farmerQueryId: { not: null } },
    }),
    prisma.recommendation.count({ where: { query: { farmerId } } }),
  ]);

  const activities: FarmerDashboardActivity[] = [
    ...queries.map((query) => ({
      id: `query:${query.id}`,
      type: "QUERY_SUBMITTED" as const,
      title: "Query submitted",
      description: query.title,
      occurredAt: query.createdAt,
      queryId: query.id,
    })),
    ...attachments.map((asset) => ({
      id: `attachment:${asset.id}`,
      type: "ATTACHMENT_UPLOADED" as const,
      title: asset.mediaType === "AUDIO" ? "Audio attachment uploaded" : "Image attachment uploaded",
      description: asset.farmerQuery?.title ?? asset.purpose,
      occurredAt: asset.createdAt,
      queryId: asset.farmerQueryId ?? undefined,
    })),
    ...replies.map((reply) => ({
      id: `reply:${reply.id}`,
      type: "OFFICER_REPLIED" as const,
      title: "Officer replied",
      description: `${reply.officer.name} replied to ${reply.query.title}`,
      occurredAt: reply.createdAt,
      queryId: reply.queryId,
    })),
  ].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());

  const page = activities.slice(offset, offset + limit);
  return {
    activities: page,
    pagination: {
      page: Math.floor(offset / limit) + 1,
      limit,
      total: queryCount + attachmentCount + replyCount,
      pages: Math.ceil(activities.length / limit),
    },
  };
}

export async function getQueryByIdForFarmer(queryId: number, farmerId: number) {
  const query = await prisma.farmerQuery.findUnique({
    where: { id: queryId },
    include: {
      recommendation: { select: recommendationSelect },
      mediaAssets: {
        select: {
          id: true,
          mediaType: true,
          purpose: true,
          secureUrl: true,
          publicId: true,
          resourceType: true,
          format: true,
          mimeType: true,
          originalName: true,
          bytes: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!query) throw new AppError("Query not found", 404);
  if (query.farmerId !== farmerId) {
    throw new AppError("You do not have permission to access this resource", 403);
  }
  return query;
}

export async function getQueryByIdForStaff(queryId: number) {
  const query = (await prisma.farmerQuery.findUnique({
    where: { id: queryId },
    include: queryWithRelations,
  })) as QueryWithRelations | null;
  if (!query) throw new AppError("Query not found", 404);
  return query;
}

export async function listOfficerQueries(filters: OfficerQueryFilterInput) {
  const where: Prisma.FarmerQueryWhereInput = {};
  if (filters.status) where.status = filters.status as QueryStatus;
  if (filters.priority) where.priority = filters.priority as QueryPriority;
  if (filters.cropName) where.cropName = { contains: filters.cropName, mode: "insensitive" };
  return (await prisma.farmerQuery.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: queryWithRelations,
  })) as QueryWithRelations[];
}

export async function updateQueryStatus(queryId: number, nextStatus: QueryStatus) {
  const query = await prisma.farmerQuery.findUnique({ where: { id: queryId } });
  if (!query) throw new AppError("Query not found", 404);

  if (query.status === nextStatus) return query;

  const allowed = VALID_STATUS_TRANSITIONS[query.status] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      `Invalid status transition from ${query.status} to ${nextStatus}. Allowed: ${allowed.length > 0 ? allowed.join(", ") : "none"}`,
      400,
    );
  }

  return prisma.farmerQuery.update({
    where: { id: queryId },
    data: { status: nextStatus },
    include: { recommendation: { select: recommendationSelect } },
  });
}

function emptyToNull(value: string | undefined): string | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

export async function respondToQuery(queryId: number, officerId: number, input: RespondToQueryInput) {
  const query = await prisma.farmerQuery.findUnique({
    where: { id: queryId },
    include: { recommendation: true },
  });
  if (!query) throw new AppError("Query not found", 404);
  if (query.recommendation) {
    throw new AppError("This query already has a recommendation. Editing is not supported in this version.", 409);
  }

  const recommendation = await prisma.recommendation.create({
    data: {
      queryId,
      officerId,
      diagnosis: input.diagnosis.trim(),
      recommendation: input.recommendation.trim(),
      fertilizerAdvice: emptyToNull(input.fertilizerAdvice),
      pesticideAdvice: emptyToNull(input.pesticideAdvice),
      additionalNotes: emptyToNull(input.additionalNotes),
    },
    select: recommendationSelect,
  });

  const updatedQuery = await prisma.farmerQuery.update({
    where: { id: queryId },
    data: { status: "ANSWERED", answeredAt: new Date() },
    include: {
      recommendation: { select: recommendationSelect },
      farmer: { select: safeFarmerSelect },
    },
  });

  return { recommendation, query: updatedQuery };
}
