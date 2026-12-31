import { Router } from "express";
import {
  createQuery,
  getDashboardActivities,
  getDashboardSummary,
  getFarmerQueryById,
  getMyFarmerQueries,
} from "../controllers/queryController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = Router();

router.post("/", authenticate, authorizeRoles("FARMER"), createQuery);
router.get("/my", authenticate, authorizeRoles("FARMER"), getMyFarmerQueries);
router.get("/dashboard/summary", authenticate, authorizeRoles("FARMER"), getDashboardSummary);
router.get("/dashboard/activities", authenticate, authorizeRoles("FARMER"), getDashboardActivities);
router.get("/:id", authenticate, authorizeRoles("FARMER", "OFFICER", "ADMIN"), getFarmerQueryById);

export default router;
