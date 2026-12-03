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
