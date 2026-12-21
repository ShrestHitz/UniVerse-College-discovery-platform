import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

const derive = promisify(scrypt);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const lifetime = 14 * 86400000;
const credentials = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(10).max(128),
});
const signup = credentials.extend({ name: z.string().trim().min(1).max(60) });
const collegeId = z.number().int().positive().max(2147483647);
const saved = z.object({ collegeId, note: z.string().max(1000) });

async function key(password, salt) {
  return derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
}

export function accounts(api, db, secure) {
  const cookie = { httpOnly: true, secure, sameSite: "lax", path: "/" };
  const limit = rateLimit({
    windowMs: 15 * 60000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again in 15 minutes." },
  });

  api.use(async (req, res, next) => {
    const token = req.headers.cookie?.match(/(?:^|;\s*)uv_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (token) {
      req.tokenHash = digest(token);
      req.user = (
        await db.query(
          `SELECT u.id, u.name, u.email FROM "User" u JOIN "AuthSession" s
        ON u.id=s."userId" WHERE s."tokenHash"=$1 AND s."expiresAt" > NOW() AT TIME ZONE 'UTC'`,
          [req.tokenHash],
        )
      ).rows[0];
    }
    next();
  });

  const required = (req, res, next) =>
    req.user ? next() : res.status(401).json({ error: "Sign in again to continue." });
  api.post(["/register", "/login"], limit, async (req, res) => {
    const register = req.path === "/register";
    const { name, email, password } = (register ? signup : credentials).parse(req.body);
    const token = randomBytes(32).toString("hex");
    const salt = randomBytes(16).toString("hex");
    const existing = register
      ? null
      : (await db.query('SELECT id,name,email,password FROM "User" WHERE email=$1', [email])).rows[0];
    const [storedSalt, hash] = existing?.password.split(":") ?? [];
    const derived = await key(password, storedSalt || salt);
    const expected = Buffer.from(hash ?? "", "hex");
    if (
      !register &&
      (!existing || expected.length !== derived.length || !timingSafeEqual(expected, derived))
    ) {
      return res.status(401).json({ error: "Check your email and password." });
    }
    const user = await db.transaction(async (tx) => {
      const profile = register
        ? (
            await tx.query(
              'INSERT INTO "User" (name,email,password) VALUES ($1,$2,$3) RETURNING id,name,email',
              [name, email, salt + ":" + derived.toString("hex")],
            )
          ).rows[0]
        : existing;
      await tx.query(
        `DELETE FROM "AuthSession" WHERE "expiresAt" <= NOW() AT TIME ZONE 'UTC' OR "tokenHash"=$1`,
        [req.tokenHash ?? null],
      );
      await tx.query(`INSERT INTO "AuthSession" ("tokenHash","userId","expiresAt") VALUES ($1,$2,$3)`, [
        digest(token),
        profile.id,
        new Date(Date.now() + lifetime).toISOString(),
      ]);
      return { name: profile.name, email: profile.email };
    });
    res.cookie("uv_session", token, { ...cookie, maxAge: lifetime }).json(user);
  });

  api.post("/logout", async (req, res) => {
    if (req.tokenHash) await db.query('DELETE FROM "AuthSession" WHERE "tokenHash"=$1', [req.tokenHash]);
    res.clearCookie("uv_session", cookie).json({ ok: true });
  });

  api.get("/me", async (req, res) => {
    if (!req.user) return res.json({ user: null, saved: [], history: [], comparisons: [] });
    const { id, name, email } = req.user;
    const saved = await db.query(
      'SELECT "collegeId",note FROM "SavedCollege" WHERE "userId"=$1 ORDER BY id DESC',
      [id],
    );
    const history = await db.query(
      `SELECT exam, rank, category, "createdAt", "recommendedColleges"->>'course' AS course
      FROM "PredictorSession" WHERE "userId"=$1 ORDER BY "createdAt" DESC LIMIT 5`,
      [id],
    );
    const comparisons = await db.query(
      `SELECT c.id,c.course,c.living,
      array_agg(i."collegeId" ORDER BY i.id) AS ids
      FROM "Comparison" c JOIN "ComparisonItem" i ON i."comparisonId"=c.id
      WHERE c."userId"=$1 GROUP BY c.id ORDER BY c."createdAt" DESC`,
      [id],
    );
    res.json({
      user: { name, email },
      saved: saved.rows,
      history: history.rows,
      comparisons: comparisons.rows,
    });
  });

  api.post("/comparisons", required, async (req, res) => {
    const { ids, course, living } = z
      .object({
        ids: z
          .array(collegeId)
          .min(2)
          .max(3)
          .refine((ids) => new Set(ids).size === ids.length),
        course: z.string().trim().min(1).max(180),
        living: z.number().int().min(0).max(40000).multipleOf(500),
      })
      .parse(req.body);
    const known = await db.query(
      'SELECT 1 FROM "Course" WHERE "collegeId" = ANY($1::int[]) AND name=$2 LIMIT 1',
      [ids, course],
    );
    if (!known.rows.length) return res.status(400).json({ error: "Select an available programme." });
    const id = await db.transaction(async (tx) => {
      const inserted = await tx.query(
        `INSERT INTO "Comparison" ("userId",course,living,selection)
        VALUES ($1,$2,$3,$4) ON CONFLICT ("userId",selection) DO NOTHING RETURNING id`,
        [req.user.id, course, living, JSON.stringify([ids, course, living])],
      );
      if (!inserted.rows.length) return null;
      const id = inserted.rows[0].id;
      for (const college of ids)
        await tx.query('INSERT INTO "ComparisonItem" ("comparisonId","collegeId") VALUES ($1,$2)', [
          id,
          college,
        ]);
      return id;
    });
    res.json({ id });
  });
  api.delete("/comparisons/:id", required, async (req, res) => {
    const id = collegeId.parse(Number(req.params.id));
    await db.transaction(async (tx) => {
      const own = await tx.query('SELECT id FROM "Comparison" WHERE id=$1 AND "userId"=$2 FOR UPDATE', [
        id,
        req.user.id,
      ]);
      if (!own.rows.length) return;
      await tx.query('DELETE FROM "ComparisonItem" WHERE "comparisonId"=$1', [id]);
      await tx.query('DELETE FROM "Comparison" WHERE id=$1', [id]);
    });
    res.json({ ok: true });
  });

  api.put("/saved", required, async (req, res) => {
    const { collegeId, note } = saved.parse(req.body);
    await db.query(
      `INSERT INTO "SavedCollege" ("userId","collegeId",note) VALUES ($1,$2,$3)
      ON CONFLICT ("userId","collegeId") DO UPDATE SET note = EXCLUDED.note`,
      [req.user.id, collegeId, note],
    );
    res.json({ collegeId, note });
  });
  api.post("/saved/import", required, async (req, res) => {
    const entries = z.array(saved).max(100).parse(req.body);
    await db.query(
      `INSERT INTO "SavedCollege" ("userId","collegeId",note)
      SELECT $1,c.id,entry.note FROM json_to_recordset($2::json) AS entry("collegeId" int,note text)
      JOIN "College" c ON c.id=entry."collegeId"
      ON CONFLICT ("userId","collegeId") DO UPDATE SET note=EXCLUDED.note
      WHERE "SavedCollege".note='' AND EXCLUDED.note<>''`,
      [req.user.id, JSON.stringify(entries)],
    );
    res.json({ ok: true });
  });
  api.delete("/saved/:id", required, async (req, res) => {
    const id = collegeId.parse(Number(req.params.id));
    await db.query('DELETE FROM "SavedCollege" WHERE "userId"=$1 AND "collegeId"=$2', [req.user.id, id]);
    res.json({ ok: true });
  });
}
