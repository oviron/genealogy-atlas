# Contributing to Genealogy Atlas

Contributions are warmly welcome! `genealogy-atlas` is designed to be a fast, format-agnostic, **100% client-side** companion for evidence-first genealogy archives.

## Non-Negotiable Boundaries

- **Zero personal data (PII) in commits:** never commit real family data, living-person details, archival scans, personal GEDCOM files, or real `geocache.json` coordinates. Any sample or test fixture must use synthetic data only (like the built-in *Lindholm–Volkov* archive in `src/lib/demoData.ts`).
- **Strictly client-side & privacy-first:** never introduce telemetry, remote analytics, or backend uploads for family data, transcripts, or scans. All parsing (`data/`, `.zip`, `.ged`, `.json`, `tree.html`), image rendering (`ObjectURL`), and privacy redaction must happen locally in the browser.
- **Format-agnostic support:** keep compatibility with `genealogy-agent-kit` canonical `data/` + `sources/` layout alongside standalone GEDCOM 5.5.1 and portable JSON bundles.
- **Keep `--public` redaction intact:** changes to `src/lib/privacy.ts` or exports must never expose living or `living: "unknown"` individuals, private `bio_notes`, or recent third-party mentions.

## Local Development & Checks

```sh
# 1. Install dependencies
npm ci

# 2. Typecheck, unit tests, and production build
npm run typecheck
npm test
npm run build
```

You can test against your own local `genealogy-agent-kit` project read-only without copying files into the repo:

```sh
GENKIT_WORKSPACE=/path/to/your-family-project npm run dev
```
