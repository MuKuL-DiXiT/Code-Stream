import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import cors from "cors";
import session = require("express-session");
import passport from "passport";
import { pool } from "./config/db";
import path from "path";
import signupRoute from "./routes/signup";
import loginRoute from "./routes/login";
import videoRoute from "./routes/video";


dotenv.config();

const app = express();
app.use(cookieParser());
app.use(cors({
  origin:  process.env.CLIENT_URL || "http://localhost:3000", 
  credentials: true,               
}));

app.use((req, res, next) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  next();
});
app.use(session({
  secret: process.env.SESSION_SECRET || "some-secret",
  resave: false,
  saveUninitialized: true, // must be true to store state temporarily
  cookie: { secure: false }, // HTTPS: true
}));
app.use(passport.initialize());
app.use(passport.session());

// Serve static HLS files
app.use("/hls", express.static(path.join(__dirname, "public", "hls")));
console.log("Serving HLS files from:", path.join(__dirname, "public", "hls"));

passport.serializeUser((user: any, done) => {
  // store only the user ID in session
  done(null, user.id);
});

passport.deserializeUser(async (id: string, done) => {
  try {
    const result = await pool.query("SELECT * FROM users WHERE id = $1", [id]);
    const user = result.rows[0];
    done(null, user);
  } catch (err) {
    done(err);
  }
});

app.use(express.json());
app.use(cookieParser());

app.use("/video", videoRoute);
app.use("/signup", signupRoute);
app.use("/login", loginRoute);

app.get("/", (req, res) => {
  res.send("Server is alive!");
});


const PORT = 3001;
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
