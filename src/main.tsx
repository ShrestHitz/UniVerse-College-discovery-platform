import { useEffect, useState, useRef, useCallback, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  LogOut,
  Menu,
  X,
  Scale,
  UserRound,
} from "lucide-react";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./style.css";
import {
  Store,
  useWorkspace,
  api,
  type College,
  type Profile,
  type Saved,
  type Query,
  errorText,
  readLocal,
  writeLocal,
  compareUrl,
} from "./model";
import { Dialog, Empty } from "./ui";
import { Explore, SavedPage } from "./Explore";
import { Details, Compare, Sources } from "./Colleges";
import { Predictor } from "./Predictor";

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="UniVerse home">
      <img src="/mark.svg" alt="" />
      UniVerse
    </Link>
  );
}

function Header() {
  const { user, auth, saved, compare } = useWorkspace();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  return (
    <header
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className="wrap header-bar">
        <Logo />
        <nav className={open ? "open" : ""} aria-label="Main" onClick={() => setOpen(false)}>
          <NavLink to="/" end>
            Explore colleges
          </NavLink>
          <NavLink to="/predictor">Rank predictor</NavLink>
          <NavLink to={compareUrl(compare)}>
            Compare{compare.length > 0 && <b>{compare.length}</b>}
          </NavLink>
        </nav>
        <div className="user-area">
          <Link
            to="/saved"
            className={"saved-link " + (pathname === "/saved" ? "selected" : "")}
            aria-label={"Saved colleges, " + saved.length}
          >
            <Bookmark size={18} />
            <span>Saved</span>
            {saved.length > 0 && <b>{saved.length}</b>}
          </Link>
          {user ? (
            <button onClick={auth} className="btn account">
              <UserRound />
              <span>{user.name.split(" ")[0]}</span>
              <ChevronDown />
            </button>
          ) : (
            <button className="btn signin" onClick={auth}>
              Sign in <ArrowRight size={16} />
            </button>
          )}
          <button
            className="icon mobile-menu"
            aria-label="Toggle menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

function Auth({
  close,
  refresh,
  logout,
}: {
  close: () => void;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}) {
  const { user, notify } = useWorkspace();
  const [register, setRegister] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (user) await logout();
      else {
        await api(register ? "register" : "login", "POST", data);
        const local = readLocal<Saved[]>("saved", []);
        if (local.length) {
          try {
            await api("saved/import", "POST", local);
            writeLocal("saved", []);
          } catch {
            notify("Sign in again to retry syncing your local shortlist.");
          }
        }
        await refresh();
      }
      close();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog
      close={() => {
        if (!pending) close();
      }}
      title={user ? "Your account" : register ? "Create an account" : "Welcome back"}
    >
      <form onSubmit={submit} className="stack">
        {user ? (
          <div>
            <strong>{user.name}</strong>
            <p>{user.email}</p>
          </div>
        ) : (
          <>
            <p>Keep your shortlist, notes and rank searches across devices.</p>
            {register && (
              <label>
                Name
                <input name="name" maxLength={60} required autoComplete="name" />
              </label>
            )}
            <label>
              Email address
              <input name="email" type="email" autoComplete="email" maxLength={254} required />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={10}
                maxLength={128}
                required
                placeholder="10 or more characters"
                autoComplete={register ? "new-password" : "current-password"}
              />
            </label>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="btn" disabled={pending}>
          {pending ? (
            "Please wait…"
          ) : user ? (
            <>
              <LogOut />
              Sign out
            </>
          ) : register ? (
            "Create account"
          ) : (
            "Sign in"
          )}
        </button>
        {!user && (
          <button
            className="text-link"
            type="button"
            disabled={pending}
            onClick={() => {
              setRegister(!register);
              setError("");
            }}
          >
            {register ? "Already registered? Sign in" : "New to UniVerse? Create an account"}
          </button>
        )}
      </form>
    </Dialog>
  );
}

function App() {
  const [colleges, setColleges] = useState<College[]>([]);
  const [profile, setProfile] = useState<Profile>({
    user: null,
    saved: [],
    history: [],
    comparisons: [],
  });
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [modal, setModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [compare, setCompareState] = useState<number[]>(() => readLocal("compare", []));
  const [toast, setToast] = useState("");
  const timer = useRef<number>(undefined);
  const { pathname } = useLocation();
  const notify = useCallback((msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = window.setTimeout(() => setToast(""), 3200);
  }, []);
  const refresh = useCallback(async () => {
    const me = await api<Profile>("me");
    setProfile(me.user ? me : { ...me, saved: readLocal("saved", []) });
  }, []);
  useEffect(() => {
    Promise.all([api<College[]>("colleges"), refresh()])
      .then(([items]) => {
        setColleges(items);
        setCompareState((ids) => ids.filter((id) => items.some((c) => c.id === id)).slice(0, 3));
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [refresh]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    const title = pathname.startsWith("/college/")
      ? colleges.find((c) => pathname === "/college/" + c.id)?.shortName
      : (
          {
            "/": "Explore colleges",
            "/compare": "Compare colleges",
            "/predictor": "Rank predictor",
            "/saved": "Saved colleges",
            "/sources": "Data & credits",
          } as Record<string, string>
        )[pathname];
    document.title = (title || "College discovery") + " · UniVerse";
  }, [pathname, colleges]);
  const setCompare = useCallback(
    (ids: number[]) => {
      setCompareState(ids);
      try {
        writeLocal("compare", ids);
      } catch {
        notify("Comparison available in this tab only.");
      }
    },
    [notify],
  );
  function toggleCompare(id: number) {
    if (compare.includes(id)) setCompare(compare.filter((n) => n !== id));
    else if (compare.length >= 3)
      notify("Remove a college to compare another. You can compare up to three.");
    else setCompare([...compare, id]);
  }
  async function save(id: number, note?: string) {
    if (busy) return false;
    setBusy(true);
    const removing = profile.saved.some((s) => s.collegeId === id) && note === undefined;
    const entry = { collegeId: id, note: note ?? "" };
    const remaining = profile.saved.filter((s) => s.collegeId !== id);
    const saved = removing
      ? remaining
      : note !== undefined
        ? profile.saved.map((s) => (s.collegeId === id ? entry : s))
        : [entry, ...remaining];
    try {
      if (profile.user)
        await api(removing ? "saved/" + id : "saved", removing ? "DELETE" : "PUT", entry);
      else writeLocal("saved", saved);
      setProfile((old) => ({ ...old, saved }));
      notify(removing ? "Removed from saved" : note !== undefined ? "Note saved" : "College saved");
      return true;
    } catch (err) {
      notify(errorText(err));
      await refresh().catch(() => {});
      return false;
    } finally {
      setBusy(false);
    }
  }
  function record(query: Query) {
    setProfile((prev) => ({ ...prev, history: [query, ...prev.history].slice(0, 5) }));
  }
  async function logout() {
    await api("logout", "POST");
    setProfile({ user: null, saved: readLocal("saved", []), history: [], comparisons: [] });
    setCompare([]);
  }
  if (loading)
    return (
      <div className="startup">
        <Logo />
        <progress aria-label="Loading colleges" />
      </div>
    );
  if (failed)
    return (
      <Empty
        title="Couldn’t load the directory"
        action={
          <button className="btn" onClick={() => location.reload()}>
            Retry
          </button>
        }
      >
        Check your connection and try again.
      </Empty>
    );
  return (
    <Store.Provider
      value={{
        ...profile,
        colleges,
        save,
        busy,
        compare,
        toggleCompare,
        setCompare,
        notify,
        record,
        refresh,
        auth: () => setModal(true),
      }}
    >
      <Header key={pathname} />
      <main>
        <Routes>
          <Route path="/" element={<Explore />} />
          <Route path="/saved" element={<SavedPage key={profile.user?.email} />} />
          <Route path="/college/:id" element={<Details key={pathname} />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/predictor" element={<Predictor key={profile.user?.email} />} />
          <Route path="/sources" element={<Sources />} />
          <Route path="*" element={<Empty title="Page unavailable">Try the college directory.</Empty>} />
        </Routes>
      </main>
      <footer>
        <div className="wrap">
          <Logo />
          <Link to="/sources">Data & credits</Link>
        </div>
      </footer>
      {compare.length > 0 && pathname !== "/compare" && (
        <div className="compare-bar">
          <Scale />
          <span>{compare.length} of 3 selected</span>
          <Link to={compareUrl(compare)}>
            {compare.length === 1 ? "Add another" : "Compare now"} <ArrowRight size={16} />
          </Link>
          <button aria-label="Clear comparison" onClick={() => setCompare([])}>
            <X size={18} />
          </button>
        </div>
      )}
      {modal && <Auth close={() => setModal(false)} refresh={refresh} logout={logout} />}
      {toast && (
        <div role="status" className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
    </Store.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
