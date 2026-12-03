import { TIER_LABEL, baseName, tierOf, type Place } from "./types.ts";

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Display name with the disambiguation hint, e.g. "Bethel (near Beitin)". */
export const displayName = (n: string, hint?: string) => baseName(n) + (hint ? ` (${hint})` : "");

/** Title and meta description for a place page. Shared by the page and the pSEO quality gate. */
export function placeMeta(p: Place, hint?: string): { title: string; description: string } {
  const name = displayName(p.n, hint);
  return {
    title: `${name} | Bible Atlas`,
    description: `${name}: ${p.t}, ${TIER_LABEL[tierOf(p.c)].toLowerCase()} location (scholarly score ${Math.round(p.c / 10)} of 100), named in ${plural(p.v.length, "passage")}. Coordinates ${p.ll[1].toFixed(3)}, ${p.ll[0].toFixed(3)}.`,
  };
}

/** Title and meta description for a disambiguation page of `count` places sharing a name. */
export function groupMeta(name: string, count: number): { title: string; description: string } {
  return {
    title: `${name} in the Bible: ${count} possible places | Bible Atlas`,
    description: `The Bible names more than one place called ${name}. The Bible Atlas dataset lists ${count} separate places with this name, each with its own location, identification confidence and passages.`,
  };
}

/**
 * A place with no passages has nothing a reader or a crawler can verify, so its page is noindexed
 * (follow stays on so link equity still flows to its neighbours) and left out of the sitemap.
 * Single source of truth: the page, the sitemap and the pSEO quality gate all call this.
 */
export const isNoindex = (p: Pick<Place, "v">): boolean => p.v.length === 0;

/**
 * Places whose dataset record is identical to a primary record (same coordinates, passages, candidate sites,
 * identification score). Maps the duplicate id to the primary id; the duplicate page canonicalises to the primary.
 * Gulloth-mayim is the combined name of the two springs of Joshua 15:19 and Judges 1:15, which the dataset also
 * lists separately as Upper and Lower Gulloth with the same data. Bealoth 1 and 2 are deliberately not listed:
 * they cite different passages (Josh 15:24 and 1 Kgs 4:16), so each page has content the other lacks.
 */
export const DUPLICATE_OF: Readonly<Record<string, string>> = {
  aacc081: "aaa3eca", // Lower Gulloth
  a380434: "aaa3eca", // Upper Gulloth
};

/** Id of the place whose URL is this place's canonical URL (itself unless it is a listed duplicate). */
export const canonicalId = (p: Pick<Place, "id">): string => DUPLICATE_OF[p.id] ?? p.id;

/** Whether the place belongs in the sitemap: indexable and its own canonical. */
export const inSitemap = (p: Pick<Place, "id" | "v">): boolean => !isNoindex(p) && canonicalId(p) === p.id;
