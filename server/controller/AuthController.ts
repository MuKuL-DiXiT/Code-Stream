import { Request, Response } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import bcrypt from "bcryptjs";
import { generateToken, setTokenCookie } from "../middlewares/jwt";

const userSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});
export const signupUser = async (req: Request, res: Response) => {
  try {
    console.log(req.body);
    const { name, email, password } = req.body;
    const filePath = req.file?.path;
    console.log("File path:", filePath);

    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }
    // Validate input
    const val = userSchema.safeParse({ name, email, password });
    if (!val.success) {
      return res.status(400).json({ message: val.error.issues.map(e => e.message).join(", ") });
    }
    // Check if user exists
    const userExists = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
    if (userExists.rows.length > 0) {
      return res.status(400).json({ message: "User already exists" });
    }
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert into DB
    const result = await pool.query("Insert into users (name, email, password, profile) values ($1, $2, $3, $4) RETURNING *", [name, email, hashedPassword, filePath || null]);
    const { accessToken, refreshToken } = generateToken({ _id: result.rows[0].id, email: result.rows[0].email });
    setTokenCookie(res, "accessToken", accessToken);
    setTokenCookie(res, "refreshToken", refreshToken);
    const user = result.rows[0];

    if (!user) return res.status(404).json({ message: "User not found" });
    const { google_id, ...safeUser } = user;

    res.json({ safeUser, token: { accessToken, refreshToken } });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error registering user" });
  }
}
export const loginUser = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const val = loginSchema.safeParse({ email, password });
    if (!val.success) {
      return res.status(400).json({ message: val.error.issues.map(e => e.message).join(", ") });
    }

    const userResult = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (userResult.rows.length === 0) {
      return res.status(400).json({ message: "Invalid email or password" });
    }
    const user = userResult.rows[0];
    if (!user.password) return res.status(401).send("Please login with Google.");

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid password" });
    }

    const { accessToken, refreshToken } = generateToken({ _id: user.id, email: user.email });
    const { google_id, ...safeUser } = user;

    setTokenCookie(res, "accessToken", accessToken);
    setTokenCookie(res, "refreshToken", refreshToken);

    res.json({ safeUser, token: { accessToken, refreshToken } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Error logging in user" });
  }
};

export const logoutUser = (req: Request, res: Response) => {
  res.clearCookie("accessToken");
  res.clearCookie("refreshToken");
  res.status(200).json({ message: "Logout successful" });
};

export const googleCallback = (req: any, res: Response) => {
  const { accessToken, refreshToken } = generateToken({ _id: req.user.id, email: req.user.email });

  setTokenCookie(res, "accessToken", accessToken);
  setTokenCookie(res, "refreshToken", refreshToken);

  res.redirect(process.env.CLIENT_URL + "/Home");
};
