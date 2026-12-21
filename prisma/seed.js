import "dotenv/config";
import { connect } from "../server/db.js";
import { seed } from "./catalog.js";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL for the PostgreSQL seed.");
const db = await connect({ url: process.env.DATABASE_URL });
try {
  console.log("Colleges added", await seed(db));
} finally {
  await db.close();
}
