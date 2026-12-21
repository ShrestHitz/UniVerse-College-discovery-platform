import "dotenv/config";
import express from "express";
import { resolve } from "node:path";
import { connect } from "./db.js";
import { createApp } from "./app.js";

const production = process.env.NODE_ENV === "production";
const dev = process.argv.includes("--dev") && !production;
const origin = process.env.APP_ORIGIN;
const remote = production || process.env.DB_MODE === "postgres";
if (remote && !process.env.DATABASE_URL) throw new Error("Set DATABASE_URL for PostgreSQL.");
if (production && !origin?.startsWith("https://"))
  throw new Error("Set APP_ORIGIN to the public HTTPS origin.");

const db = await connect({ url: remote ? process.env.DATABASE_URL : undefined });
const app = createApp(db, { origin, production, dev });
if (production && process.env.TRUST_PROXY_HOPS)
  app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS));
let vite;
if (dev) {
  const { createServer } = await import("vite");
  vite = await createServer({
    server: {
      middlewareMode: true,
      fs: {
        deny: [".env*", "**/.git/**", "**/.data/**", "**/.artifacts/**", "**/server/**", "**/prisma/**"],
      },
    },
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static("dist", { index: false }));
  app.get(/.*/, (req, res) => {
    if (req.path.startsWith("/assets/")) return res.sendStatus(404);
    res.sendFile(resolve("dist/index.html"));
  });
}

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || (production ? "0.0.0.0" : "127.0.0.1");
const server = app.listen(port, host, () => console.log(`UniVerse running at http://${host}:${port}`));
async function close() {
  await vite?.close();
  server.close(async () => {
    await db.close();
    process.exit(0);
  });
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
