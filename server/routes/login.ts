import express from "express";
import passport from "passport";
import { Strategy as GoogleStrategy, Profile } from "passport-google-oauth20";
import { pool } from "../config/db";
import { loginUser, logoutUser, googleCallback } from "../controller/AuthController";

const router = express.Router();

// ----- Local login/logout -----
router.post("/", loginUser);
router.post("/logout", logoutUser);

// ----- Google Strategy -----
passport.use(new GoogleStrategy({ clientID: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, callbackURL: process.env.GOOGLE_CALLBACK_URL, }, async (accessToken: string, refreshToken: string, profile: Profile, done: (err: any, user?: any) => void) => { try { const user = await pool.query("select * from users where email =$1", [profile.emails![0].value]); if (user.rows.length) { return done(null, user.rows[0]); } else { const newUser = await pool.query("insert into users (google_id, name, email) values ($1, $2, $3) returning *", [profile.id, profile.displayName, profile.emails![0].value]); return done(null, newUser.rows[0]); } } catch (err) { return done(err, null); } }));

// ----- Google Auth Routes -----
router.get("/google", passport.authenticate("google", { scope: ["profile", "email"] }));
router.get("/google/callback", passport.authenticate("google", { failureRedirect: "/", session: false }), googleCallback);

export default router;
