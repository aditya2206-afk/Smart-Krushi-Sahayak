import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { verifyToken } from "../utils/jwt.js";
import {
  getConversationParticipantIds,
  markConversationRead,
  sendChatMessage,
  verifyConversationMembership,
} from "../services/chatService.js";

const onlineUsers = new Map<number, Set<string>>();

function room(conversationId: number): string {
  return `conversation:${conversationId}`;
}

function emitPresence(io: Server, userId: number, online: boolean): void {
  io.emit("presence:status", { userId, online });
}

export function initChatSocket(httpServer: HttpServer): Server {
  const configured = process.env.CLIENT_URL;
  const socketOrigins = (() => {
    if (!configured) return true;
    const origins = [configured];
    try {
      const url = new URL(configured);
      if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
        const alternate = new URL(url);
        alternate.hostname = url.hostname === "localhost" ? "127.0.0.1" : "localhost";
        origins.push(alternate.origin);
      }
    } catch {
      return origins;
    }
    return origins;
  })();
  const io = new Server(httpServer, {
    cors: {
      origin: socketOrigins,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token = typeof socket.handshake.auth?.["token"] === "string"
        ? socket.handshake.auth["token"]
        : "";
      const payload = verifyToken(token);
      socket.data.user = { userId: payload.userId, role: payload.role };
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const userId = socket.data.user?.userId as number;
    socket.join(`user:${userId}`);
    const sockets = onlineUsers.get(userId) ?? new Set<string>();
    const wasOnline = sockets.size > 0;
    sockets.add(socket.id);
    onlineUsers.set(userId, sockets);
    if (!wasOnline) emitPresence(io, userId, true);

    socket.on("conversation:join", async (conversationId: unknown, ack?: (result: unknown) => void) => {
      const id = Number(conversationId);
      try {
        if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid conversation");
        await verifyConversationMembership(id, userId);
        await socket.join(room(id));
        ack?.({ success: true });
      } catch (error) {
        ack?.({ success: false, message: error instanceof Error ? error.message : "Access denied" });
      }
    });

    socket.on("message:send", async (payload: unknown, ack?: (result: unknown) => void) => {
      try {
        const data = payload as {
          conversationId?: number;
          content?: string;
          type?: "TEXT" | "IMAGE";
          attachmentId?: number;
          tempId?: string;
          clientRequestId?: string;
        };
        const conversationId = Number(data?.conversationId);
        const type = data?.type === "IMAGE" ? "IMAGE" : data?.type === "TEXT" ? "TEXT" : null;
        if (!Number.isInteger(conversationId) || conversationId <= 0 || !type) {
          throw new Error("Invalid message");
        }
        const message = await sendChatMessage({
          conversationId,
          senderId: userId,
          content: data.content,
          type,
          attachmentId: data.attachmentId,
          clientRequestId: data.clientRequestId,
        });
        const participants = await getConversationParticipantIds(conversationId);
        const recipientId =
          participants.buyerId && participants.sellerId
            ? participants.buyerId === userId
              ? participants.sellerId
              : participants.buyerId
            : participants.farmerId === userId
              ? participants.officerId
              : participants.farmerId;
        io.to(room(conversationId)).emit("message:new", message);
        io.to(`user:${recipientId}`).emit("unread:update", { conversationId, increment: 1 });
        ack?.({ success: true, message, tempId: data.tempId });
      } catch (error) {
        ack?.({ success: false, message: error instanceof Error ? error.message : "Message failed" });
      }
    });

    socket.on("typing:start", async (conversationId: unknown) => {
      const id = Number(conversationId);
      if (Number.isInteger(id) && id > 0) {
        try {
          await verifyConversationMembership(id, userId);
          socket.to(room(id)).emit("typing:start", { conversationId: id, userId });
        } catch {
          return;
        }
      }
    });

    socket.on("typing:stop", async (conversationId: unknown) => {
      const id = Number(conversationId);
      if (Number.isInteger(id) && id > 0) {
        try {
          await verifyConversationMembership(id, userId);
          socket.to(room(id)).emit("typing:stop", { conversationId: id, userId });
        } catch {
          return;
        }
      }
    });

    socket.on("read:mark", async (conversationId: unknown, ack?: (result: unknown) => void) => {
      const id = Number(conversationId);
      try {
        if (!Number.isInteger(id) || id <= 0) throw new Error("Invalid conversation");
        const messageIds = await markConversationRead(id, userId);
        io.to(room(id)).emit("read:receipt", { conversationId: id, readerId: userId, messageIds });
        io.to(`user:${userId}`).emit("unread:update", { conversationId: id, reset: true });
        ack?.({ success: true, messageIds });
      } catch (error) {
        ack?.({ success: false, message: error instanceof Error ? error.message : "Read failed" });
      }
    });

    socket.on("presence:query", (userIds: unknown, ack?: (result: unknown) => void) => {
      const ids = Array.isArray(userIds)
        ? userIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)
        : [];
      ack?.({ statuses: ids.map((id) => ({ userId: id, online: (onlineUsers.get(id)?.size ?? 0) > 0 })) });
    });

    socket.on("disconnect", () => {
      const sockets = onlineUsers.get(userId);
      if (!sockets) return;
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(userId);
        emitPresence(io, userId, false);
      }
    });
  });
  return io;
}
