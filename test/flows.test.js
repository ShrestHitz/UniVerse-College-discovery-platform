import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { connect } from "../server/db.js";
import { createApp } from "../server/app.js";
import { recommend } from "../server/matches.js";
import { seed } from "../prisma/catalog.js";

let db, server, origin;
before(async () => {
  db = await connect({ directory: "memory://" });
  server = createApp(db).listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  server?.close();
  await db?.close();
});
async function request(path, method = "GET", body, cookie = "", extra = {}) {
  const response = await fetch(origin + "/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", cookie, ...extra },
    body: body ? JSON.stringify(body) : undefined,
  });
  const session = response.headers.get("set-cookie")?.split(";")[0];
  const data = await response.json();
  return { status: response.status, data, session };
}
const example = {
  exam: "JEE Advanced",
  rank: 170,
  category: "OPEN",
  course: "Computer Science and Engineering",
};
test("seed can run twice and JoSAA records stay aligned with the catalogue", async () => {
  assert.equal(await seed(db), 0);
  const { data } = await request("colleges");
  assert.equal(data.length, 22);
  assert.equal(data[0].shortName, "IIT Madras");
  const cse = data[0].courses.find((p) => p.name === example.course);
  assert.equal(cse.closing, 171);
  const { data: ranks } = await request("colleges/" + data[0].id + "/cutoffs");
  assert.deepEqual(
    ranks.filter((r) => r.courseId === cse.id && r.category === "OPEN").map((r) => r.closingRank),
    [171, 159, 148],
  );
  const { data: matches } = await request("predict", "POST", example);
  assert.equal(matches[0].collegeId, data[0].id);
  assert.equal(matches[0].yearsMet, 1);
  assert.equal(matches[0].gap, 1);
  const main = await request("predict", "POST", { ...example, exam: "JEE Main" });
  assert(main.data.length > 0);
  assert(main.data.every((m) => data.find((c) => c.id === m.collegeId).family !== "IIT"));
});
test("rank boundaries and missing history", () => {
  const records = [2024, 2025].map((year) => ({ courseId: 1, collegeId: 1, year, closingRank: 100 }));
  assert.equal(recommend(records, 85)[0].band, "Consistent");
  assert.equal(recommend(records, 100)[0].band, "Target");
  assert.equal(recommend(records, 115)[0].band, "Reach");
  assert.equal(recommend(records, 116).length, 0);
  assert.equal(recommend(records.slice(1), 1)[0].band, "Target");
});
test("rejects invalid inputs and cross-site writes", async () => {
  assert.equal((await request("predict", "POST", { ...example, rank: 0 })).status, 400);
  assert.equal((await request("predict", "POST", { ...example, rank: 1.5 })).status, 400);
  assert.equal(
    (await request("predict", "POST", example, "", { origin: "https://example.org" })).status,
    403,
  );
  assert.equal((await request("saved", "PUT", { collegeId: 1, note: "" })).status, 401);
});
test("accounts isolate notes, comparisons and history across sign-in and logout", async () => {
  const credentials = { email: "test@example.org", name: "Student", password: "long-example-password" };
  const { session, status, data } = await request("register", "POST", credentials);
  assert.equal(status, 200);
  assert.ok(session);
  assert.equal(data.password, undefined);
  assert.equal((await request("register", "POST", credentials)).status, 409);
  const other = await request("register", "POST", { ...credentials, email: "second@example.org" });
  const me = async (token) => (await request("me", "GET", undefined, token)).data;
  const saved = { collegeId: 1, note: "Only visible to this user" };
  assert.equal((await request("saved", "PUT", saved, session)).status, 200);
  await request(
    "saved/import",
    "POST",
    [
      { collegeId: 1, note: "" },
      { collegeId: 2, note: "another" },
    ],
    session,
  );
  await request("predict", "POST", example, session);
  const selection = { ids: [2, 1], course: example.course, living: 8500 };
  const comparison = await request("comparisons", "POST", selection, session);
  assert.equal(comparison.status, 200);
  await request("comparisons", "POST", selection, session);
  await request("comparisons/" + comparison.data.id, "DELETE", {}, other.session);
  assert.equal(
    (await request("comparisons", "POST", { ...selection, ids: [1, 99999] }, session)).status,
    404,
  );
  const first = await me(session);
  assert.equal(first.saved.length, 2);
  assert.deepEqual(
    first.saved.find((item) => item.collegeId === 1),
    saved,
  );
  assert.equal(first.history.length, 1);
  assert.deepEqual(first.comparisons, [{ ...selection, id: comparison.data.id }]);
  const second = await me(other.session);
  assert.deepEqual([second.saved, second.history, second.comparisons], [[], [], []]);
  await request("logout", "POST", {}, session);
  assert.equal((await me(session)).user, null);
  assert.equal(
    (await request("login", "POST", { ...credentials, password: "other-password" })).status,
    401,
  );
  const login = await request("login", "POST", credentials);
  assert.equal(login.status, 200);
  await request("comparisons/" + comparison.data.id, "DELETE", {}, login.session);
  await request("saved/1", "DELETE", {}, login.session);
  const again = await me(login.session);
  assert.equal(again.saved.length, 1);
  assert.equal(again.comparisons.length, 0);
});
