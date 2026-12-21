import { useRef, useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Bookmark, ArrowRight, Check, X, MapPin, Scale, Award, Plus } from "lucide-react";
import { useWorkspace, type College, money, cse, number } from "./model";

export function Dialog({
  children,
  close,
  title,
}: {
  children: ReactNode;
  close: () => void;
  title: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current!;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <button className="icon close" aria-label="Close" onClick={close}>
          <X />
        </button>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

export function SaveButton({ college, large = false }: { college: College; large?: boolean }) {
  const { save, saved, busy } = useWorkspace();
  const active = saved.some((item) => item.collegeId === college.id);
  const label = active ? "Remove from saved" : "Save";
  return (
    <button
      className={`save ${large ? "btn secondary" : "icon"} ${active ? "active" : ""}`}
      disabled={busy}
      title={label}
      aria-pressed={active}
      aria-label={label + " " + college.shortName}
      onClick={() => void save(college.id)}
    >
      <Bookmark size={18} fill={active ? "currentColor" : "none"} />
      {large && (active ? "Saved" : "Save")}
    </button>
  );
}

export function CompareButton({ college }: { college: College }) {
  const { compare, toggleCompare } = useWorkspace();
  const active = compare.includes(college.id);
  return (
    <button
      className={"compare-btn " + (active ? "active" : "")}
      aria-pressed={active}
      onClick={() => toggleCompare(college.id)}
    >
      {active ? <Check size={17} /> : <Scale size={17} />}
      {active ? "Added" : "Compare"}
    </button>
  );
}

export function Photo({ college }: { college: College }) {
  return (
    <img
      loading="lazy"
      src={college.image || "/assets/campus-hero.jpg"}
      alt={college.shortName + " campus"}
      onError={(ev) => {
        if (ev.currentTarget.getAttribute("src") !== "/assets/campus-hero.jpg") {
          ev.currentTarget.src = "/assets/campus-hero.jpg";
        }
      }}
    />
  );
}

export function Card({ college: c, children }: { college: College; children?: ReactNode }) {
  const path = "/college/" + c.id;
  const closing = cse(c)?.closing;
  return (
    <article className="card">
      <div className="card-image">
        <Link to={path} tabIndex={-1} aria-hidden="true">
          <Photo college={c} />
        </Link>
        {c.nirfRanking && (
          <span title="NIRF Engineering 2025" className="rank">
            <Award size={16} />
            NIRF #{c.nirfRanking}
          </span>
        )}
        <SaveButton college={c} />
      </div>
      <div className="card-main">
        <div className="card-title">
          <h3>
            <Link to={path}>{c.shortName}</Link>
          </h3>
          <span>{c.family}</span>
        </div>
        <p className="pin">
          <MapPin size={15} />
          {[...new Set([c.location, c.state])].join(", ")}
        </p>
        <dl className="metrics">
          <div>
            <dt>Annual tuition</dt>
            <dd>{money(c.fees)}</dd>
          </div>
          <div>
            <dt>{closing ? "CSE closing rank" : "B.Tech programmes"}</dt>
            <dd>{closing ? number(closing) : c.courses.length}</dd>
          </div>
        </dl>
        {children}
        <div className="card-actions">
          <CompareButton college={c} />
          <Link className="text-link" to={path}>
            View details <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}

export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{children}</p>
      {action ?? (
        <Link className="btn" to="/">
          <Plus />
          Explore colleges
        </Link>
      )}
    </div>
  );
}

export function SourcesNote() {
  return (
    <p className="footnote">
      NIRF Engineering 2025 · JoSAA 2025 final round, OPEN, gender-neutral. All India for IITs and IIITs,
      Other State for NITs. Tuition estimates exclude living costs and waivers.{" "}
      <Link to="/sources">Data & credits</Link>
    </p>
  );
}
