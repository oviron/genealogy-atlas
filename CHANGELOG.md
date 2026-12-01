# Changelog

All notable changes to `genealogy-atlas` are documented in this file.

## [0.1.0] - 2026-12-01

Initial open-source release — a 100% client-side, privacy-first interactive web atlas compatible with [`genealogy-agent-kit`](https://github.com/oviron/genealogy-agent-kit) canonical workspaces (`data/` + `sources/`), GEDCOM 5.5.1 (`.ged`), `.zip` archives, portable JSON bundles, and `tree.html` exports.

### Tree Canvas & Lineage Navigation
- **Deterministic pedigree-aware layout:** exact BFS generation alignment across asymmetric lines, staggered multi-family bus lanes, marriage year pills, top-down and left-right orientations, detailed and compact card densities, and minimap.
- **Strict paternal / maternal column separation:** enforces non-overhanging branch columns at every parent split (`strictColumns`), renders the vertical dividing axis and archival branch header pills, tints branch edges, and provides a one-click **Full Tree | Direct Ancestors** mode toggle.
- **Interactive tools:** **Lineage Tracer** (highlight direct ancestors & descendants) and **Kinship Path Calculator** (RU/EN relationship path naming between any two individuals).

### Dossier, Timeline, Map, Gallery & Archive Views
- **Person Inspector:** portrait avatars extracted safely from person/entry media (filtering out document scans and grave markers), maiden names & spelling variants, Julian (`O.S.`) / Gregorian calendar support, 12-facet life events, inline scans, verbatim transcripts, and linked hypotheses.
- **Interactive Timeline:** Lifespan Ribbons and Event Chronicle modes with category filtering and sorting.
- **Geography & Migration Map:** Leaflet + OpenStreetMap (zero API keys) with place markers, curved migration arcs, time-window slider, historical attested names & jurisdictions, Unicode-safe offline gazetteer, on-demand Nominatim geocoding with local caching, manual coordinate editing, and `geocache.json` export.
- **Media Gallery & Lightbox:** local `ObjectURL` rendering for portraits, zoomed record crops, and full scans with pan, zoom, 90° rotation, and side-by-side citations & verbatim transcripts.
- **Evidence & FAN Explorer:** tabs for People (with 12-facet coverage bars), Sources, Entries, Hypotheses (`found_by -> verified_by`, competing explanations, decisive tests), Research Lines, and recurring FAN associates.

### Privacy, Formats & Localization
- **Client-side Public Mode:** instant redaction of living and `living: "unknown"` individuals, private `bio_notes`, living-touching events, and recent unlinked third-party mentions, with matching `-public.json` export.
- **Zero-flash local dev mounting:** `GENKIT_WORKSPACE=/path/to/project npm run dev` mounts local workspaces seamlessly in dev without flashing demo data, while static production builds launch cleanly offline with the built-in synthetic **Lindholm–Volkov** demo.
- **UI polish:** bilingual English / Russian interface, Light / Dark archival themes, and `Cmd+K` / `Ctrl+K` global search.
