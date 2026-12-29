import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import { requireVerifiedOfficer } from "../middleware/officerVerificationMiddleware.js";
import { uploadSingle } from "../controllers/mediaController.js";
import {
  createConversation,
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
router.get("/conversations", authorizeRoles("FARMER", "OFFICER"), listConversations);
router.get("/conversations/:id/messages", authorizeRoles("FARMER", "OFFICER"), listMessages);
router.post(
  "/conversations/:id/messages",
  authorizeRoles("FARMER", "OFFICER"),
  requireVerifiedOfficer,
  sendMessage,
);
router.post(
  "/conversations/:id/attachments",
  authorizeRoles("FARMER", "OFFICER"),
  requireVerifiedOfficer,
  uploadSingle,
  uploadAttachment,
);
router.patch(
  "/conversations/:id/read",
  authorizeRoles("FARMER", "OFFICER"),
  requireVerifiedOfficer,
  markRead,
);
router.get("/unread", authorizeRoles("FARMER", "OFFICER"), unread);

export default router;
