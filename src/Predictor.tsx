import { useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, History, ArrowUpRight } from "lucide-react";
import {
  api,
  categories,
  useWorkspace,
  programmeNames,
  type Query,
  type Match,
  number,
  errorText,
  quota,
} from "./model";
import { SaveButton, CompareButton, Photo, Empty } from "./ui";

export function Predictor() {
  const { colleges, history, record } = useWorkspace();
  const [params] = useSearchParams();
  const [exam, setExam] = useState(params.get("exam") === "JEE Main" ? "JEE Main" : "JEE Advanced");
  const [category, setCategory] = useState(
    categories.find((c) => c === params.get("category")) || "OPEN",
  );
  const [rank, setRank] = useState("");
  const options = programmeNames(colleges.filter((c) => c.courses[0]?.exam === exam));
  const [course, setCourse] = useState(options.find((p) => p === params.get("course")) || "");
  const [result, setResult] = useState<{ query: Query; matches: Match[] }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(8);
  const [band, setBand] = useState("All");
  const [priority, setPriority] = useState("Closest cutoff");
  const [unique, setUnique] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  async function predict(query: Query) {
    setLoading(true);
    setError("");
    try {
      const matches = await api<Match[]>("predict", "POST", query);
      setResult({ query, matches });
      setLimit(8);
      setBand("All");
      record(query);
      requestAnimationFrame(() =>
        results.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  }
  function repeat(query: Query) {
    setExam(query.exam);
    setCategory(query.category);
    setCourse(query.course || "");
    setRank(String(query.rank));
    void predict({ ...query, course: query.course || "" });
  }
  const schools = new Map(colleges.map((c) => [c.id, c]));
  const grouped = result?.matches.filter((m) => band === "All" || m.band === band) ?? [];
  if (priority === "Lowest tuition")
    grouped.sort(
      (a, b) =>
        (schools.get(a.collegeId)?.fees ?? Infinity) - (schools.get(b.collegeId)?.fees ?? Infinity),
    );
  if (priority === "NIRF rank")
    grouped.sort(
      (a, b) =>
        (schools.get(a.collegeId)?.nirfRanking ?? Infinity) -
        (schools.get(b.collegeId)?.nirfRanking ?? Infinity),
    );
  if (priority === "Most consistent") grouped.sort((a, b) => b.yearsMet - a.yearsMet);
  const seen = new Set<number>();
  const choices = unique
    ? grouped.filter((m) => {
        if (seen.has(m.collegeId)) return false;
        seen.add(m.collegeId);
        return true;
      })
    : grouped;
  return (
    <div className="wrap page">
      <h1>Rank predictor</h1>
      <p className="lead">See where your rank falls against three years of JoSAA closing ranks.</p>
      <div className="predict-layout">
        <div>
          <form
            className="panel stack"
            onSubmit={(e) => {
              e.preventDefault();
              void predict({ exam, rank: Number(rank), category, course });
            }}
          >
            <label>
              Entrance exam
              <select
                value={exam}
                onChange={(e) => {
                  setExam(e.target.value);
                  setCourse("");
                }}
              >
                <option>JEE Advanced</option>
                <option>JEE Main</option>
              </select>
            </label>
            <label>
              Seat type
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              {category === "OPEN" ? "Common rank (CRL)" : category + " category rank"}
              <input
                required
                type="number"
                placeholder="Enter rank"
                min={1}
                max={3000000}
                step={1}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
              />
            </label>
            <label>
              B.Tech programme
              <select value={course} onChange={(e) => setCourse(e.target.value)}>
                <option value="">All programmes</option>
                {options.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button className="btn" disabled={loading}>
              {loading ? "Checking ranks…" : "Find matches"} <ArrowRight />
            </button>
          </form>
          {history.length > 0 && (
            <section className="recent">
              <h3>
                <History />
                Recent searches
              </h3>
              {history.map((item, i) => (
                <button key={i} disabled={loading} onClick={() => repeat(item)}>
                  {item.exam} · {item.category} · {number(item.rank)}
                  <small>{item.course || "All programmes"}</small>
                </button>
              ))}
            </section>
          )}
        </div>
        <div ref={results} className="predictions">
          {result && (
            <>
              <h2>{result.matches.length} programme matches</h2>
              <p>
                {result.query.exam} · {result.query.category} · Rank {number(result.query.rank)} ·{" "}
                {result.query.course || "All programmes"}
              </p>
              {result.matches.length > 0 ? (
                <div className="bands">
                  {["All", "Consistent", "Target", "Reach"].map((b) => (
                    <button
                      key={b}
                      className={"filter-btn " + (band === b ? "active" : "")}
                      onClick={() => {
                        setBand(b);
                        setLimit(8);
                      }}
                    >
                      {b} (
                      {b === "All"
                        ? result.matches.length
                        : result.matches.filter((m) => m.band === b).length}
                      )
                    </button>
                  ))}
                </div>
              ) : null}
              {choices.length > 0 && (
                <div className="priorities">
                  <label>
                    Prioritise{" "}
                    <select value={priority} onChange={(e) => setPriority(e.target.value)}>
                      {["Closest cutoff", "Most consistent", "Lowest tuition", "NIRF rank"].map(
                        (label) => (
                          <option key={label}>{label}</option>
                        ),
                      )}
                    </select>
                  </label>
                  {!result.query.course && (
                    <label>
                      <input
                        type="checkbox"
                        checked={unique}
                        onChange={(e) => setUnique(e.target.checked)}
                      />
                      One per college
                    </label>
                  )}
                </div>
              )}
              {!choices.length && (
                <Empty
                  title="No matches in this range"
                  action={
                    band !== "All" ? (
                      <button className="btn secondary" onClick={() => setBand("All")}>
                        Show all bands
                      </button>
                    ) : result.query.course ? (
                      <button
                        className="btn secondary"
                        disabled={loading}
                        onClick={() => repeat({ ...result.query, course: "" })}
                      >
                        Check all programmes
                      </button>
                    ) : undefined
                  }
                >
                  Try a broader programme selection or another band. This directory covers selected
                  institutes.
                </Empty>
              )}
              {choices.slice(0, limit).map((m) => {
                const c = schools.get(m.collegeId)!;
                const latest = m.history[0];
                return (
                  <article className="match" key={m.courseId}>
                    <div className="match-title">
                      <Photo college={c} />
                      <div>
                        <Link
                          to={`/college/${c.id}?course=${m.courseId}&category=${result.query.category}`}
                        >
                          {c.shortName} <ArrowUpRight size={17} />
                        </Link>
                        <p>{m.course}</p>
                      </div>
                      <SaveButton college={c} />
                    </div>
                    <p>
                      <strong className={"band " + m.band}>{m.band}</strong> {quota(c)} · Met{" "}
                      {m.yearsMet} of {m.history.length} cutoffs
                    </p>
                    <div className="past">
                      {[2023, 2024, 2025].map((y) => {
                        const year = m.history.find((row) => row.year === y);
                        return (
                          <div key={y}>
                            <small>{y} closing rank</small>
                            <strong>{year ? number(year.closingRank) : "—"}</strong>
                          </div>
                        );
                      })}
                    </div>
                    <div className="match-info">
                      <span>
                        {m.gap
                          ? number(Math.abs(m.gap)) +
                            (Math.abs(m.gap) === 1 ? " place " : " places ") +
                            (m.gap > 0 ? "inside" : "outside")
                          : "Exactly at"}{" "}
                        the {latest.year} cutoff
                      </span>
                      <CompareButton college={c} />
                    </div>
                    {priority === "Lowest tuition" && (
                      <p>{c.fees ? "Annual tuition ₹" + number(c.fees) : "Tuition unavailable"}</p>
                    )}
                    {priority === "NIRF rank" && (
                      <p>{c.nirfRanking ? "NIRF Engineering #" + c.nirfRanking : "Rank unavailable"}</p>
                    )}
                  </article>
                );
              })}
              {choices.length > limit && (
                <button className="btn secondary more" onClick={() => setLimit(limit + 8)}>
                  Show more matches
                </button>
              )}
            </>
          )}
          <section className="method panel">
            <h2>How matches work</h2>
            <p>
              Use your exam’s common rank for OPEN seats or the corresponding category rank for reserved
              seats. Lower ranks are better.
            </p>
            <dl>
              <div>
                <dt className="band Consistent">Consistent</dt>
                <dd>
                  Met every recorded cutoff across at least two years, with a margin of 15% or more in
                  the latest year.
                </dd>
              </div>
              <div>
                <dt className="band Target">Target</dt>
                <dd>
                  Met the most recent cutoff with a smaller margin, a mixed record or limited history.
                </dd>
              </div>
              <div>
                <dt className="band Reach">Reach</dt>
                <dd>Missed the latest closing rank by up to 15%. Larger gaps are excluded.</dd>
              </div>
            </dl>
            <p>
              Based on 2023–25 gender-neutral seats, All India for IITs and IIITs and Other State for
              NITs. Historical matches cannot guarantee admission.{" "}
              <Link to="/sources">Sources and coverage</Link>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
