import express, { Request, Response } from "express";
import { Router } from "express";
const router:Router = Router();
import {upload} from "../middlewares/multer_middleware";
import { signupUser } from "../controller/AuthController";

router.post("/", upload.single('profilePic'), signupUser);

export default router;