import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, ArrowRight, Link2, MapPin, Plus, X } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  useWorkspace,
  api,
  type Cutoff,
  type College,
  money,
  categories,
  number,
  quota,
  programmeNames,
  josaa,
  nirf,
  cse,
  compareUrl,
  errorText,
} from "./model";
import { Photo, SaveButton, CompareButton, Empty, SourcesNote } from "./ui";
import credits from "./credits.json";

export function Details() {
  const { colleges } = useWorkspace();
  const { id } = useParams();
  const college = colleges.find((c) => c.id === Number(id));
  if (!college) return <Empty title="College unavailable">Choose a college from the directory.</Empty>;
  return (
    <div className="wrap page">
      <Link to="/" className="text-link back">
        <ArrowLeft />
        Explore colleges
      </Link>
      <section className="profile">
        <div className="profile-photo">
          <Photo college={college} />
        </div>
        <div>
          <p className="pin">
            <MapPin />
            {college.location}, {college.state} · Est. {college.establishedYear}
          </p>
          <h1>{college.shortName}</h1>
          <h3>{college.name}</h3>
          <p>{college.overview}</p>
          <div className="actions">
            <SaveButton college={college} large />
            <CompareButton college={college} />
            {college.website && /^https?:\/\//i.test(college.website) && (
              <a href={college.website} target="_blank" rel="noreferrer" className="text-link">
                Official site <ArrowUpRight />
              </a>
            )}
          </div>
        </div>
      </section>
      <dl className="facts">
        <div>
          <dt>NIRF Engineering 2025</dt>
          <dd>{college.nirfRanking ? "#" + college.nirfRanking : "—"}</dd>
        </div>
        <div>
          <dt>Annual tuition</dt>
          <dd>{money(college.fees)}</dd>
        </div>
        <div>
          <dt>B.Tech programmes</dt>
          <dd>{college.courses.length}</dd>
        </div>
        <div>
          <dt>Entrance exam</dt>
          <dd>{college.courses[0]?.exam ?? "—"}</dd>
        </div>
      </dl>
      {college.courses.length > 0 && <Cutoffs college={college} />}
      <SourcesNote />
    </div>
  );
}

