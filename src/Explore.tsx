import { useState, useEffect, useRef, type ReactNode } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Search,
  X,
  MapPin,
  GraduationCap,
  Landmark,
  IndianRupee,
  ChevronDown,
  ArrowUpDown,
  LayoutGrid,
  List,
  Check,
  ArrowRight,
  NotebookPen,
  SlidersHorizontal,
} from "lucide-react";
import {
  useWorkspace,
  type College,
  programmeNames,
  type Saved,
  cse,
  api,
  compareUrl,
  number,
  errorText,
} from "./model";
import { Card, Empty, SourcesNote } from "./ui";

function Filter({
  label,
  icon,
  value,
  options,
  change,
}: {
  label: string;
  icon: ReactNode;
  value: string;
  options: string[];
  change: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  const choices = options.filter((s) => s.toLowerCase().includes(query.toLowerCase()));
  return (
    <div
      className="filter"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        className={"filter-btn " + (value ? "active" : "")}
        aria-label={label + (value ? " · " + value : "")}
        aria-expanded={open}
        onClick={() => {
          setQuery("");
          setOpen(!open);
        }}
      >
        {icon}
        <span>{value || label}</span>
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="dropdown">
          {options.length > 8 && (
            <input
              autoFocus
              type="search"
              aria-label={"Filter " + label}
              placeholder="Type to filter"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          )}
          <div>
            {["", ...choices].map((option) => (
              <button
                key={option}
                className={option === value ? "chosen" : ""}
                onClick={() => {
                  change(option);
                  setOpen(false);
                }}
              >
                {option || "Any " + label.toLowerCase()}
                {value === option && <Check size={16} />}
              </button>
            ))}
            {choices.length === 0 && <p>No options found</p>}
          </div>
        </div>
      )}
    </div>
  );
}

function includes(c: College, query: string) {
  const indexed = [
    c.shortName,
    c.name,
    c.location,
    c.state,
    c.family,
    ...c.courses.map((p) => p.name),
    cse(c) ? "cse" : "",
    c.courses[0]?.exam,
  ]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((s) => {
      if (/^(iit|nit|iiit)s?$/.test(s)) return c.family?.toLowerCase() === s.replace(/s$/, "");
      return indexed.includes(s);
    });
}

