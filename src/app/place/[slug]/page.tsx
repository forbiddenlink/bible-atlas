import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { groupVerses } from "@/lib/bible";
import { groups, hints, people, places, slugs, SITE_URL } from "@/lib/place-index";
import { NEARBY_KM, dedupeAlt, nearbyWithDistance, placePath, resolveSlug } from "@/lib/slugs";
import { withPlace } from "@/lib/place-url";
import { canonicalId, isNoindex, placeMeta, groupMeta, displayName as nameWithHint } from "@/lib/place-meta";
import { TIER_LABEL, baseName, tierOf } from "@/lib/types";
import { Swatch } from "@/components/Legend";

export const dynamicParams = false;

export function generateStaticParams() {
  return [...places.map((p) => ({ slug: slugs.get(p.id)! })), ...[...groups.keys()].map((slug) => ({ slug }))];
}

function find(slug: string) {
  const t = resolveSlug(slug, slugs, groups);
  return t?.kind === "place" ? places.find((p) => p.id === t.id) : undefined;
}

function findGroup(slug: string) {
  const t = resolveSlug(slug, slugs, groups);
  return t?.kind === "group" ? t.ids.map((id) => places.find((p) => p.id === id)!) : undefined;
}

const displayName = (id: string, n: string) => nameWithHint(n, hints[id]);
const era = (y?: number) => (y === undefined ? "" : y < 0 ? `${-y} BC` : `AD ${y}`);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = (await params).slug;
  const g = findGroup(slug);
  if (g) {
    const n = baseName(g[0].n);
    const { title, description } = groupMeta(n, g.length);
    const url = placePath(slug);
    return { title, description, alternates: { canonical: url }, openGraph: { title, description, type: "website", url, siteName: "Bible Atlas" }, twitter: { card: "summary", title, description } };
  }
  const p = find(slug);
  if (!p) return {};
  const { title, description } = placeMeta(p, hints[p.id]);
  const url = placePath(slugs.get(p.id)!);
  const canonical = placePath(slugs.get(canonicalId(p))!);
  return {
    title,
    description,
    ...(isNoindex(p) ? { robots: { index: false, follow: true } } : {}),
    alternates: { canonical },
    openGraph: { title, description, type: "website", url: canonical, siteName: "Bible Atlas" },
    twitter: { card: "summary", title, description },
  };
}

