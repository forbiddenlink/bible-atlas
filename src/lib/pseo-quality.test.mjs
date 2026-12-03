// pSEO quality gate on the data behind /place/[slug]. Idea source: github.com/lisbeth718/pseo-skills (MIT).
// Hard checks (must stay at 0): insufficient data, duplicate title, duplicate description.
// Ratchet checks (thin, nearDuplicate): current offenders are listed in pseo-baseline.json; a NEW offender fails.
// Report mode:  PSEO_REPORT=1 pnpm test      Rewrite baseline:  PSEO_WRITE_BASELINE=1 pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { auditPlaces, facts } from "./pseo-quality.ts";
import { DUPLICATE_OF, inSitemap, isNoindex } from "./place-meta.ts";
import { buildSlugs } from "./slugs.ts";

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url), "utf8"));
const failures = auditPlaces(read("../../public/data/places.json"), read("../../public/data/people.json"));
const baselineUrl = new URL("./pseo-baseline.json", import.meta.url);

if (process.env.PSEO_REPORT) {
  for (const [k, v] of Object.entries(failures)) console.log(`pseo ${k}: ${v.length}${v.length ? ` [${v.join(", ")}]` : ""}`);
}
if (process.env.PSEO_WRITE_BASELINE) {
  const { thin, nearDuplicate } = failures;
  fs.writeFileSync(baselineUrl, JSON.stringify({ thin, nearDuplicate }, null, 2) + "\n");
}
const baseline = read("./pseo-baseline.json");

for (const check of ["insufficient", "duplicateTitle", "duplicateDescription"]) {
  test(`pseo: no pages with ${check}`, () => {
    assert.deepEqual(failures[check], []);
  });
}

for (const check of ["thin", "nearDuplicate"]) {
  test(`pseo: no new ${check} pages beyond the baseline`, () => {
    const allowed = new Set(baseline[check]);
    const fresh = failures[check].filter((s) => !allowed.has(s));
    const fixed = baseline[check].filter((s) => !failures[check].includes(s));
    console.log(`pseo ${check}: ${failures[check].length} failing, baseline ${allowed.size}, new ${fresh.length}, fixed ${fixed.length}`);
    assert.deepEqual(fresh, [], `new ${check} pages: add data or exclude them from generateStaticParams and the sitemap`);
  });
}

test("pseo: every listed duplicate points at a real, indexable primary", () => {
  const places = read("../../public/data/places.json");
  for (const [dup, primary] of Object.entries(DUPLICATE_OF)) {
    assert.ok(places.some((p) => p.id === dup), `${dup} exists`);
    const target = places.find((p) => p.id === primary);
    assert.ok(target && inSitemap(target), `${primary} is in the sitemap`);
  }
});

test("pseo: noindexed and canonicalised pages are not counted against the ratchet", () => {
  const places = read("../../public/data/places.json");
  const slugs = buildSlugs(places);
  const excluded = places.filter((p) => !inSitemap(p)).map((p) => slugs.get(p.id));
  for (const s of excluded) {
    assert.ok(!failures.thin.includes(s) && !failures.nearDuplicate.includes(s), `${s} is excluded from the audit`);
  }
  console.log(`pseo excluded from sitemap: ${excluded.length} (noindex ${places.filter(isNoindex).length}, canonicalised ${Object.keys(DUPLICATE_OF).length})`);
});

test("pseo: local cluster counts as a fact only with enough neighbours in range", () => {
  const at = (id, lon) => ({ id, n: id, t: "city", ll: [lon, 31], c: 500, v: ["Gen.1.1"] });
  const near = [at("a", 35), at("b", 35.01), at("c", 35.02), at("d", 35.03)];
  assert.equal(facts(near[0]), 1); // no `all`: cluster ignored
  assert.equal(facts(near[0], near), 2);
  assert.equal(facts(near[0], near.slice(0, 3)), 1); // only 2 neighbours
  assert.equal(facts(near[0], [near[0], ...[1, 2, 3].map((i) => at("far" + i, 40 + i))]), 1); // neighbours too far
});

test("isNoindex is true exactly when a place has no passages", () => {
  assert.equal(isNoindex({ v: [] }), true);
  assert.equal(isNoindex({ v: ["Gen.1.1"] }), false);
});
