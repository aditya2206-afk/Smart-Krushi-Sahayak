import multer from "multer";
import { Router } from "express";
import {
  getMandiFiltersEndpoint,
  getMandiImportRuns,
  getMandiLatestUpdate,
  getMandiPriceHistory,
  getMandiPrices,
  triggerMandiImport,
} from "../controllers/mandiController.js";
import { authenticate } from "../middleware/authMiddleware.js";
import { authorizeRoles } from "../middleware/roleMiddleware.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const name = file.originalname.toLowerCase();
    if (name.endsWith(".xml") || name.endsWith(".csv")) callback(null, true);
    else callback(new Error("Only XML or CSV mandi files are supported."));
  },
});

router.get("/mandi/prices", getMandiPrices);
router.get("/mandi/filters", getMandiFiltersEndpoint);
router.get("/mandi/latest-update", getMandiLatestUpdate);
router.get("/mandi/price-history", getMandiPriceHistory);
router.get(
  "/mandi/import-runs",
  authenticate,
  authorizeRoles("ADMIN"),
  getMandiImportRuns,
);
router.post(
  "/mandi/import",
  authenticate,
  authorizeRoles("ADMIN"),
  upload.single("file"),
  triggerMandiImport,
);

export default router;
