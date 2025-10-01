import { Express, Router } from "express";
const router: Router = Router();
import { upload } from "../middlewares/multer_middleware";
import { uploadVideo, deleteVideo, extractVideo } from "../controller/VideoController";
import { verifyAccessToken } from "../middlewares/jwt";

router.post("/upload", upload.single('video'), verifyAccessToken,uploadVideo);
router.post("/delete", upload.single('file'), verifyAccessToken,deleteVideo);
router.get("/extract/:id", extractVideo);

export default router;
