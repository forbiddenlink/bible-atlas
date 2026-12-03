// pSEO quality gate on the data behind /place/[slug]. Idea source: github.com/lisbeth718/pseo-skills (MIT).
// Hard checks (must stay at 0): insufficient data, duplicate title, duplicate description.
// Ratchet checks (thin, nearDuplicate): current offenders are listed in pseo-baseline.json; a NEW offender fails.
// Report mode:  PSEO_REPORT=1 pnpm test      Rewrite baseline:  PSEO_WRITE_BASELINE=1 pnpm test
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { auditPlaces } from "./pseo-quality.ts";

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