export default async function PlacePage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const g = findGroup(slug);
  if (g) {
    const n = baseName(g[0].n);
    return (
      <main className="mx-auto max-w-2xl px-5 py-10 font-serif leading-relaxed">
        <nav className="font-sans text-sm"><Link href="/" className="underline">Bible Atlas</Link></nav>
        <h1 className="mt-6 text-4xl font-semibold leading-tight">{n} in the Bible: {g.length} possible places</h1>
        <p className="mt-3 text-sm">The dataset lists {g.length} separate places named {n}. Choose one to see its location, identification and passages.</p>
        <ul className="mt-5 divide-y divide-rule border-y border-rule">
          {g.map((c) => {
            const first = groupVerses(c.v)[0];
            return (
              <li key={c.id} className="py-3">
                <Link href={placePath(slugs.get(c.id)!)} className="text-xl font-semibold underline">{displayName(c.id, c.n)}</Link>
                <p className="mt-1 font-sans text-sm">
                  {c.t}; at {c.ll[1].toFixed(3)}, {c.ll[0].toFixed(3)}; {TIER_LABEL[tierOf(c.c)].toLowerCase()} (score {Math.round(c.c / 10)} of 100)
                  {first ? `; first passage ${first.name} ${first.text.split(";")[0]}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      </main>
    );
  }
  const p = find(slug);
  if (!p) notFound();
  const tier = tierOf(p.c);
  const groups = groupVerses(p.v);
  const near = nearbyWithDistance(p, places, 6);
  const cluster = nearbyWithDistance(p, places, Infinity, NEARBY_KM).length;
  const books = new Set(groups.map((g) => g.book)).size;
  const born = (p.p ?? []).filter((s) => s.endsWith("b")).map((s) => people[parseInt(s)]);
  const died = (p.p ?? []).filter((s) => s.endsWith("d")).map((s) => people[parseInt(s)]);
  const name = baseName(p.n);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Place",
    name,
    ...(dedupeAlt(name, p.alt).length ? { alternateName: dedupeAlt(name, p.alt) } : {}),
    url: `${SITE_URL}${placePath(slugs.get(p.id)!)}`,
    geo: { "@type": "GeoCoordinates", latitude: p.ll[1], longitude: p.ll[0] },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Place type", value: p.t },
      { "@type": "PropertyValue", name: "Identification confidence (0 to 1000)", value: p.c },
    ],
  };

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 font-serif leading-relaxed">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav className="font-sans text-sm"><Link href="/" className="underline">Bible Atlas</Link></nav>
      <p className="mt-6 font-sans text-xs uppercase tracking-widest text-muted">{p.t}</p>
      <h1 className="text-4xl font-semibold leading-tight">{name}</h1>
      {hints[p.id] && <p className="mt-0.5 font-sans text-sm text-muted">{hints[p.id]}</p>}
      <p className="mt-4 font-sans">
        <Link href={withPlace("/", p.id)} className="inline-block border border-rule px-3 py-2 text-sm underline" style={{ borderRadius: 2 }}>
          Open {name} on the map
        </Link>
      </p>

      {p.alt && <p className="mt-4 text-sm"><span className="text-muted">Also spelled: </span><span className="italic">{p.alt.join(", ")}</span></p>}

      <section aria-labelledby="ctx-h" className="mt-6 border-t border-rule pt-3">
        <h2 id="ctx-h" className="text-xl font-semibold">Context</h2>
        <p className="mt-1 text-sm">
          In the dataset {name} is a {p.t} whose location is rated "{TIER_LABEL[tier].toLowerCase()}"
          {p.v.length > 0 ? `, named in ${p.v.length} ${p.v.length === 1 ? "passage" : "passages"} across ${books} ${books === 1 ? "book" : "books"}` : " and no passages recorded"}
          {p.m && p.m.length > 0 ? `. The leading candidate site is ${p.m[0][0]}${p.m.length > 1 ? `, with ${p.m.length - 1} other ${p.m.length === 2 ? "candidate" : "candidates"}` : ""}` : ""}.
          {near[0] ? ` The closest other place is ${displayName(near[0].place.id, near[0].place.n)}, ${near[0].km < 10 ? near[0].km.toFixed(1) : Math.round(near[0].km)} km away.` : ""}
        </p>
      </section>

      <section aria-labelledby="conf-h" className="mt-6 border-t border-rule pt-3">
        <h2 id="conf-h" className="text-xl font-semibold">Identification</h2>
        <p className="mt-1 flex items-center gap-2 font-sans text-sm"><Swatch tier={tier} /><span>{TIER_LABEL[tier]}, scholarly score {Math.round(p.c / 10)} of 100</span></p>
        {p.m && (
          <>
            <p className="mt-2 font-sans text-sm text-muted">Other candidate sites proposed:</p>
            <ul className="mt-1 font-sans text-sm">
              {p.m.map(([n, s]) => (<li key={n} className="flex justify-between border-b border-rule/60 py-1"><span>{n}</span><span className="text-muted">{Math.round(s / 10)}</span></li>))}
            </ul>
          </>
        )}
        <p className="mt-2 font-sans text-xs text-muted">Plotted at {p.ll[1].toFixed(3)}, {p.ll[0].toFixed(3)} (latitude, longitude).</p>
      </section>

      <section aria-labelledby="ppl-h" className="mt-6 border-t border-rule pt-3">
        <h2 id="ppl-h" className="text-xl font-semibold">People associated</h2>
        {born.length + died.length === 0 ? (
          <p className="mt-1 font-sans text-sm text-muted">No people linked here in the current data (birth and death places only).</p>
        ) : (
          <dl className="mt-1 font-sans text-sm">
            {born.length > 0 && (<><dt className="text-muted">Born here</dt><dd className="font-serif text-base">{born.map((x) => `${x.n}${x.b !== undefined ? ` (${era(x.b)})` : ""}`).join(", ")}</dd></>)}
            {died.length > 0 && (<><dt className="mt-1 text-muted">Died here</dt><dd className="font-serif text-base">{died.map((x) => `${x.n}${x.d !== undefined ? ` (${era(x.d)})` : ""}`).join(", ")}</dd></>)}
          </dl>
        )}
      </section>

      <section aria-labelledby="ref-h" className="mt-6 border-t border-rule pt-3">
        <h2 id="ref-h" className="text-xl font-semibold">Passages ({p.v.length})</h2>
        <ul className="mt-1 text-sm leading-relaxed">
          {groups.map((g) => (<li key={g.book} className="py-1"><span className="font-semibold">{g.name}</span> {g.text}</li>))}
        </ul>
      </section>

      <section aria-labelledby="near-h" className="mt-6 border-t border-rule pt-3">
        <h2 id="near-h" className="text-xl font-semibold">Nearby places</h2>
        <p className="mt-1 font-sans text-sm text-muted">
          {cluster > 0 ? `${cluster} other ${cluster === 1 ? "place lies" : "places lie"} within ${NEARBY_KM} km of ${name} in the dataset. ` : `No other place in the dataset lies within ${NEARBY_KM} km of ${name}. `}
          Closest first, straight-line distance.
        </p>
        <ul className="mt-1 font-sans text-sm">
          {near.map((n) => (
            <li key={n.place.id} className="py-1"><Link href={placePath(slugs.get(n.place.id)!)} className="underline">{displayName(n.place.id, n.place.n)}</Link> <span className="text-muted">({n.place.t}, {n.km < 10 ? n.km.toFixed(1) : Math.round(n.km)} km)</span></li>
          ))}
        </ul>
      </section>

      <p className="mt-8 font-sans text-xs text-muted">
        Place data: OpenBible.info Bible Geocoding Data, CC BY 4.0. <Link href="/about" className="underline">Sources and licenses</Link>
      </p>
    </main>
  );
}
