// Hold exam, seat pool and category constant. A rank is better when its number is smaller.
export function recommend(rows, rank) {
  const courses = new Map();
  for (const row of rows) {
    const { collegeId, courseId, course, year, closingRank } = row;
    if (!courses.has(courseId)) courses.set(courseId, { collegeId, courseId, course, history: [] });
    courses.get(courseId).history.push({ year, closingRank });
  }

  const matches = [];
  for (const course of courses.values()) {
    const history = course.history.sort((a, b) => b.year - a.year);
    const latest = history[0].closingRank;
    const yearsMet = history.filter((item) => rank <= item.closingRank).length;
    const gap = latest - rank;
    // Limit stretches to courses within 15% of the latest closing rank.
    if (gap < -latest * 0.15) continue;
    let band = "Target";
    if (gap < 0) band = "Reach";
    else if (history.length >= 2 && yearsMet === history.length && gap >= latest * 0.15)
      band = "Consistent";
    matches.push({ ...course, yearsMet, gap, band });
  }
  return matches.sort(
    (a, b) => Number(a.gap < 0) - Number(b.gap < 0) || Math.abs(a.gap) - Math.abs(b.gap),
  );
}
