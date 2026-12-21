import { createApp } from "../server/app.js";
import { connect } from "../server/db.js";

const url = process.env.DATABASE_URL;
let appPromise;

async function start() {
  const db = await connect({ url, directory: "memory://" });
  const app = createApp(db, { production: true, guestOnly: !url });
  app.set("trust proxy", 1);
  return app;
}

export default async function handler(req, res) {
  const request = new URL(req.url, "http://localhost");
  const route = request.searchParams.get("__route");
  if (request.pathname === "/api" && route !== null) {
    request.pathname = "/api/" + route;
    request.searchParams.delete("__route");
    req.url = request.pathname + request.search;
  }

  appPromise ??= start().catch((error) => {
    appPromise = undefined;
    throw error;
  });
  let app;
  try {
    app = await appPromise;
  } catch (error) {
    console.error("UniVerse API initialization failed", error.code ?? error.name);
    res.writeHead(503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ error: "UniVerse is temporarily unavailable. Please try again." }));
    return;
  }
  return app(req, res);
}
