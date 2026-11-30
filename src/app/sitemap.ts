import type { MetadataRoute } from "next";
import { places, slugs, groups, SITE_URL } from "@/lib/place-index";
import { buildSitemapEntries } from "@/lib/slugs";

export default function sitemap(): MetadataRoute.Sitemap {
  return buildSitemapEntries(SITE_URL, places, slugs, groups);
}
