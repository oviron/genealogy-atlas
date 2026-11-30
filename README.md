# Genealogy Atlas

**English** &nbsp;|&nbsp; [Русский](README.ru.md)

Open-source, **100% client-side**, privacy-first interactive web atlas for exploring evidence-first family histories.

Built as an independent companion to [`genealogy-agent-kit`](https://github.com/oviron/genealogy-agent-kit) (`genkit`), it renders the canonical `data/` + `sources/` workspace format directly in your browser — and also opens standard **GEDCOM 5.5.1 (`.ged`)**, `.zip` archives, portable `.json` bundles, and `genkit`'s `tree.html` exports without uploading a single byte to any server.

---

## Features (v0.1)

- **Interactive Family Tree Canvas**
  - Smooth pan & zoom, top-down and left-right orientations, detailed/compact card densities, minimap, and automatic multi-branch / remarriage layout with marriage year pills.
  - **Lineage Tracer** (highlight direct ancestors & descendants) and **Kinship Path Calculator** (click any two people to find & name the shortest relationship path).
- **Rich Person Inspector Dossier**
  - Editorial biographical card with portrait, maiden name & spelling variants, vital milestones with Julian (`O.S.`) / Gregorian calendar labels, family navigation with history back-button, 12-facet biographical timeline, inline scans, expandable verbatim entry transcripts, and linked hypotheses.
- **Interactive Timeline**
  - **Lifespan Ribbons** (horizontal lifespan bars across centuries with clickable event milestones) and **Event Chronicle** (decade-grouped, category-filterable feed).
- **Interactive Geography & Migration Map**
  - Built on Leaflet + OpenStreetMap (zero API keys), featuring sized place markers, curved migration arcs (whole family or selected person), a time-window slider, historical attested names & jurisdictions, a built-in offline gazetteer, on-demand Nominatim geocoding with local caching, manual coordinate entry, and `geocache.json` export.
- **Photos & Archival Scans Gallery + Lightbox**
  - Browse portraits, zoomed record crops, and full scans locally via browser `ObjectURL`s; inspect handwriting with zoom, pan, 90° rotation, and side-by-side archival citation & verbatim transcript.
- **Archive & Proof Explorer**
  - Dedicated evidence-first tabs for People (with 12-facet biographical coverage bars), Sources, Entries, Hypotheses (showing independent verification `found_by → verified_by`, competing explanations, and decisive tests), Research Lines, and recurring FAN associates.
- **Privacy Mode & Bilingual UI**
  - Instant **Public Mode** toggle redacts living/unknown individuals, private `bio_notes`, and living-touching entries right in the browser.
  - Built-in **English / Russian** switch, **Light / Dark** archival themes, and **`⌘K` / `Ctrl+K`** global search.

---

## Quick Start

```sh
git clone https://github.com/oviron/genealogy-atlas.git
cd genealogy-atlas
npm install
npm run dev
```

Open `http://127.0.0.1:5179` to explore the built-in synthetic demo (**Lindholm–Volkov Family Archive**), then drag-and-drop or pick your own workspace folder, `.zip`, `.ged`, `.json`, or `tree.html` file.

### Mount a Local `genkit` Workspace Directly (Dev Convenience)

When working locally on your own `genealogy-agent-kit` project, you can auto-mount its `data/` and `sources/` read-only during development without copying or committing any personal data:

```sh
GENKIT_WORKSPACE=/path/to/your-genealogy-project npm run dev
```

### Build Static Bundle

```sh
npm test
npm run build
```

Deploy `dist/` to any static host (GitHub Pages, Cloudflare Pages, Netlify, or open locally via `npm run preview`).

---

## Supported Data Formats

| Format | How to Load | Media / Scans |
|---|---|---|
| **`genkit` workspace folder** (`project.json`, `data/`, `sources/`) | Click **Load Data → Open Workspace Folder** or drag-and-drop folder onto window | Rendered locally via browser `ObjectURL` |
| **Workspace `.zip` archive** | Drag-and-drop `.zip` | Extracted in-memory in browser |
| **GEDCOM 5.5.1 (`.ged`)** | Drag-and-drop `.ged` | Individuals, families, vital/life events, sources |
| **Portable Atlas `.json` / `genkit` `tree.html`** | Drag-and-drop file | Embedded payload |

---

## License

MIT — see [LICENSE](LICENSE).
