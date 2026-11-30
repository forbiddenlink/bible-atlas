import type { MetadataRoute } from "next";
import { baseName, type Place } from "./types.ts";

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

/** Sitemap entries: the home page, the about page, then one entry per place. */
export function buildSitemapEntries(
  siteUrl: string,
  places: Place[],
  slugs: ReadonlyMap<string, string>,
): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [
    { url: siteUrl, changeFrequency: "monthly", priority: 1 },
    { url: `${siteUrl}/about`, changeFrequency: "monthly", priority: 0.6 },
  ];
  for (const p of places) {
    const s = slugs.get(p.id);
    if (s) entries.push({ url: `${siteUrl}${placePath(s)}`, changeFrequency: "yearly", priority: 0.5 });
  }
  return entries;
}

const rad = (d: number) => (d * Math.PI) / 180;
function km(a: [number, number], b: [number, number]): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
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
