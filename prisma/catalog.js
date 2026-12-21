import { readFile } from "node:fs/promises";

export async function seed(db) {
  const colleges = JSON.parse(await readFile(new URL("./catalog.json", import.meta.url), "utf8"));
  return db.transaction(async (tx) => {
    await tx.query('LOCK TABLE "College", "Exam" IN SHARE ROW EXCLUSIVE MODE');
    const exams = new Map();
    for (const [name, body] of [
      ["JEE Advanced", "IITs"],
      ["JEE Main", "NTA"],
    ]) {
      const previous = await tx.query('SELECT id FROM "Exam" WHERE name=$1 LIMIT 1', [name]);
      const exam =
        previous.rows[0] ??
        (
          await tx.query(
            'INSERT INTO "Exam" (name, "conductingBody", eligibility, syllabus) VALUES ($1,$2,$3,$4) RETURNING id',
            [name, body, "See the current exam bulletin", "Physics, Chemistry and Mathematics"],
          )
        ).rows[0];
      exams.set(name, exam.id);
    }
    let inserted = 0;
    for (const college of colleges) {
      const {
        name,
        shortName,
        family,
        location,
        state,
        fees,
        overview,
        establishedYear,
        nirfRanking,
        website,
        photo,
        programs,
      } = college;
      const existing = await tx.query('SELECT id FROM "College" WHERE name=$1 LIMIT 1', [name]);
      if (existing.rows.length) continue;
      const {
        rows: [entry],
      } = await tx.query(
        `INSERT INTO "College" (name, "shortName", family, location, state, type, fees, overview,
          "establishedYear", "nirfRanking", website, images)
         VALUES ($1,$2,$3,$4,$5,'government',$6,$7,$8,$9,$10,ARRAY[$11::text]) RETURNING id`,
        [
          name,
          shortName,
          family,
          location,
          state,
          fees,
          overview,
          establishedYear,
          nirfRanking,
          website,
          "/assets/" + photo,
        ],
      );
      const exam = family === "IIT" ? "JEE Advanced" : "JEE Main";
      const courses = await tx.query(
        `INSERT INTO "Course" ("collegeId", name, duration, fees, eligibility)
         SELECT $1, value, '4 years', $2, $3 FROM json_array_elements_text($4::json) RETURNING id, name`,
        [entry.id, fees, exam, JSON.stringify(Object.keys(programs))],
      );
      const ranks = courses.rows.flatMap((course) =>
        programs[course.name].map(([year, category, opening, closing]) => ({
          course: course.id,
          year,
          category,
          opening,
          closing,
        })),
      );
      await tx.query(
        `INSERT INTO "Cutoff" ("collegeId","courseId","examId",category,"openingRank","closingRank",year)
         SELECT $1, course, $2, category, opening, closing, year
         FROM json_to_recordset($3::json) AS data(course int, year int, category text, opening int, closing int)`,
        [entry.id, exams.get(exam), JSON.stringify(ranks)],
      );
      inserted++;
    }
    return inserted;
  });
}
