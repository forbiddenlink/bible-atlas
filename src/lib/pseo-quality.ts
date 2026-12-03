// Programmatic-SEO quality gate for generated place pages. Runs on the data that drives
// generateStaticParams and the sitemap: no build, no network.
// Ideas (thin-content threshold, near-duplicate detection, data-sufficiency gating,
// title/description uniqueness) adapted from github.com/lisbeth718/pseo-skills (MIT),
// skills pseo-quality-guard and pseo-scale. No text copied.
import { buildHints, type Place } from "./types.ts";
import { NEARBY_KM, NEARBY_MIN, buildSlugs, duplicateGroups, nearbyWithDistance } from "./slugs.ts";
import { groupMeta, inSitemap, placeMeta } from "./place-meta.ts";
import { baseName } from "./types.ts";

export type Person = { id: string; n: string };
export type Failures = {
  /** Page would be emitted without the minimum real data (name, type, coordinates, confidence). */
  insufficient: string[];
  /** Fewer than MIN_FACTS independent facts, or no passages at all. */
  thin: string[];
  /** Title shared with another page (every page in the clash is listed). */
  duplicateTitle: string[];
  /** Meta description shared with another page. */
  duplicateDescription: string[];
  /** Data content with Jaccard similarity >= NEAR_DUP to another page. */
  nearDuplicate: string[];
};

/** A place needs at least this many of: alternate names, candidate sites, passages, linked people, local cluster. */
export const MIN_FACTS = 2;
export const NEAR_DUP = 0.8;

/**
 * Independent facts on the page. The fifth, "local cluster", is counted only when `all` is given and at least
 * NEARBY_MIN other places lie within NEARBY_KM. Why that is honest: the page renders those places by name with
 * their real distance, and the list is specific to the spot (it differs from page to page and is empty for
 * isolated places). A bare "nearest 6" list would not qualify, because every place has one, wherever it is.
 */
export function facts(p: Place, all?: Place[]): number {
  const cluster = all && nearbyWithDistance(p, all, NEARBY_MIN, NEARBY_KM).length >= NEARBY_MIN ? 1 : 0;
  return (p.alt?.length ? 1 : 0) + (p.m?.length ? 1 : 0) + (p.v.length ? 1 : 0) + (p.p?.length ? 1 : 0) + cluster;
}

export function isSufficient(p: Place): boolean {
  const [lon, lat] = p.ll ?? [];
  return (
    typeof p.id === "string" && p.id !== "" &&
    typeof p.n === "string" && baseName(p.n).trim() !== "" &&
    typeof p.t === "string" && p.t !== "" &&
    Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
    Number.isFinite(p.c)
  );
}

/** Tokens that carry the page's real content (not template text). */
function tokens(p: Place, people: Person[]): Set<string> {
  const t = new Set<string>();
  const add = (k: string, s: string) => { for (const w of s.toLowerCase().split(/[^\p{L}\p{N}]+/u)) if (w) t.add(`${k}:${w}`); };
  add("n", baseName(p.n));
  add("t", p.t);
  for (const a of p.alt ?? []) add("a", a);
  for (const [m] of p.m ?? []) add("m", m);
  for (const v of p.v) t.add(`v:${v}`);
  for (const s of p.p ?? []) t.add(`p:${people[parseInt(s)]?.n ?? s}`);
  t.add(`c:${Math.round(p.c / 100)}`);
  t.add(`ll:${p.ll[0].toFixed(1)},${p.ll[1].toFixed(1)}`);
  return t;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let inter = 0;
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  for (const x of s) if (l.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function auditPlaces(places: Place[], people: Person[]): Failures {
  const hints = buildHints(places);
  const slugs = buildSlugs(places);
  const groups = duplicateGroups(places, slugs);
  const out: Failures = { insufficient: [], thin: [], duplicateTitle: [], duplicateDescription: [], nearDuplicate: [] };
  const ok = places.filter((p) => { const s = isSufficient(p); if (!s) out.insufficient.push(p.id); return s; });

  // Noindexed (no passages) and canonicalised duplicates are not in the sitemap, so the ratchet covers only pages that are.
  const indexed = ok.filter(inSitemap);
  for (const p of indexed) if (facts(p, places) < MIN_FACTS) out.thin.push(slugs.get(p.id)!);

  const byTitle = new Map<string, string[]>();
  const byDesc = new Map<string, string[]>();
  const push = (m: Map<string, string[]>, k: string, slug: string) => m.set(k, [...(m.get(k) ?? []), slug]);
  for (const p of ok) {
    const m = placeMeta(p, hints[p.id]);
    push(byTitle, m.title, slugs.get(p.id)!);
    push(byDesc, m.description, slugs.get(p.id)!);
  }
  for (const [slug, ids] of groups) {
    const m = groupMeta(baseName(places.find((p) => p.id === ids[0])!.n), ids.length);
    push(byTitle, m.title, slug);
    push(byDesc, m.description, slug);
  }
  for (const v of byTitle.values()) if (v.length > 1) out.duplicateTitle.push(...v);
  for (const v of byDesc.values()) if (v.length > 1) out.duplicateDescription.push(...v);

  // Pairwise Jaccard; 1.3k pages is under a million cheap comparisons. Revisit (MinHash) past ~10k pages.
  const toks = indexed.map((p) => tokens(p, people));
  const dup = new Set<string>();
  for (let i = 0; i < indexed.length; i++)
    for (let j = i + 1; j < indexed.length; j++)
      if (jaccard(toks[i], toks[j]) >= NEAR_DUP) { dup.add(slugs.get(indexed[i].id)!); dup.add(slugs.get(indexed[j].id)!); }
  out.nearDuplicate.push(...dup);
  for (const k of Object.keys(out) as (keyof Failures)[]) out[k] = [...new Set(out[k])].sort();
  return out;
}
