import express from "express";
import {
  getMetrics,
  getOverviewMetrics,
  getPrometheusMetrics,
} from "../controllers/metrics.Controller";

const router = express.Router();

router.get("/", getPrometheusMetrics);   // Prometheus
router.get("/json", getMetrics);         // Existing JSON API
router.get("/overview", getOverviewMetrics); // Combined dashboard snapshot

export default router;