import { createContext, useContext } from "react";

export type Course = { id: number; name: string; exam: string; closing: number | null };
export type College = {
  id: number;
  name: string;
  shortName: string;
  family: string | null;
  state: string;
  location: string;
  fees: number | null;
  establishedYear: number;
  nirfRanking: number | null;
  overview: string;
  website: string | null;
  image: string | null;
  courses: Course[];
};
export type User = { name: string; email: string };
export type Saved = { collegeId: number; note: string };
export type Query = { exam: string; rank: number; category: string; course: string };
export type Comparison = { id: number; ids: number[]; course: string | null; living: number };
export type Profile = { user: User | null; saved: Saved[]; history: Query[]; comparisons: Comparison[] };
export type Cutoff = {
  courseId: number;
  year: number;
  category: string;
  openingRank: number;
  closingRank: number;
};
export type Match = {
  collegeId: number;
  courseId: number;
  course: string;
  history: Pick<Cutoff, "year" | "closingRank">[];
  gap: number;
  yearsMet: number;
  band: string;
};
export type Workspace = Profile & {
  colleges: College[];
  compare: number[];
  toggleCompare: (id: number) => void;
  setCompare: (ids: number[]) => void;
  save: (id: number, note?: string) => Promise<boolean>;
  busy: boolean;
  notify: (msg: string) => void;
  auth: () => void;
  record: (query: Query) => void;
  refresh: () => Promise<void>;
};
export const Store = createContext<Workspace | null>(null);
export const useWorkspace = () => useContext(Store)!;
export const categories = ["OPEN", "OBC-NCL", "EWS", "SC", "ST"];
export const number = (n: number) => n.toLocaleString("en-IN");
export const money = (n: number | null) => (n ? "₹" + number(n) : "See institute");
export const quota = (c: College) => (c.family === "NIT" ? "Other State" : "All India");
export const programmeNames = (schools: College[]) =>
  [...new Set(schools.flatMap((c) => c.courses.map((p) => p.name)))].sort();
export function compareUrl(ids: number[], course?: string | null, living?: number) {
  const params = new URLSearchParams();
  if (ids.length) params.set("ids", ids.join(","));
  if (course) params.set("course", course);
  if (living !== undefined) params.set("living", String(living));
  return "/compare" + (params.size ? "?" + params : "");
}
export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    signal,
    headers: method === "GET" ? {} : { "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(data ?? {}),
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) throw new Error(json?.error ?? "Unable to reach UniVerse. Try again.");
  return json;
}
export function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem("uv:" + key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeLocal(key: string, value: unknown) {
  localStorage.setItem("uv:" + key, JSON.stringify(value));
}
export function cse(college: College) {
  return college.courses.find((p) => p.name === "Computer Science and Engineering");
}
export const nirf = "https://www.nirfindia.org/Rankings/2025/EngineeringRanking.html";
export const josaa = "https://josaa.nic.in/or-cr/";
