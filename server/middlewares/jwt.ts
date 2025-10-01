// jwt.ts
import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";
import dotenv from "dotenv";
import "express";


declare module "express-serve-static-core" {
  interface Request {
    user?: any; 
  }
}

dotenv.config();
// Generate access & refresh tokens
export const generateToken = (user: { _id: string; email: string }) => {
  const payload = { _id: user._id, email: user.email };
  const accessToken = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: "1h" });
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET!, { expiresIn: "7d" });

  return { accessToken, refreshToken };
};

// Set cookie helper
export const setTokenCookie = (
  res: Response,
  tokenName: "accessToken" | "refreshToken",
  token: string
) => {
  const maxAge =
    tokenName === "accessToken" ? 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;

  res.cookie(tokenName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    maxAge,
  });
};

// Middleware to verify token
export const verifyTokenWithSecret = (secret: string, tokenName: "accessToken" | "refreshToken") => {
  return (req: Request, res: Response, next: NextFunction) => {
    console.log(`Verifying ${tokenName}...`);

    let token = req.cookies?.[tokenName];  

    if (!token && req.headers.authorization?.startsWith("Bearer ")) {
      token = req.headers.authorization.split(" ")[1];
    }

    console.log(`${tokenName} from cookies/headers:`, token);

    if (!token) return res.status(401).json({ error: "No token provided" });

    try {
      const decoded = jwt.verify(token, secret) as any;
      req.user = decoded;

      setTokenCookie(res, tokenName, token);
      console.log("Verified user:", req.user);
      next();
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
  };
};


// Export ready-to-use middlewares
export const verifyAccessToken = verifyTokenWithSecret(process.env.JWT_SECRET!, "accessToken");
export const verifyRefreshToken = verifyTokenWithSecret(process.env.JWT_REFRESH_SECRET!, "refreshToken");
