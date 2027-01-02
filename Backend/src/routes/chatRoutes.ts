import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { requireVerifiedOfficer } from "../middleware/officerVerificationMiddleware.js";
import { uploadSingle } from "../controllers/mediaController.js";
import {
  createConversation,
  createMarketplaceConversation,
  listConversations,
  listMessages,
  listVerifiedOfficers,
  markRead,
  sendMessage,
  unread,
  uploadAttachment,
} from "../controllers/chatController.js";

const router = Router();
router.use(authenticate);

router.get("/officers", authorizeRoles("FARMER"), listVerifiedOfficers);
router.post("/conversations", authorizeRoles("FARMER"), createConversation);
router.post("/marketplace/conversations", authorizeRoles("BUYER"), createMarketplaceConversation);
router.get("/conversations", authorizeRoles("FARMER", "OFFICER", "BUYER", "SELLER"), listConversations);
router.get("/conversations/:id/messages", authorizeRoles("FARMER", "OFFICER", "BUYER", "SELLER"), listMessages);
router.post(
  "/conversations/:id/messages",
  authorizeRoles("FARMER", "OFFICER", "BUYER", "SELLER"),
  requireVerifiedOfficer,
  sendMessage,
);
router.post(
  "/conversations/:id/attachments",
  authorizeRoles("FARMER", "OFFICER", "BUYER", "SELLER"),
  requireVerifiedOfficer,
  uploadSingle,
  uploadAttachment,
);
router.patch(
  "/conversations/:id/read",
  authorizeRoles("FARMER", "OFFICER", "BUYER", "SELLER"),
  requireVerifiedOfficer,
  markRead,
);
router.get("/unread", authorizeRoles("FARMER", "OFFICER", "BUYER", "SELLER"), unread);

export default router;
