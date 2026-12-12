import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";
import {
  deleteSaved,
  getCategories,
  getEligible,
  getFilters,
  getSaved,
  getScheme,
  getSchemes,
  postSaved,
} from "../controllers/governmentSchemeController.js";

const router = Router();

router.get("/", getSchemes);
router.get("/categories", getCategories);
router.get("/filters", getFilters);
router.get("/eligible", getEligible);
router.get("/saved", authenticate, authorizeRoles("FARMER"), getSaved);
router.post("/:id/save", authenticate, authorizeRoles("FARMER"), postSaved);
router.delete("/:id/save", authenticate, authorizeRoles("FARMER"), deleteSaved);
router.get("/:slug", getScheme);

export default router;
