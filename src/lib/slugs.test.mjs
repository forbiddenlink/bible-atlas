import { test } from "node:test";
import assert from "node:assert/strict";
import { slugify, buildSlugs, placeIdForSlug, placePath, buildSitemapEntries, nearbyPlaces, duplicateGroups, resolveSlug, dedupeAlt } from "./slugs.ts";

const P = (id, n, ll = [35, 31]) => ({ id, n, t: "settlement", ll, c: 500, v: ["Gen.1.1"] });

test("slugify makes lowercase ascii hyphenated slugs", () => {
  assert.equal(slugify("Abel-beth-maacah"), "abel-beth-maacah");
  assert.equal(slugify("Sea of Galilee"), "sea-of-galilee");
  assert.equal(slugify("  Ashdod!! "), "ashdod");
  assert.equal(slugify("Béthel"), "bethel");
  assert.equal(slugify("Zorah's Hill"), "zorahs-hill");
  assert.equal(slugify("???"), "");
});

test("buildSlugs drops OpenBible numerals and keeps unique names plain", () => {
  const m = buildSlugs([P("a1", "Bethel 1"), P("a2", "Hebron")]);
  assert.equal(m.get("a2"), "hebron");
  assert.equal(m.get("a1"), "bethel");
});

test("buildSlugs suffixes every member of a duplicate group with its id", () => {
  const m = buildSlugs([P("aaa1111", "Antioch 1"), P("bbb2222", "Antioch 2"), P("ccc3333", "Hebron")]);
  assert.equal(m.get("aaa1111"), "antioch-aaa1111");
  assert.equal(m.get("bbb2222"), "antioch-bbb2222");
  assert.equal(m.get("ccc3333"), "hebron");
});

test("buildSlugs is deterministic regardless of input order", () => {
  const a = [P("x1", "Bethsaida 1"), P("x2", "Bethsaida 2"), P("x3", "Dan")];
  const m1 = buildSlugs(a);
  const m2 = buildSlugs([...a].reverse());
  assert.deepEqual([...m1].sort(), [...m2].sort());
});

test("buildSlugs never emits a duplicate slug, even for crafted collisions", () => {
  const places = [P("a", "Foo Bar"), P("b", "Foo-Bar"), P("c", "Foo Bar a"), P("d", "!!!")];
  const m = buildSlugs(places);
  assert.equal(new Set(m.values()).size, places.length);
  assert.equal(m.get("d"), "place-d");
});

test("placeIdForSlug resolves known slugs and rejects others", () => {
  const m = buildSlugs([P("aaa1111", "Antioch 1"), P("bbb2222", "Antioch 2"), P("ccc3333", "Hebron")]);
  assert.equal(placeIdForSlug("hebron", m), "ccc3333");
  assert.equal(placeIdForSlug("antioch-aaa1111", m), "aaa1111");
  assert.equal(placeIdForSlug("antioch", m), null);
  assert.equal(placeIdForSlug("Hebron", m), null);
  assert.equal(placeIdForSlug("__proto__", m), null);
  assert.equal(placeIdForSlug("constructor", m), null);
  assert.equal(placeIdForSlug("", m), null);
});

test("placePath builds the page path", () => {
  assert.equal(placePath("hebron"), "/place/hebron");
});

test("buildSitemapEntries lists the site pages and every place once", () => {
  const places = [P("a", "Hebron"), P("b", "Dan")];
  const m = buildSlugs(places);
  const e = buildSitemapEntries("https://example.test", places, m);
  const urls = e.map((x) => x.url);
  assert.deepEqual(urls.slice(0, 2), ["https://example.test", "https://example.test/about"]);
  assert.ok(urls.includes("https://example.test/place/hebron"));
  assert.ok(urls.includes("https://example.test/place/dan"));
  assert.equal(urls.length, 4);
  assert.equal(new Set(urls).size, 4);
});

test("nearbyPlaces returns closest others, excluding self, deterministic", () => {
  const places = [P("a", "A", [35, 31]), P("b", "B", [35.1, 31]), P("c", "C", [36, 31]), P("d", "D", [35.05, 31])];
  assert.deepEqual(nearbyPlaces(places[0], places, 2).map((p) => p.id), ["d", "b"]);
  assert.deepEqual(nearbyPlaces(places[0], places, 9).map((p) => p.id), ["d", "b", "c"]);
});

test("duplicate bare slug resolves to a disambiguation group; unknown slug is null", () => {
  const places = [P("aaa1111", "Bethel 1"), P("bbb2222", "Bethel 2"), P("ccc3333", "Hebron")];
  const m = buildSlugs(places);
  const g = duplicateGroups(places, m);
  assert.deepEqual([...g.keys()], ["bethel"]);
  assert.deepEqual(resolveSlug("bethel", m, g), { kind: "group", ids: ["aaa1111", "bbb2222"] });
  assert.deepEqual(resolveSlug("bethel-aaa1111", m, g), { kind: "place", id: "aaa1111" });
  assert.deepEqual(resolveSlug("hebron", m, g), { kind: "place", id: "ccc3333" });
  assert.equal(resolveSlug("nope", m, g), null);
  assert.equal(resolveSlug("__proto__", m, g), null);
  assert.equal(resolveSlug("constructor", m, g), null);
});

test("sitemap includes disambiguation pages", () => {
  const places = [P("aaa1111", "Bethel 1"), P("bbb2222", "Bethel 2")];
  const m = buildSlugs(places);
  const urls = buildSitemapEntries("https://e.test", places, m, duplicateGroups(places, m)).map((x) => x.url);
  assert.ok(urls.includes("https://e.test/place/bethel"));
  assert.equal(urls.length, 5);
});

test("dedupeAlt drops the place name and case-insensitive repeats", () => {
  assert.deepEqual(dedupeAlt("Antioch", ["Antioch", "antioch", "Antioch of Syria", "ANTIOCH OF SYRIA", " "]), ["Antioch of Syria"]);
  assert.deepEqual(dedupeAlt("X", undefined), []);
});

test("sitemap excludes places with no passages and canonicalised duplicates", () => {
  const mk = (id, v) => ({ id, n: `P${id}`, t: "city", ll: [35, 31], c: 500, v });
  const places = [mk("keep", ["Gen.1.1"]), mk("empty", []), mk("aacc081", ["Gen.1.1"]), mk("aaa3eca", ["Gen.1.1"])];
  const m = buildSlugs(places);
  const urls = buildSitemapEntries("https://e.test", places, m).map((x) => x.url);
  assert.ok(urls.includes("https://e.test/place/" + m.get("keep")));
  assert.ok(urls.includes("https://e.test/place/" + m.get("aaa3eca")));
  assert.ok(!urls.includes("https://e.test/place/" + m.get("empty")), "no-passage place is excluded");
  assert.ok(!urls.includes("https://e.test/place/" + m.get("aacc081")), "duplicate is excluded");
  assert.equal(urls.length, 4);
});