const budgets = ["Up to ₹1.25 lakh", "Up to ₹1.5 lakh", "Up to ₹1.8 lakh", "Up to ₹2 lakh"];
const sorts = ["NIRF rank", "Lowest tuition", "Most programmes", "Name A–Z"];
export function Explore() {
  const { colleges } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const query = get("q");
  const [input, setInput] = useState(query);
  const [showFilters, setShowFilters] = useState(false);
  const results = useRef<HTMLDivElement>(null);
  const [suggest, setSuggest] = useState(false);
  const [limit, setLimit] = useState(9);
  useEffect(() => {
    setInput(query);
  }, [query]);
  useEffect(() => {
    setLimit(9);
  }, [params]);
  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) value ? next.set(key, value) : next.delete(key);
    setParams(next, { preventScrollReset: true });
  }
  function search(term: string) {
    setInput(term.trim());
    setSuggest(false);
    update({ q: term.trim() });
    results.current?.scrollIntoView({ behavior: "smooth" });
  }
  const budget = [125000, 150000, 180000, 200000][budgets.indexOf(get("fees"))];
  const list = get("view") === "list";
  const sort = get("sort") || sorts[0];
  const filtered = colleges.filter(
    (c) =>
      includes(c, query) &&
      (!get("state") || c.state === get("state")) &&
      (!get("type") || c.family === get("type")) &&
      (!get("course") || c.courses.some((p) => p.name === get("course"))) &&
      (!budget || (c.fees && c.fees <= budget)) &&
      (!get("exam") || c.courses.some((p) => p.exam === get("exam"))),
  );
  if (sort === sorts[1]) filtered.sort((a, b) => (a.fees ?? Infinity) - (b.fees ?? Infinity));
  if (sort === sorts[2]) filtered.sort((a, b) => b.courses.length - a.courses.length);
  if (sort === sorts[3]) filtered.sort((a, b) => a.shortName.localeCompare(b.shortName));
  const filters = ["state", "type", "course", "fees", "exam"].filter((key) => get(key));
  const suggested = input.trim() ? colleges.filter((c) => includes(c, input)).slice(0, 4) : [];
  const quick = [
    ["IITs", "type", "IIT"],
    ["NITs", "type", "NIT"],
    ["IIITs", "type", "IIIT"],
    ["Computer Science", "course", "Computer Science and Engineering"],
  ];
  return (
    <>
      <section className="hero">
        <div className="wrap hero-in">
          <h1>
            Find your <em>dream college.</em>
          </h1>
          <p>Explore India’s engineering colleges, compare fees and check cutoffs.</p>
          <form
            className="search"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              search(input);
            }}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setSuggest(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSuggest(false);
            }}
          >
            <Search size={22} />
            <input
              type="text"
              aria-label="Search colleges"
              autoComplete="off"
              placeholder="Search by college, city or course"
              value={input}
              onFocus={() => setSuggest(true)}
              onChange={(e) => {
                setInput(e.target.value);
                setSuggest(true);
              }}
            />
            {input && (
              <button
                type="button"
                className="icon"
                aria-label="Clear search"
                onClick={() => {
                  setInput("");
                  update({ q: "" });
                }}
              >
                <X size={18} />
              </button>
            )}
            <button className="btn" type="submit">
              Search <ArrowRight size={18} />
            </button>
            {suggest && suggested.length > 0 && (
              <div className="suggestions">
                {suggested.map((c) => (
                  <Link key={c.id} to={"/college/" + c.id}>
                    <Landmark size={18} />
                    {c.shortName}
                    <small>{c.location}</small>
                  </Link>
                ))}
                <button>
                  Show all results <ArrowRight size={16} />
                </button>
              </div>
            )}
          </form>
          <div className="quick">
            <span>Popular</span>
            {quick.map(([name, key, value]) => (
              <button
                key={name}
                aria-pressed={get(key) === value}
                onClick={() => {
                  const next = new URLSearchParams();
                  if (get(key) !== value) next.set(key, value);
                  setParams(next);
                  results.current?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section ref={results} className="wrap results">
        <div className="results-title">
          <h2>
            {query ? "Search results" : "Explore colleges"} <span>{filtered.length}</span>
          </h2>
          <div className="tools">
            <label className="sort">
              <ArrowUpDown size={16} />
              <span>Sort by</span>
              <select
                aria-label="Sort by"
                value={sort}
                onChange={(e) => update({ sort: e.target.value })}
              >
                {sorts.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>
            <div className="segmented">
              <button
                className={!list ? "active" : ""}
                aria-label="Grid view"
                aria-pressed={!list}
                onClick={() => update({ view: "" })}
              >
                <LayoutGrid size={18} />
              </button>
              <button
                className={list ? "active" : ""}
                aria-label="List view"
                aria-pressed={list}
                onClick={() => update({ view: "list" })}
              >
                <List size={20} />
              </button>
            </div>
          </div>
        </div>
        <div className={"filters " + (showFilters ? "show" : "")}>
          <button
            className="mobile-filters filter-btn"
            aria-expanded={showFilters}
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal />
            Filters {filters.length || ""}
            <ChevronDown />
          </button>
          <Filter
            label="Location"
            value={get("state")}
            icon={<MapPin />}
            options={[...new Set(colleges.map((c) => c.state))].sort()}
            change={(state) => update({ state })}
          />
          <Filter
            label="Institute type"
            value={get("type")}
            icon={<Landmark />}
            options={["IIT", "NIT", "IIIT"]}
            change={(type) => update({ type })}
          />
          <Filter
            label="Course"
            value={get("course")}
            icon={<GraduationCap />}
            options={programmeNames(colleges)}
            change={(course) => update({ course })}
          />
          <Filter
            label="Annual tuition"
            value={get("fees")}
            icon={<IndianRupee />}
            options={budgets}
            change={(fees) => update({ fees })}
          />
          <Filter
            label="Entrance exam"
            value={get("exam")}
            icon={<NotebookPen />}
            options={["JEE Advanced", "JEE Main"]}
            change={(exam) => update({ exam })}
          />
          {query && (
            <button className="filter-btn active" onClick={() => update({ q: "" })}>
              <span>{query}</span>
              <X size={15} />
            </button>
          )}
          {(query || filters.length > 0) && (
            <button
              className="text-link clear-filters"
              onClick={() => setParams(list ? { view: "list" } : {})}
            >
              Clear all
            </button>
          )}
        </div>
        {filtered.length ? (
          <div className={"cards " + (list ? "list" : "")}>
            {filtered.slice(0, limit).map((c) => (
              <Card key={c.id} college={c} />
            ))}
          </div>
        ) : (
          <Empty
            title="No colleges match"
            action={
              <button className="btn" onClick={() => setParams({})}>
                Clear all filters
              </button>
            }
          >
            Try another city, programme or tuition limit.
          </Empty>
        )}
        {filtered.length > limit && (
          <button className="btn secondary more" onClick={() => setLimit(limit + 9)}>
            Show more colleges <ChevronDown size={18} />
          </button>
        )}
        <SourcesNote />
      </section>
    </>
  );
}

function Notes({ entry }: { entry: Saved }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(entry.note);
  const { save, busy } = useWorkspace();
  return (
    <div className="notes">
      {editing ? (
        <>
          <textarea
            autoFocus
            maxLength={1000}
            placeholder="Questions, pros and cons…"
            value={value}
            aria-label="Private note"
            onChange={(e) => setValue(e.target.value)}
          />
          <div>
            <button
              className="text-link"
              disabled={busy}
              onClick={async () => {
                if (await save(entry.collegeId, value.trim())) setEditing(false);
              }}
            >
              Save note
            </button>
            <button
              onClick={() => {
                setEditing(false);
                setValue(entry.note);
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p>{entry.note}</p>
          <button className="text-link" onClick={() => setEditing(true)}>
            <NotebookPen size={15} />
            {entry.note ? "Edit note" : "Add note"}
          </button>
        </>
      )}
    </div>
  );
}
export function SavedPage() {
  const { saved, colleges, user, auth, comparisons, refresh, notify } = useWorkspace();
  async function remove(id: number) {
    try {
      await api("comparisons/" + id, "DELETE");
      await refresh();
      notify("Comparison removed");
    } catch (error) {
      notify(errorText(error));
    }
  }
  return (
    <section className="wrap page">
      <h1>Saved colleges</h1>
      {comparisons.length > 0 && (
        <section className="saved-comparisons">
          <h2>Saved comparisons</h2>
          {comparisons.map((item) => (
            <div className="panel" key={item.id}>
              <Link to={compareUrl(item.ids, item.course, item.living)}>
                <strong>
                  {item.ids.map((id) => colleges.find((c) => c.id === id)?.shortName).join(" vs ")}
                </strong>
                <p>
                  {item.course} · ₹{number(item.living)} per month
                </p>
              </Link>
              <button
                className="icon"
                onClick={() => remove(item.id)}
                aria-label="Remove saved comparison"
              >
                <X />
              </button>
            </div>
          ))}
        </section>
      )}
      {!user && (
        <p className="lead">
          Saved on this device.{" "}
          <button className="text-link" onClick={auth}>
            Sign in to sync
          </button>
        </p>
      )}
      {saved.length ? (
        <>
          <div className="cards">
            {saved.map((entry) => {
              const college = colleges.find((c) => c.id === entry.collegeId);
              return (
                college && (
                  <Card key={entry.collegeId} college={college}>
                    <Notes entry={entry} />
                  </Card>
                )
              );
            })}
          </div>
          <SourcesNote />
        </>
      ) : (
        <Empty title="Your shortlist starts here">
          Use the bookmark on any college to save it here and add a private note.
        </Empty>
      )}
    </section>
  );
}
