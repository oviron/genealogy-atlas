# Genealogy Atlas

Open-source, privacy-first, 100% client-side interactive web atlas for exploring evidence-first genealogy workspaces (`genealogy-agent-kit` / `genkit` canonical format, GEDCOM 5.5.1, ZIP archives, JSON bundles, and `tree.html` exports).

## Non-Negotiable Boundaries

- **Zero personal data in repo:** never commit real family trees, living-person PII, personal scans, or real geocache coordinates. Built-in demo data (`src/lib/demoData.ts`) must remain 100% synthetic.
- **Client-side & privacy-first:** all workspace parsing, image rendering (`ObjectURL`), and privacy redaction run locally in the browser with no backend server. `GENKIT_WORKSPACE` in `vite.config.ts` is strictly a local dev-server convenience and must never bundle workspace files into `dist/`.
- **Format-agnostic:** stay compatible with `genealogy-agent-kit` canonical `data/` + `sources/` layout while keeping GEDCOM 5.5.1 and portable JSON support working independently.

## Repository Map

- `src/types/genealogy.ts` — canonical schema types matching `genkit` v1 (`people`, `families`, `places`, `sources`, `entries`, `hypotheses`, `board`, `searches`).
- `src/lib/loaders.ts` — browser folder / File System Access API / `.zip` / `.ged` / `.json` / `tree.html` / dev-endpoint loaders and media resolvers.
- `src/lib/treeLayout.ts` — deterministic multi-component, multi-spouse family tree layout engine.
- `src/lib/kinship.ts` — lineage tracing, shortest kinship path calculator (RU/EN), facet coverage, and recurring FAN associate extraction.
- `src/lib/places.ts` — place extraction, Unicode-safe offline gazetteer, OpenStreetMap Nominatim on-demand geocoder, and migration arcs.
- `src/lib/privacy.ts` — client-side `--public` redaction matching `genkit`'s privacy contract.
- `src/lib/demoData.ts` — zero-PII synthetic multi-generational demo dataset.
- `src/components/` — `TreeView`, `TimelineView`, `MapView`, `GalleryView`, `ArchiveView`, `PersonInspector`, `MediaLightbox`, `CommandSearch`, `ImportModal`.
- `tests/atlas.test.ts` — Vitest unit test suite.

## Verification Commands

```sh
npm test
npm run build
```
