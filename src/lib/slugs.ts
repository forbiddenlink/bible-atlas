import type { MetadataRoute } from "next";
import { baseName, type Place } from "./types.ts";
import { inSitemap } from "./place-meta.ts";

/** URL path for a place page. */
export const placePath = (slug: string) => `/place/${slug}`;

/** Lowercase ASCII slug: accents folded, apostrophes dropped, other runs of characters become one hyphen. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['‘’`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Stable slug for every place, keyed by place id.
 * Unique plain names keep the plain slug ("hebron"). Every member of a group of places that share a plain slug
 * gets its dataset id appended ("antioch-<id>"), so a slug does not depend on list order or on sort rules.
 * A final pass guarantees global uniqueness, handling crafted or accidental collisions deterministically.
 */
export function buildSlugs(places: Place[]): Map<string, string> {
  const sorted = [...places].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const base = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const p of sorted) {
    const s = slugify(baseName(p.n)) || `place-${slugify(p.id) || "x"}`;
    base.set(p.id, s);
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  const wanted = new Map<string, string>();
  for (const p of sorted) {
    const s = base.get(p.id)!;
    wanted.set(p.id, (counts.get(s) ?? 0) > 1 ? `${s}-${slugify(p.id)}` : s);
  }
  // Plain slugs claim their name first, so a suffixed slug never steals one.
  const used = new Set<string>();
  const out = new Map<string, string>();
  const order = [
    ...sorted.filter((p) => counts.get(base.get(p.id)!) === 1),
    ...sorted.filter((p) => counts.get(base.get(p.id)!) !== 1),
  ];
  for (const p of order) {
    let s = wanted.get(p.id)!;
    for (let i = 2; used.has(s); i++) s = `${wanted.get(p.id)}-${i}`;
    used.add(s);
    out.set(p.id, s);
  }
  return out;
}

/** Reverse lookup: slug to place id, or null. Exact, case-sensitive match only. */
export function placeIdForSlug(slug: string, slugs: ReadonlyMap<string, string>): string | null {
  if (!slug) return null;
  for (const [id, s] of slugs) if (s === slug) return id;
  return null;
}

/** Plain slug for a place, before any duplicate suffix. */
const plainSlug = (p: Place) => slugify(baseName(p.n)) || `place-${slugify(p.id) || "x"}`;

/**
 * Bare-name slugs shared by 2 or more places (for example "bethel"), mapped to the ids in that group.
 * A bare slug that is already some place's own slug is not a group.
 */
export function duplicateGroups(places: Place[], slugs: ReadonlyMap<string, string>): Map<string, string[]> {
  const taken = new Set(slugs.values());
  const by = new Map<string, string[]>();
  for (const p of [...places].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const s = plainSlug(p);
    by.set(s, [...(by.get(s) ?? []), p.id]);
  }
  const out = new Map<string, string[]>();
  for (const [s, ids] of by) if (ids.length > 1 && !taken.has(s)) out.set(s, ids);
  return out;
}

export type SlugTarget = { kind: "place"; id: string } | { kind: "group"; ids: string[] } | null;

/** Resolve a URL slug to a place page, a disambiguation page, or null (404). */
export function resolveSlug(slug: string, slugs: ReadonlyMap<string, string>, groups: ReadonlyMap<string, string[]>): SlugTarget {
  const id = placeIdForSlug(slug, slugs);
  if (id) return { kind: "place", id };
  const ids = Object.hasOwn(Object.fromEntries(groups), slug) ? groups.get(slug) : undefined;
  return ids ? { kind: "group", ids } : null;
}

/** Alternate names without the place name itself or case-insensitive repeats. */
export function dedupeAlt(name: string, alt: string[] | undefined): string[] {
  const seen = new Set([name.trim().toLowerCase()]);
  const out: string[] = [];
  for (const a of alt ?? []) {
    const k = a.trim().toLowerCase();
    if (k && !seen.has(k)) { seen.add(k); out.push(a); }
  }
  return out;
}

/** Sitemap entries: the home page, the about page, then one entry per place. */
export function buildSitemapEntries(
  siteUrl: string,
  places: Place[],
  slugs: ReadonlyMap<string, string>,
  groups: ReadonlyMap<string, string[]> = new Map(),
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "monthly", priority: 1 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.6 },
  ];
  for (const p of places) {
    const s = slugs.get(p.id);
    if (s && inSitemap(p)) entries.push({ url: `${siteUrl}${placePath(s)}`, changeFrequency: "yearly", priority: 0.5 });
  }
  for (const s of groups.keys()) entries.push({ url: `${siteUrl}${placePath(s)}`, changeFrequency: "yearly", priority: 0.5 });
  return entries;
}

const rad = (d: number) => (d * Math.PI) / 180;
function km(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Radius and minimum count for a place to have a "local cluster" of neighbours (see facts() in pseo-quality.ts). */
export const NEARBY_KM = 25;
export const NEARBY_MIN = 3;

/** The `limit` closest other places with their distance in km, optionally only those within `maxKm`. */
export function nearbyWithDistance(place: Place, all: Place[], limit: number, maxKm = Infinity): { place: Place; km: number }[] {
  return all
    .filter((p) => p.id !== place.id)
    .map((p) => ({ place: p, km: km(place.ll, p.ll) }))
    .filter((x) => x.km <= maxKm)
    .sort((a, b) => a.km - b.km || (a.place.id < b.place.id ? -1 : 1))
    .slice(0, limit);
}

/** The `limit` closest other places by great-circle distance; ties break on id. */
export function nearbyPlaces(place: Place, all: Place[], limit: number): Place[] {
  return all
    .filter((p) => p.id !== place.id)
    .map((p) => ({ p, d: km(place.ll, p.ll) }))
    .sort((a, b) => a.d - b.d || (a.p.id < b.p.id ? -1 : 1))
    .slice(0, limit)
    .map((x) => x.p);
}
