import { Router } from "express";
import {
  createBatchJobs,
  createJob,
  getJobById,
  listJobs,
} from "../controllers/job.Controller";
import { rateLimitMiddleware } from "../middleware/rateLimitMiddleware";
import { backPressureMiddleware } from "../middleware/backPressure.middleware";

const router = Router();

router.get("/", listJobs);
router.get("/:id", getJobById);
router.post("/", rateLimitMiddleware, backPressureMiddleware, createJob);
router.post(
  "/batch",
  rateLimitMiddleware,
  backPressureMiddleware,
  createBatchJobs,
);

export default router;
