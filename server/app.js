import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { accounts } from "./account.js";
import { recommend } from "./matches.js";

const request = z.object({
  exam: z.enum(["JEE Main", "JEE Advanced"]),
  rank: z.number().int().min(1).max(3000000),
  category: z.enum(["OPEN", "OBC-NCL", "EWS", "SC", "ST"]),
  course: z.string().trim().max(180).default(""),
});

export function createApp(db, { origin, production = false, dev = false, guestOnly = false } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    helmet({
      strictTransportSecurity: production,
      contentSecurityPolicy: dev
        ? false
        : {
            directives: {
              "upgrade-insecure-requests": production ? [] : null,
              "img-src": ["'self'", "data:", "https:"],
              "form-action": ["'self'"],
            },
          },
    }),
  );
  const api = express.Router();
  app.use("/api", api);
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!["GET", "HEAD"].includes(req.method)) {
      const expected = origin || req.protocol + "://" + req.get("host");
      if (
        (req.get("origin") && req.get("origin") !== expected) ||
        req.get("sec-fetch-site") === "cross-site"
      )
        return res.status(403).json({ error: "Use the same site to make changes." });
      if (!req.is("application/json")) return res.status(415).json({ error: "Expected JSON." });
    }
    next();
  });
  api.use(
    rateLimit({
      windowMs: 60000,
      limit: 180,
      legacyHeaders: false,
      standardHeaders: true,
      message: { error: "Too many requests. Try again in a minute." },
    }),
  );
  api.use(express.json({ limit: "128kb" }));
  api.get("/health", async (req, res) => {
    await db.query('SELECT "shortName" FROM "College" LIMIT 1');
    res.json({ status: "ok" });
  });
  if (guestOnly) {
    api.get("/me", (req, res) => res.json({ user: null, saved: [], history: [], comparisons: [] }));
    api.post(["/login", "/register"], (req, res) =>
      res.status(503).json({ error: "Accounts require a database. You can explore and save colleges on this device." }),
    );
  } else {
    accounts(api, db, production);
  }
  api.get("/colleges", async (req, res) => {
    const result = await db.query(`SELECT c.id, c.name, COALESCE(c."shortName", c.name) AS "shortName",
      c.family, c.location, c.state, c.fees, c.overview, c."establishedYear", c."nirfRanking",
      c.website, c.images[1] AS image,
      COALESCE((SELECT json_agg(json_build_object('id',p.id,'name',p.name,'exam',p.eligibility,
        'closing', (SELECT "closingRank" FROM "Cutoff" k WHERE k."courseId"=p.id AND k.category='OPEN'
          ORDER BY k.year DESC LIMIT 1)) ORDER BY p.name)
        FROM "Course" p WHERE p."collegeId"=c.id), '[]'::json) AS courses
      FROM "College" c ORDER BY c."nirfRanking" NULLS LAST,c.name`);
    res.json(result.rows);
  });
  api.get("/colleges/:id/cutoffs", async (req, res) => {
    const id = z.number().int().positive().max(2147483647).parse(Number(req.params.id));
    const result = await db.query(
      `SELECT "courseId",category,year,"openingRank","closingRank" FROM "Cutoff"
      WHERE "collegeId"=$1 ORDER BY year DESC`,
      [id],
    );
    res.json(result.rows);
  });
  api.post("/predict", async (req, res) => {
    const { exam, rank, category, course } = request.parse(req.body);
    const result = await db.query(
      `SELECT k."collegeId",k."courseId",p.name AS course,k.year,k."closingRank"
      FROM "Cutoff" k JOIN "Course" p ON p.id=k."courseId" AND p."collegeId"=k."collegeId"
      JOIN "Exam" e ON e.id=k."examId" WHERE e.name=$1 AND k.category=$2 AND ($3='' OR p.name=$3)
      AND k.year BETWEEN 2023 AND 2025 ORDER BY k.year DESC,k."courseId"`,
      [exam, category, course],
    );
    const matches = recommend(result.rows, rank);
    if (req.user) {
      const summary = {
        course,
        results: matches.map(({ collegeId, courseId, band }) => ({ collegeId, courseId, band })),
      };
      await db.query(
        `INSERT INTO "PredictorSession" ("userId",exam,rank,category,"recommendedColleges")
        VALUES ($1,$2,$3,$4,$5::jsonb)`,
        [req.user.id, exam, rank, category, JSON.stringify(summary)],
      );
    }
    res.json(matches);
  });
  api.use((req, res) => res.status(404).json({ error: "Unknown endpoint." }));
  api.use((err, req, res, next) => {
    if (err instanceof z.ZodError || err.type === "entity.parse.failed")
      return res.status(400).json({ error: "Check the values you entered." });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "Request too large." });
    if (err.code === "23505")
      return res.status(409).json({ error: "That email is already registered. Try signing in." });
    if (err.code === "23503")
      return res.status(404).json({ error: "This record is no longer available." });
    console.error("API request failed", req.method, req.path, err.code ?? err.name);
    res.status(500).json({ error: "The server could not complete your request. Please retry." });
  });
  return app;
}
