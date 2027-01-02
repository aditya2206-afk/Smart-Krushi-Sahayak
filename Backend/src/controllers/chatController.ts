import type { Response } from "express";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import type { ChatMessageType } from "../generated/prisma/client.js";
import {
  createOrGetConversation,
  createOrGetMarketplaceConversation,
  getConversationMessages,
  getMyConversations,
  getUnreadCount,
  getVerifiedOfficers,
  markConversationRead,
  sendChatMessage,
  uploadChatAttachment,
} from "../services/chatService.js";

function parseId(value: string | string[] | undefined): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function handleError(res: Response, error: unknown): void {
  if (error instanceof Error && "statusCode" in error) {
    res.status((error as { statusCode: number }).statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }
  console.error("Chat error:", error);
  res.status(500).json({ success: false, message: "Internal server error" });
}

export async function listVerifiedOfficers(req: AuthRequest, res: Response): Promise<void> {
  try {
    const q = typeof req.query["q"] === "string" ? req.query["q"] : "";
    res.json({ success: true, officers: await getVerifiedOfficers(q) });
  } catch (error) {
    handleError(res, error);
  }
}

export async function createConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const officerId = Number(req.body?.officerId);
    if (!Number.isInteger(officerId) || officerId <= 0) {
      res.status(400).json({ success: false, message: "A valid officerId is required." });
      return;
    }

    const conversation = await createOrGetConversation(req.user.userId, officerId);
    res.status(201).json({ success: true, conversation });
  } catch (error) {
    handleError(res, error);
  }
}

export async function createMarketplaceConversation(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const productId = Number(req.body?.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ success: false, message: "A valid productId is required." });
      return;
    }
    const conversation = await createOrGetMarketplaceConversation(req.user.userId, productId);
    res.status(201).json({ success: true, conversation });
  } catch (error) {
    handleError(res, error);
  }
}

export async function listConversations(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const role = req.user.role;
    if (role !== "FARMER" && role !== "OFFICER" && role !== "BUYER" && role !== "SELLER") return;
    res.json({ success: true, conversations: await getMyConversations(req.user.userId, role) });
  } catch (error) {
    handleError(res, error);
  }
}

export async function listMessages(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ success: false, message: "Invalid conversation id." });
      return;
    }
    const cursor = req.query["cursor"] ? Number(req.query["cursor"]) : undefined;
    const limit = Math.min(100, Math.max(10, Number(req.query["limit"]) || 50));
    const result = await getConversationMessages({ conversationId: id, userId: req.user.userId, cursor, limit });
    res.json({ success: true, ...result });
  } catch (error) {
    handleError(res, error);
  }
}

export async function sendMessage(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ success: false, message: "Invalid conversation id." });
      return;
    }
    const type = req.body?.type === "IMAGE" ? "IMAGE" : req.body?.type === "TEXT" ? "TEXT" : null;
    if (!type) {
      res.status(400).json({ success: false, message: "Message type must be TEXT or IMAGE." });
      return;
    }
    const attachmentId = req.body?.attachmentId ? Number(req.body.attachmentId) : undefined;
    const clientRequestId =
      typeof req.body?.clientRequestId === "string" ? req.body.clientRequestId.slice(0, 100) : undefined;
    const message = await sendChatMessage({
      conversationId: id,
      senderId: req.user.userId,
      content: typeof req.body?.content === "string" ? req.body.content : undefined,
      type: type as ChatMessageType,
      attachmentId,
      clientRequestId,
    });
    res.status(201).json({ success: true, message });
  } catch (error) {
    handleError(res, error);
  }
}

export async function uploadAttachment(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const id = parseId(req.params["id"]);
    const file = (req as AuthRequest & { file?: Express.Multer.File }).file;
    const clientRequestId =
      typeof req.body?.clientRequestId === "string"
        ? req.body.clientRequestId.slice(0, 100)
        : undefined;
    if (!id || !file) {
      res.status(400).json({ success: false, message: "A valid conversation id and image file are required." });
      return;
    }
    const attachment = await uploadChatAttachment({
      conversationId: id,
      uploaderId: req.user.userId,
      file,
      clientRequestId,
    });
    res.status(201).json({ success: true, attachment });
  } catch (error) {
    handleError(res, error);
  }
}

export async function markRead(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    const id = parseId(req.params["id"]);
    if (!id) {
      res.status(400).json({ success: false, message: "Invalid conversation id." });
      return;
    }
    const messageIds = await markConversationRead(id, req.user.userId);
    res.json({ success: true, messageIds });
  } catch (error) {
    handleError(res, error);
  }
}

export async function unread(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user) return;
    res.json({ success: true, count: await getUnreadCount(req.user.userId) });
  } catch (error) {
    handleError(res, error);
  }
}
