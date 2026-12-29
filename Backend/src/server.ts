import cors from "cors";
import express, { type Request, type Response } from "express";
import { createServer } from "node:http";
import path from "node:path";
import { prisma } from "./lib/prisma.js";
import authRoutes from "./routes/authRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import sellerOrderRoutes from "./routes/sellerOrderRoutes.js";
import queryRoutes from "./routes/queryRoutes.js";
import officerQueryRoutes from "./routes/officerQueryRoutes.js";
import officerVerificationRoutes from "./routes/officerVerificationRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import mediaRoutes from "./routes/mediaRoutes.js";
import weatherRoutes from "./routes/weatherRoutes.js";
import mandiRoutes from "./routes/mandiRoutes.js";
import governmentSchemeRoutes from "./routes/governmentSchemeRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import { initChatSocket } from "./socket/chatSocket.js";
import { startMandiScheduler } from "./services/mandiScheduler.js";

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 5000;
const clientOrigins: string[] | true = (() => {
  const configuredClientUrl = process.env.CLIENT_URL;
  if (!configuredClientUrl) return true;
  const origins = [configuredClientUrl];
  if (process.env.NODE_ENV !== "production") {
    try {
      const clientUrl = new URL(configuredClientUrl);
      if (clientUrl.hostname === "localhost" || clientUrl.hostname === "127.0.0.1") {
        const loopbackOrigin = new URL(clientUrl);
        loopbackOrigin.hostname =
          clientUrl.hostname === "localhost" ? "127.0.0.1" : "localhost";
        origins.push(loopbackOrigin.origin);
      }
    } catch {
      console.warn("[CORS] CLIENT_URL is not a valid URL; using its configured origin only.");
    }
  }
  return origins;
})();

app.use(
  cors({
    origin: clientOrigins,
    credentials: true,
  })
);
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/seller/orders", sellerOrderRoutes);
app.use("/api/queries", queryRoutes);
// IMPORTANT: verification router FIRST. Both officer routers share the
// /api/officer prefix, and Express matches routers in mount order. The query
// router's middleware must never swallow /verification or /certificates for
// PENDING officers.
app.use("/api/officer", officerVerificationRoutes);
app.use("/api/officer", officerQueryRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api", weatherRoutes);
app.use("/api", mandiRoutes);
app.use("/api/schemes", governmentSchemeRoutes);
app.use("/api/chat", chatRoutes);
// Serve officer certificate files (generated filenames only, no FS paths).
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    success: true,
    message: "Smart Krushi Sahayak backend is running",
  });
});

app.get("/api/db-test", async (_req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    res.json({
      success: true,
      message: "Database connected successfully",
      users,
    });
  } catch (error) {
    console.error("Database connection error:", error);
    res.status(500).json({
      success: false,
      message: "Database connection failed",
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

const server = createServer(app);
initChatSocket(server);
server.listen(PORT, () => {
  console.log(`Smart Krushi Sahayak backend running on port ${PORT}`);
  startMandiScheduler();
});

server.on("error", (error: NodeJS.ErrnoException) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Smart Krushi Sahayak cannot start: port ${PORT} is already occupied. No process was stopped.`);
    if (PORT === 5000) {
      console.error(
        "Set PORT=5001 for the backend and VITE_API_URL=http://localhost:5001 for the frontend, then restart Vite.",
      );
    }
    process.exitCode = 1;
    return;
  }
  console.error("Smart Krushi Sahayak backend failed to start:", error.message);
  process.exitCode = 1;
});
