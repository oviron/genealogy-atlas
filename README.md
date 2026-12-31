<div align="center">

<img src="assets/hero-banner.png" alt="genealogy-atlas — Privacy-first interactive web atlas for evidence-first family histories" width="100%" />

<br />
<br />

**English** &nbsp;|&nbsp; [Русский](README.ru.md)

<br />

[![Release](https://img.shields.io/badge/release-v0.1.0-c89b3c?style=for-the-badge)](CHANGELOG.md)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-8e3b2e?style=for-the-badge)](https://oviron.github.io/genealogy-atlas/)
[![CI](https://img.shields.io/github/actions/workflow/status/oviron/genealogy-atlas/ci.yml?branch=main&style=for-the-badge&label=CI)](https://github.com/oviron/genealogy-atlas/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-38b2ac?style=for-the-badge)](LICENSE)
[![100% Client-Side](https://img.shields.io/badge/privacy-100%25%20client--side-2e7d32?style=for-the-badge)](#privacy-by-design)

[![Companion: genealogy-agent-kit](https://img.shields.io/badge/Companion-genealogy--agent--kit-1e293b?style=flat-square)](https://github.com/oviron/genealogy-agent-kit)
[![Formats](https://img.shields.io/badge/Formats-genkit%20%C2%B7%20GEDCOM%205.5.1%20%C2%B7%20ZIP%20%C2%B7%20JSON-1e293b?style=flat-square)](#supported-data-formats)
[![Privacy](https://img.shields.io/badge/Privacy-Public%20Mode%20Redaction-1e293b?style=flat-square)](#privacy-by-design)
[![Bilingual](https://img.shields.io/badge/UI-EN%20%C2%B7%20RU%20%C2%B7%20Light%20%C2%B7%20Dark-1e293b?style=flat-square)](#features)

</div>

---

**`genealogy-atlas`** is an open-source, **100% client-side**, privacy-first interactive web atlas for exploring evidence-first family histories, biographies, maps, and archival scans directly in the browser.

Built as an independent visual companion to **[`genealogy-agent-kit`](https://github.com/oviron/genealogy-agent-kit)** (`genkit`), it loads any `genkit` workspace (`data/` + `sources/`), standard **GEDCOM 5.5.1 (`.ged`)**, `.zip` archives, portable `.json` bundles, or `tree.html` exports locally on your machine — **without uploading a single byte to any server**.

👉 **[Open the Live Demo (Synthetic Archive)](https://oviron.github.io/genealogy-atlas/)** — explores the built-in zero-PII **Lindholm–Volkov** dataset immediately, or drop your own files onto the canvas.

---

## Why Plain Tree Viewers Fall Short

| Limitation in Typical Tree Viewers | How `genealogy-atlas` Solves It |
|---|---|
| **Left-biased, tangled layouts:** unequal ancestor depths overhang across lines; fathers' and mothers' families interleave | **Strict Column & Contours Engine:** exact BFS generation alignment + non-overhanging `strictColumns` splits keep paternal and maternal lines cleanly separated, plus a one-click **Direct Ancestors** view. |
| **Only dry dates, no proof trail:** names appear without transcripts, citations, confidence levels, or competing hypotheses | **Evidence-First Inspector & Archive View:** every vital event links straight to verbatim entry transcripts, `found_by → verified_by` hypotheses, competing explanations, and 12-facet biography coverage. |
| **Static PNGs or separate map spreadsheets:** migration history stays buried in text notes | **Interactive Migration Map & Timelines:** Leaflet + OpenStreetMap (zero API keys) plots historical places, attested names, and curved migration arcs with a time-window slider and offline gazetteer. |
| **High privacy risk on shared hosts:** uploading `.ged` or family folders leaks living relatives and scans | **100% Browser Processing + Public Mode:** folders and scans load via local browser `ObjectURL`s; one-click **Public Mode** redacts living/`unknown` individuals and exports sanitized `-public.json`. |

---

## Preview (Built-in Synthetic Archive)

<table>
  <tr>
    <td width="50%">
      <img src="assets/demo-tree.png" alt="Interactive Tree Canvas & Person Inspector" />
      <p align="center"><sub><b>Tree Canvas &amp; Person Inspector</b> — exact generation bands, O.S. Julian dates, portraits, and clickable family relations.</sub></p>
    </td>
    <td width="50%">
      <img src="assets/demo-map.png" alt="Interactive Migration Map & Public Mode" />
      <p align="center"><sub><b>Geography &amp; Migration Map</b> — OpenStreetMap layers, historical migration arcs, time slider, and Public Mode redaction.</sub></p>
    </td>
  </tr>
</table>

---

## Architecture & Companion Ecosystem

```mermaid
flowchart LR
    subgraph Input["Your Local Data (Never Leaves Browser)"]
        GK["genealogy-agent-kit<br/>data/ + sources/"]
        EXT["Standalone Archives<br/>GEDCOM .ged · .zip · .json · tree.html"]
    end

    GK -->|"Folder picker / Drag & Drop<br/>or GENKIT_WORKSPACE in dev"| L["Client-Side Loader<br/>+ ObjectURL Media Resolver"]
    EXT -->|"Drag & Drop"| L

    L --> P{"Privacy Gate<br/>(Optional Public Mode)"}
    P --> V1["Interactive Tree<br/>Paternal / Maternal Split<br/>Kinship Path &amp; Lineage"]
    P --> V2["Timelines &amp; Map<br/>Lifespan Ribbons<br/>Migration Arcs"]
    P --> V3["Gallery &amp; Proof<br/>Pan/Zoom Lightbox<br/>Hypotheses &amp; FAN"]
```

---

## Quick Start

### 1. Use Online (Zero Install)

Visit **[oviron.github.io/genealogy-atlas](https://oviron.github.io/genealogy-atlas/)** and drag-and-drop your `genkit` workspace folder, `.zip`, `.ged`, `.json`, or `tree.html` onto the window. Everything runs inside your browser tab.

### 2. Run Locally (Node.js 22.12+)

```sh
git clone https://github.com/oviron/genealogy-atlas.git
cd genealogy-atlas
npm install
npm run dev
```

Open `http://127.0.0.1:5179` to explore the built-in synthetic **Lindholm–Volkov Family Archive**.

### 3. Mount a Local `genealogy-agent-kit` Workspace (Dev Convenience)

When researching locally with [`genkit`](https://github.com/oviron/genealogy-agent-kit), auto-mount `data/` and `sources/` read-only without copying files or leaking personal data into git:

```sh
GENKIT_WORKSPACE=/path/to/your-family-project npm run dev
```

### 4. Build Static Bundle

```sh
npm run typecheck
npm test
npm run build
```

Deploy `dist/` to any static host (GitHub Pages workflow is included in [`.github/workflows/pages.yml`](.github/workflows/pages.yml)), or preview locally via `npm run preview`.

---

## Features

- **Interactive Family Tree Canvas**
  - Smooth pan & zoom, **Top–Down** and **Left–Right** orientations, **Detailed** and **Compact** card densities, minimap, and staggered bus lanes so multi-family edges stay readable.
  - **Strict Paternal / Maternal Branch Columns:** prevents deeper branches of one line from overhanging above another, with a clear dividing axis, branch labels, tinted lineage paths, and a **Full Tree | Direct Ancestors** switch.
  - **Lineage Tracer** (highlights direct ancestors & descendants) and **Kinship Path Calculator** (click any two individuals to compute & name their exact RU/EN relationship path).
- **Rich Person Inspector Dossier**
  - Portrait-first card avatars (separating portraits from full document scans and grave photos), maiden names & spelling variants, Julian (`O.S.`) / Gregorian dates, bidirectional family links with history back-button, 12 biographical facets, inline scans, verbatim transcripts, and linked hypotheses.
- **Interactive Timeline**
  - **Lifespan Ribbons** across centuries with clickable milestones and **Event Chronicle** feed filterable by category.
- **Geography & Migration Map**
  - Built on Leaflet + OpenStreetMap (zero API keys) with sized place markers, curved migration arcs (whole family or selected person), a time-window slider, historical attested names & jurisdictions, a Unicode-safe offline gazetteer, optional on-demand Nominatim geocoding with local caching, manual coordinate editing, and `geocache.json` export.
- **Photos & Archival Scans Gallery + Lightbox**
  - Browse portraits, zoomed record crops, and full scans locally via browser `ObjectURL`s; inspect manuscript handwriting with zoom, pan, 90° rotation, and side-by-side citations & verbatim transcripts.
- **Archive & Proof Explorer**
  - Dedicated tabs for People (with 12-facet biographical coverage bars), Sources, Entries, Hypotheses (`found_by → verified_by`, competing explanations, decisive tests), Research Lines, and recurring FAN associates.
- **Bilingual & Archival Themes**
  - Instant **English / Russian** UI switcher, warm paper **Light** & **Dark** themes, and **`⌘K` / `Ctrl+K`** command search.

---

## Supported Data Formats

| Format | How to Load | Media / Scans |
|---|---|---|
| **[`genealogy-agent-kit`](https://github.com/oviron/genealogy-agent-kit) workspace** (`project.json`, `data/`, `sources/`) | **Load Data → Open Workspace Folder**, drag-and-drop folder, or `GENKIT_WORKSPACE=...` | Rendered locally via browser `ObjectURL` |
| **Workspace `.zip` archive** | Drag-and-drop `.zip` or pick file | Extracted in-memory in browser |
| **GEDCOM 5.5.1 (`.ged`)** | Drag-and-drop `.ged` or pick file | Individuals, families, vital & biographical events, sources |
| **Portable Atlas `.json` / `genkit` `tree.html`** | Drag-and-drop file | Embedded payload |

---

## Privacy by Design

- **Zero backend, zero telemetry:** `genealogy-atlas` is a pure static client-side web app. Local folders, `.ged` files, transcripts, and scan images are never transmitted off your device. (On-demand map geocoding in Map View queries OpenStreetMap Nominatim strictly for *place names*, only when explicitly clicked, or falls back to the built-in offline gazetteer.)
- **Public Mode matching `genkit build --public`:** redacts `living: true` and `living: "unknown"` (without confirmed death) individuals, strips private `bio_notes`, `events[].note`, living-touching events, and recent (<100 yr) third-party mentions, and exports sanitized `-public.json`.

---

## Companion Ecosystem

Looking for an AI-assisted archival research workflow to *build* and *verify* canonical workspaces before exploring them here? Check out **[`oviron/genealogy-agent-kit`](https://github.com/oviron/genealogy-agent-kit)** — agent skills, context firewall, multi-agent GPS verification, and the zero-dependency `genkit` CLI.

---

## Contributing & License

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [CHANGELOG.md](CHANGELOG.md). Please ensure all commits stay strictly free of real personal data.

Licensed under the [MIT License](LICENSE).