function Cutoffs({ college }: { college: College }) {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Cutoff[]>();
  const [failed, setFailed] = useState(false);
  const category = categories.find((c) => c === params.get("category")) || "OPEN";
  const course =
    college.courses.find((c) => c.id === Number(params.get("course"))) ??
    cse(college) ??
    college.courses[0];
  useEffect(() => {
    const ctrl = new AbortController();
    api<Cutoff[]>("colleges/" + college.id + "/cutoffs", "GET", undefined, ctrl.signal)
      .then(setData)
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true);
      });
    return () => ctrl.abort();
  }, [college.id]);
  const rows = data?.filter((r) => r.category === category && r.courseId === course.id) ?? [];
  const max = Math.max(...rows.map((r) => r.closingRank));
  function update(courseId: number, category: string) {
    setParams({ course: String(courseId), category }, { replace: true, preventScrollReset: true });
  }
  return (
    <section className="panel">
      <h2>Cutoff history</h2>
      <p>
        JoSAA final round · {quota(college)} · Gender-neutral ·{" "}
        {category === "OPEN" ? "Common rank list" : "Category rank"}
      </p>
      <div className="fields">
        <label>
          B.Tech programme
          <select value={course.id} onChange={(e) => update(Number(e.target.value), category)}>
            {college.courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Seat type
          <select value={category} onChange={(e) => update(course.id, e.target.value)}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {failed ? (
        <p role="alert">
          Couldn’t load cutoffs.{" "}
          <button className="text-link" onClick={() => location.reload()}>
            Retry
          </button>
        </p>
      ) : !data ? (
        <progress />
      ) : !rows.length ? (
        <p>No matching records for this selection.</p>
      ) : (
        <table className="history">
          <thead>
            <tr>
              <th>Year</th>
              <th>Opening rank</th>
              <th>Closing rank</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year}>
                <th>{row.year}</th>
                <td>{number(row.openingRank)}</td>
                <td>
                  <div>
                    {number(row.closingRank)}
                    <span style={{ width: (row.closingRank / max) * 100 + "%" }} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Link
        className="text-link"
        to={"/predictor?" + new URLSearchParams({ exam: course.exam, category, course: course.name })}
      >
        Check my rank <ArrowRight />
      </Link>
    </section>
  );
}

export function Compare() {
  const { colleges, compare, setCompare, notify, user, auth, refresh, comparisons } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const [pending, setPending] = useState(false);
  const requestedLiving = Number(params.get("living") ?? 10000);
  const living =
    requestedLiving >= 0 && requestedLiving <= 40000 && requestedLiving % 500 === 0
      ? requestedLiving
      : 10000;
  const course = params.get("course") || "Computer Science and Engineering";
  const requested = params.has("ids") ? params.get("ids")!.split(",").map(Number) : compare;
  const ids = [...new Set(requested)].filter((id) => colleges.some((c) => c.id === id)).slice(0, 3);
  const selected = ids.map((id) => colleges.find((c) => c.id === id)!);
  const options = programmeNames(selected);
  const chosen = options.includes(course) ? course : options[0];
  const key = ids.join(",");
  const exists = comparisons.some(
    (item) => item.ids.join(",") === key && item.living === living && item.course === chosen,
  );
  async function saveComparison() {
    if (!user) return auth();
    setPending(true);
    try {
      await api("comparisons", "POST", { ids, course: chosen, living });
      await refresh();
      notify("Comparison saved");
    } catch (error) {
      notify(errorText(error));
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    if (key !== compare.join(",")) setCompare(ids);
  }, [key, compare, setCompare]);
  function update(next: number[]) {
    setCompare(next);
    setParams(
      next.length ? { ids: next.join(","), course: chosen || course, living: String(living) } : {},
      { replace: true },
    );
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + compareUrl(ids, chosen, living));
      notify("Comparison link copied");
    } catch {
      notify("Copy this page’s URL to share your colleges.");
    }
  }
  return (
    <div className="wrap page">
      <div className="page-top">
        <h1>Compare colleges</h1>
        <div className="actions">
          {selected.length > 0 && (
            <button className="btn secondary" onClick={copy}>
              <Link2 />
              Copy link
            </button>
          )}
          {selected.length > 1 &&
            (exists ? (
              <Link className="btn" to="/saved">
                View saved
              </Link>
            ) : (
              <button className="btn" disabled={pending} onClick={saveComparison}>
                {user ? "Save comparison" : "Sign in to save"}
              </button>
            ))}
        </div>
      </div>
      <p className="lead">Choose up to three colleges to compare programmes, cutoffs and cost.</p>
      <div className="picks">
        {selected.map((c) => (
          <div className="pick" key={c.id}>
            <Photo college={c} />
            <Link to={"/college/" + c.id}>{c.shortName}</Link>
            <button
              className="icon"
              aria-label={"Remove " + c.shortName}
              onClick={() => update(ids.filter((id) => id !== c.id))}
            >
              <X />
            </button>
          </div>
        ))}
        {ids.length < 3 && (
          <label className="picker">
            <Plus />
            Add college
            <select
              value=""
              aria-label="Add college"
              onChange={(e) => update([...ids, Number(e.target.value)])}
            >
              <option disabled value="">
                Select college
              </option>
              {colleges
                .filter((c) => !ids.includes(c.id))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortName}
                  </option>
                ))}
            </select>
          </label>
        )}
      </div>
      {selected.length > 0 ? (
        <section className="panel comparison">
          <div className="fields">
            <label>
              Compare a programme
              <select
                value={chosen ?? ""}
                onChange={(e) =>
                  setParams(
                    { ids: key, course: e.target.value, living: String(living) },
                    { replace: true },
                  )
                }
              >
                {options.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Living costs per month · {living ? "₹" + number(living) : "₹0"}
              <input
                type="range"
                min={0}
                max={40000}
                step={500}
                value={living}
                onChange={(e) =>
                  setParams({ ids: key, course: chosen, living: e.target.value }, { replace: true })
                }
              />
            </label>
          </div>
          <div className="scroll-table">
            <table>
              <thead>
                <tr>
                  <th>College</th>
                  {selected.map((c) => (
                    <th key={c.id}>{c.shortName}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ["Location", ...selected.map((c) => c.location)],
                  [
                    "NIRF Engineering",
                    ...selected.map((c) => (c.nirfRanking ? "#" + c.nirfRanking : "—")),
                  ],
                  ["B.Tech programmes", ...selected.map((c) => c.courses.length)],
                  ["Entrance exam", ...selected.map((c) => c.courses[0]?.exam ?? "—")],
                  ["Seat quota", ...selected.map(quota)],
                  [
                    "2025 closing rank",
                    ...selected.map((c) => {
                      const p = c.courses.find((p) => p.name === chosen);
                      return p?.closing ? number(p.closing) : "Unavailable";
                    }),
                  ],
                  ["Annual tuition", ...selected.map((c) => money(c.fees))],
                  [
                    "Four-year estimate",
                    ...selected.map((c) => (c.fees ? money(4 * c.fees + 48 * living) : "Unavailable")),
                  ],
                ].map(([title, ...values]) => (
                  <tr key={title}>
                    <th>{title}</th>
                    {values.map((v, i) => (
                      <td key={ids[i]}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Totals assume four years of standard tuition and 48 months of living expenses. Compare
            closing ranks only within the same exam and quota.
          </p>
          <SourcesNote />
        </section>
      ) : (
        <Empty title="Which campuses are on your list?">
          Pick a college above or use Compare in the directory.
        </Empty>
      )}
    </div>
  );
}

export function Sources() {
  return (
    <section className="wrap page prose">
      <h1>Data & credits</h1>
      <h2>College directory</h2>
      <p>
        UniVerse covers selected four-year B.Tech programmes at 22 Indian institutes. Rankings are from{" "}
        <a href={nirf}>NIRF Engineering 2025</a>. A dash indicates an unavailable value.
      </p>
      <p>
        Opening and closing ranks come from the{" "}
        <a href="https://github.com/JIGGLEO/JOSAA-CUTOFF_DATASET">JoSAA archive compiled by JIGGLEO</a>.
        We use gender-neutral, non-PwD seats in the final rounds of 2023, 2024 and 2025 (rounds 6, 5 and
        6). NIT records use Other State quota. IITs and IIITs use All India. Preparatory ranks and
        missing observations are excluded. Confirm current eligibility and ranks with{" "}
        <a href={josaa}>JoSAA</a>.
      </p>
      <p>
        Tuition is a planning estimate using two standard semesters before waivers and other charges.
        Examples include <a href="https://www.iitm.ac.in/">IIT Madras</a>,{" "}
        <a href="https://www.nitt.edu/home/academics/fees_section/ug_courses_fee_structure/B.Tech%202025.pdf">
          NIT Trichy
        </a>{" "}
        and <a href="https://rnet.iiita.ac.in/">IIIT Allahabad</a>. Check institute notices for the
        applicable batch and category.
      </p>
      <h2>Photography</h2>
      <p>
        The cover is an AI-generated illustration of a fictional campus. College photographs are from
        Wikimedia Commons, resized and displayed with responsive cropping under the linked licences.
      </p>
      {credits.map((c) => {
        const license =
          c.license === "CC0"
            ? "publicdomain/zero/1.0"
            : "licenses/" + c.license.slice(3).toLowerCase().replace(" ", "/");
        return (
          <div className="credit" key={c.shortName}>
            <a href={c.source}>{c.shortName}</a>
            <span>{c.author}</span>
            <a href={"https://creativecommons.org/" + license + "/"}>{c.license}</a>
          </div>
        );
      })}
    </section>
  );
}
