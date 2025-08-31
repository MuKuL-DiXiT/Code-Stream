import { Pool } from "pg";
import dotenv from "dotenv";
dotenv.config();

const pool = new Pool({
  user: "mukuldixit",
  host: "localhost",
  database: "codestream",
  password: process.env.DB_PASSWORD,
  port: 5432,
});

async function getUsers() {
  try {
    const res = await pool.query("SELECT * FROM users");
    console.log("Database connected successfully");
  } catch (err) {
    console.error("Error querying database:", err);
  }
}

getUsers();
export { pool };
