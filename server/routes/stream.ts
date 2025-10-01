import { Express, Router } from "express";

import { StreamController } from "../controllers/streamController.js";
import { verifyAccessToken } from "../middlewares/jwt";

const router = Router();

router.get("/stream", verifyAccessToken, StreamController.getStream);
export default router;