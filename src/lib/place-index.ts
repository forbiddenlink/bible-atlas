import placesJson from "../../public/data/places.json";
import peopleJson from "../../public/data/people.json";
import { buildSlugs } from "./slugs.ts";
import { buildHints, type Person, type Place } from "./types.ts";

export const places = placesJson as Place[];
export const people = peopleJson as Person[];
/** place id to slug */
export const slugs = buildSlugs(places);
export const hints = buildHints(places);
export const SITE_URL = "https://bible-atlas-five.vercel.app";
