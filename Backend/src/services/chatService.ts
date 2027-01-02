import { AppError } from "./authService.js";
import { prisma } from "../lib/prisma.js";
import {
  cloudinary,
  uploadToCloudinary,
  type CloudinaryUploadResult,
} from "../lib/cloudinary.js";
import { makePublicId } from "../lib/mediaUpload.js";
import type { ChatMessageType } from "../generated/prisma/client.js";

export interface ChatUploadFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export async function getVerifiedOfficers(query: string) {
  const search = query.trim();
  return prisma.user.findMany({
    where: {
      role: "OFFICER",
      isActive: true,
      officerProfile: { verificationStatus: "VERIFIED" },
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { officerProfile: { designation: { contains: search, mode: "insensitive" as const } } },
              { officerProfile: { specialization: { contains: search, mode: "insensitive" as const } } },
              { officerProfile: { district: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      officerProfile: {
        select: {
          designation: true,
          specialization: true,
          district: true,
          state: true,
        },
      },
    },
  });
}

async function verifiedOfficerExists(officerId: number): Promise<boolean> {
  const officer = await prisma.user.findFirst({
    where: {
      id: officerId,
      role: "OFFICER",
      isActive: true,
      officerProfile: { verificationStatus: "VERIFIED" },
    },
    select: { id: true },
  });
  return Boolean(officer);
}

export async function createOrGetConversation(farmerId: number, officerId: number) {
  if (!(await verifiedOfficerExists(officerId))) {
    throw new AppError("The selected Krushi Adhikari is not verified.", 404);
  }
  return prisma.chatConversation.upsert({
    where: { farmerId_officerId: { farmerId, officerId } },
    create: { farmerId, officerId },
    update: {},
    include: {
      farmer: { select: { id: true, name: true } },
      officer: {
        select: {
          id: true,
          name: true,
          officerProfile: {
            select: { designation: true, specialization: true, district: true, state: true },
          },
        },
      },
    },
  });
}

export async function createOrGetMarketplaceConversation(buyerId: number, productId: number) {
  const product = await prisma.produceListing.findFirst({
    where: {
      id: productId,
      status: "ACTIVE",
      seller: { role: "SELLER", isActive: true },
    },
    select: { id: true, sellerId: true },
  });
  if (!product) throw new AppError("The selected produce listing is not available.", 404);
  return prisma.chatConversation.upsert({
    where: {
      buyerId_sellerId_productId: {
        buyerId,
        sellerId: product.sellerId,
        productId,
      },
    },
    create: {
      type: "BUYER_SELLER",
      buyerId,
      sellerId: product.sellerId,
      productId,
    },
    update: {},
    include: {
      buyer: { select: { id: true, name: true } },
      seller: {
        select: {
          id: true,
          name: true,
          sellerProfile: { select: { businessName: true, district: true, state: true } },
        },
      },
      product: { select: { id: true, name: true, sellerId: true } },
    },
  });
}

export async function verifyConversationMembership(
  conversationId: number,
  userId: number,
): Promise<
  | { farmerId: number; officerId: number; buyerId: null; sellerId: null; productId: null }
  | { farmerId: null; officerId: null; buyerId: number; sellerId: number; productId: number }
> {
  const conversation = await prisma.chatConversation.findFirst({
    where: {
      id: conversationId,
      OR: [
        { farmerId: userId },
        { officerId: userId },
        { buyerId: userId },
        { sellerId: userId },
      ],
    },
    select: {
      farmerId: true,
      officerId: true,
      buyerId: true,
      sellerId: true,
      productId: true,
    },
  });
  if (!conversation) throw new AppError("Conversation not found.", 404);
  if (conversation.buyerId && conversation.sellerId && conversation.productId) {
    return {
      farmerId: null,
      officerId: null,
      buyerId: conversation.buyerId,
      sellerId: conversation.sellerId,
      productId: conversation.productId,
    };
  }
  if (conversation.farmerId && conversation.officerId) {
    return {
      farmerId: conversation.farmerId,
      officerId: conversation.officerId,
      buyerId: null,
      sellerId: null,
      productId: null,
    };
  }
  throw new AppError("Conversation participants are invalid.", 409);
}

export async function getConversationParticipantIds(conversationId: number) {
  const conversation = await prisma.chatConversation.findUnique({
    where: { id: conversationId },
    select: { farmerId: true, officerId: true, buyerId: true, sellerId: true, productId: true },
  });
  if (!conversation) throw new AppError("Conversation not found.", 404);
  return conversation;
}

export async function getMyConversations(
  userId: number,
  role: "FARMER" | "OFFICER" | "BUYER" | "SELLER",
) {
  if (role === "BUYER" || role === "SELLER") {
    return getMarketplaceConversations(userId, role);
  }
  const conversations = await prisma.chatConversation.findMany({
    where: role === "FARMER" ? { farmerId: userId } : { officerId: userId },
    orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
    include: {
      farmer: {
        select: {
          id: true,
          name: true,
          farmerProfile: { select: { village: true, district: true, state: true } },
        },
      },
      officer: {
        select: {
          id: true,
          name: true,
          officerProfile: {
            select: { designation: true, specialization: true, district: true, state: true },
          },
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          content: true,
          type: true,
          createdAt: true,
          senderId: true,
          attachment: { select: { secureUrl: true } },
        },
      },
    },
  });
  const ids = conversations.map((conversation) => conversation.id);
  const unread = ids.length
    ? await prisma.chatMessage.groupBy({
        by: ["conversationId"],
        where: {
          conversationId: { in: ids },
          isRead: false,
          senderId: { not: userId },
        },
        _count: { _all: true },
      })
    : [];
  const unreadByConversation = new Map(
    unread.map((row) => [row.conversationId, row._count._all]),
  );
  return conversations.map((conversation) => ({
    id: conversation.id,
    farmerId: conversation.farmerId,
    officerId: conversation.officerId,
    farmer: conversation.farmer,
    officer: conversation.officer,
    lastMessageAt: conversation.lastMessageAt,
    updatedAt: conversation.updatedAt,
    unread: unreadByConversation.get(conversation.id) ?? 0,
    latestMessage: conversation.messages[0] ?? null,
  }));
}

export async function getMarketplaceConversations(
  userId: number,
  role: "BUYER" | "SELLER",
) {
  const conversations = await prisma.chatConversation.findMany({
    where: {
      type: "BUYER_SELLER",
      ...(role === "BUYER" ? { buyerId: userId } : { sellerId: userId }),
    },
    orderBy: [{ lastMessageAt: "desc" }, { updatedAt: "desc" }],
    include: {
      buyer: { select: { id: true, name: true } },
      seller: {
        select: {
          id: true,
          name: true,
          sellerProfile: { select: { businessName: true, district: true, state: true } },
        },
      },
      product: { select: { id: true, name: true, sellerId: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          content: true,
          type: true,
          createdAt: true,
          senderId: true,
          attachment: { select: { secureUrl: true } },
        },
      },
    },
  });
  const ids = conversations.map((conversation) => conversation.id);
  const unread = ids.length
    ? await prisma.chatMessage.groupBy({
        by: ["conversationId"],
        where: {
          conversationId: { in: ids },
          isRead: false,
          senderId: { not: userId },
        },
        _count: { _all: true },
      })
    : [];
  const unreadByConversation = new Map(
    unread.map((row) => [row.conversationId, row._count._all]),
  );
  return conversations.map((conversation) => ({
    id: conversation.id,
    type: conversation.type,
    buyerId: conversation.buyerId,
    sellerId: conversation.sellerId,
    productId: conversation.productId,
    buyer: conversation.buyer,
    seller: conversation.seller,
    product: conversation.product,
    lastMessageAt: conversation.lastMessageAt,
    updatedAt: conversation.updatedAt,
    unread: unreadByConversation.get(conversation.id) ?? 0,
    latestMessage: conversation.messages[0] ?? null,
  }));
}

export async function getConversationMessages({
  conversationId,
  userId,
  cursor,
  limit,
}: {
  conversationId: number;
  userId: number;
  cursor?: number;
  limit: number;
}) {
  await verifyConversationMembership(conversationId, userId);
  const messages = await prisma.chatMessage.findMany({
    where: {
      conversationId,
      ...(cursor ? { id: { lt: cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take: limit,
    select: {
      id: true,
      conversationId: true,
      senderId: true,
      content: true,
      type: true,
      isRead: true,
      readAt: true,
      createdAt: true,
      attachment: {
        select: {
          id: true,
          secureUrl: true,
          mimeType: true,
          originalName: true,
          bytes: true,
        },
      },
    },
  });
  return {
    messages: messages.reverse(),
    nextCursor: messages.length === limit ? messages[messages.length - 1]?.id : null,
  };
}

export async function sendChatMessage({
  conversationId,
  senderId,
  content,
  type,
  attachmentId,
  clientRequestId,
}: {
  conversationId: number;
  senderId: number;
  content?: string;
  type: ChatMessageType;
  attachmentId?: number;
  clientRequestId?: string;
}) {
  await verifyConversationMembership(conversationId, senderId);
  const text = content?.trim() ?? "";
  if (type === "TEXT" && !text) throw new AppError("Message content is required.", 400);
  if (type === "IMAGE" && !attachmentId) throw new AppError("An image attachment is required.", 400);
  if (type === "TEXT" && attachmentId) throw new AppError("Text messages cannot have attachments.", 400);

  return prisma.$transaction(async (tx) => {
    if (clientRequestId) {
      const existing = await tx.chatMessage.findFirst({
        where: { clientRequestId },
        select: {
          id: true,
          conversationId: true,
          senderId: true,
          content: true,
          type: true,
          isRead: true,
          readAt: true,
          createdAt: true,
        },
      });
      if (existing) {
        if (existing.conversationId !== conversationId || existing.senderId !== senderId) {
          throw new AppError("Client request id belongs to another message.", 409);
        }
        const existingAttachment = existing.type === "IMAGE"
          ? await tx.chatAttachment.findUnique({
              where: { messageId: existing.id },
              select: { id: true, secureUrl: true, mimeType: true, originalName: true, bytes: true },
            })
          : null;
        return { ...existing, attachment: existingAttachment };
      }
    }
    if (type === "IMAGE") {
      const attachment = await tx.chatAttachment.findFirst({
        where: {
          id: attachmentId,
          conversationId,
          uploaderId: senderId,
          messageId: null,
        },
        select: { id: true },
      });
      if (!attachment) throw new AppError("Attachment is not available for this conversation.", 404);
    }
    const now = new Date();
    const message = await tx.chatMessage.create({
      data: {
        conversationId,
        senderId,
        content: type === "TEXT" ? text : null,
        type,
        clientRequestId,
      },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        content: true,
        type: true,
        isRead: true,
        readAt: true,
        createdAt: true,
      },
    });
    if (type === "IMAGE" && attachmentId) {
      await tx.chatAttachment.update({
        where: { id: attachmentId },
        data: { messageId: message.id },
      });
    }
    await tx.chatConversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: now, updatedAt: now },
    });
    const attachment = type === "IMAGE"
      ? await tx.chatAttachment.findUnique({
          where: { messageId: message.id },
          select: { id: true, secureUrl: true, mimeType: true, originalName: true, bytes: true },
        })
      : null;
    return { ...message, attachment };
  });
}

export async function uploadChatAttachment({
  conversationId,
  uploaderId,
  file,
  clientRequestId,
}: {
  conversationId: number;
  uploaderId: number;
  file: ChatUploadFile;
  clientRequestId?: string;
}) {
  await verifyConversationMembership(conversationId, uploaderId);
  if (clientRequestId) {
    const existing = await prisma.chatAttachment.findFirst({
      where: { clientRequestId },
      select: {
        id: true,
        conversationId: true,
        uploaderId: true,
        secureUrl: true,
        mimeType: true,
        originalName: true,
        bytes: true,
        createdAt: true,
      },
    });
    if (existing) {
      if (existing.conversationId !== conversationId || existing.uploaderId !== uploaderId) {
        throw new AppError("Client request id belongs to another attachment.", 409);
      }
      return existing;
    }
  }
  const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!allowed.has(file.mimetype.toLowerCase())) {
    throw new AppError("Only JPEG, PNG and WebP crop images are allowed.", 400);
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new AppError("Crop image must be 5 MB or smaller.", 400);
  }
  let result: CloudinaryUploadResult;
  try {
    result = await uploadToCloudinary(file.buffer, {
      folder: "smart-krushi/farmer/crop-images",
      publicId: makePublicId("crop-images"),
      resourceType: "image",
      contentType: file.mimetype,
      originalName: file.originalname,
    });
  } catch (error) {
    console.error("Chat Cloudinary upload error:", error);
    throw new AppError("Crop image upload failed.", 502);
  }
  return prisma.chatAttachment.create({
    data: {
      conversationId,
      uploaderId,
      secureUrl: result.secureUrl,
      publicId: result.publicId,
      resourceType: result.resourceType,
      format: result.format,
      mimeType: result.mimeType,
      originalName: file.originalname,
      bytes: result.bytes,
      clientRequestId,
    },
    select: {
      id: true,
      secureUrl: true,
      mimeType: true,
      originalName: true,
      bytes: true,
      createdAt: true,
    },
  });
}

export async function markConversationRead(conversationId: number, userId: number) {
  await verifyConversationMembership(conversationId, userId);
  const now = new Date();
  const messages = await prisma.chatMessage.findMany({
    where: { conversationId, senderId: { not: userId }, isRead: false },
    select: { id: true },
  });
  if (!messages.length) return [];
  await prisma.chatMessage.updateMany({
    where: { id: { in: messages.map((message) => message.id) } },
    data: { isRead: true, readAt: now },
  });
  return messages.map((message) => message.id);
}

export async function getUnreadCount(userId: number) {
  const count = await prisma.chatMessage.count({
    where: {
      isRead: false,
      senderId: { not: userId },
      conversation: {
        OR: [
          { farmerId: userId },
          { officerId: userId },
          { buyerId: userId },
          { sellerId: userId },
        ],
      },
    },
  });
  return count;
}

export async function deleteChatAttachmentIfOrphan(attachmentId: number) {
  const attachment = await prisma.chatAttachment.findUnique({
    where: { id: attachmentId },
    select: { publicId: true, messageId: true },
  });
  if (attachment && attachment.messageId === null) {
    await cloudinary.uploader.destroy(attachment.publicId, { resource_type: "image" });
    await prisma.chatAttachment.delete({ where: { id: attachmentId } });
  }
}
