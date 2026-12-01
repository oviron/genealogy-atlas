import JSZip from 'jszip';
import type {
  AtlasDataset,
  Board,
  Entry,
  Family,
  GeoCoord,
  Hypothesis,
  MediaRef,
  Person,
  PersonEvent,
  Place,
  ProjectConfig,
  ResolvedMediaItem,
  SearchRow,
  Source,
  TimelineItem,
} from '../types/genealogy';
import { extractYear, formatDate, getDisplayName, parseDate } from './dates';

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.avif']);
const PDF_EXTS = new Set(['.pdf']);

export function normalizeRelPath(raw: string): string {
  return raw
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

/**
 * Ensures bidirectional families_as_child / families_as_spouse links are synced
 * directly from families.json even if a person record omitted the reverse pointer.
 */
export function normalizeDataset(dataset: AtlasDataset): AtlasDataset {
  const people: Record<string, Person> = {};
  for (const [pid, p] of Object.entries(dataset.people)) {
    people[pid] = {
      ...p,
      id: p.id || pid,
      names: p.names || {},
      events: Array.isArray(p.events) ? p.events : [],
      bio_notes: Array.isArray(p.bio_notes) ? p.bio_notes : [],
      source_entries: Array.isArray(p.source_entries) ? [...p.source_entries] : [],
      media: Array.isArray(p.media) ? p.media : [],
      families_as_child: Array.isArray(p.families_as_child) ? [...p.families_as_child] : [],
      families_as_spouse: Array.isArray(p.families_as_spouse) ? [...p.families_as_spouse] : [],
    };
  }

  for (const [fid, fam] of Object.entries(dataset.families)) {
    for (const cid of fam.children || []) {
      const child = people[cid];
      if (child && !child.families_as_child!.includes(fid)) {
        child.families_as_child!.push(fid);
      }
    }
    for (const sp of [fam.partner1, fam.partner2]) {
      if (sp && people[sp] && !people[sp].families_as_spouse!.includes(fid)) {
        people[sp].families_as_spouse!.push(fid);
      }
    }
  }

  // Also link entry mentions back to person.source_entries if missing
  for (const entry of Object.values(dataset.entries)) {
    for (const m of entry.mentions || []) {
      if (m.person_id && people[m.person_id]) {
        const list = people[m.person_id].source_entries!;
        if (!list.includes(entry.id)) list.push(entry.id);
      }
    }
  }

  return {
    ...dataset,
    people,
  };
}

export function revokeDatasetBlobs(dataset: AtlasDataset | null | undefined): void {
  if (!dataset?._blobUrls) return;
  for (const url of dataset._blobUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}

function stripCommonRootPrefix(paths: string[]): (p: string) => string {
  const norm = paths.map(normalizeRelPath);
  const anchor = norm.find(
    (p) =>
      p === 'project.json' ||
      p.endsWith('/project.json') ||
      p === 'data/people.json' ||
      p.endsWith('/data/people.json'),
  );
  if (!anchor) return normalizeRelPath;
  const idx = anchor.endsWith('project.json')
    ? anchor.length - 'project.json'.length
    : anchor.length - 'data/people.json'.length;
  const prefix = anchor.slice(0, idx);
  return (raw: string) => {
    const n = normalizeRelPath(raw);
    return prefix && n.startsWith(prefix) ? n.slice(prefix.length) : n;
  };
}

function parseJsonSafe<T>(text: string, label: string, warnings: string[], fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    warnings.push(`Failed to parse ${label}: ${err instanceof Error ? err.message : String(err)}`);
    return fallback;
  }
}

function parseJsonlSafe(text: string, label: string, warnings: string[]): SearchRow[] {
  const rows: SearchRow[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].trim();
    if (!s) continue;
    try {
      rows.push(JSON.parse(s) as SearchRow);
    } catch {
      warnings.push(`Skipped malformed JSONL line ${i + 1} in ${label}`);
    }
  }
  return rows;
}

interface TextFileMap {
  getText(relPath: string): Promise<string | null>;
  listPaths(): string[];
  resolveMediaUrl(relPath: string): Promise<string | null>;
  blobUrls: string[];
}

async function assembleFromWorkspaceReader(reader: TextFileMap, originLabel: string): Promise<AtlasDataset> {
  const warnings: string[] = [];
  const allPaths = reader.listPaths();

  let config: ProjectConfig = {
    schema_version: 1,
    title: originLabel || 'Family Tree',
    language: 'English',
  };
  const cfgText = await reader.getText('project.json');
  if (cfgText) {
    config = { ...config, ...parseJsonSafe<Partial<ProjectConfig>>(cfgText, 'project.json', warnings, {}) };
  }

  const peopleRaw = await reader.getText('data/people.json');
  const peopleDoc = peopleRaw
    ? parseJsonSafe<{ people?: Record<string, Person> }>(peopleRaw, 'data/people.json', warnings, {})
    : {};
  const people: Record<string, Person> = peopleDoc.people || {};

  const famRaw = await reader.getText('data/families.json');
  const famDoc = famRaw
    ? parseJsonSafe<{ families?: Record<string, Family> }>(famRaw, 'data/families.json', warnings, {})
    : {};
  const families: Record<string, Family> = famDoc.families || {};

  const placeRaw = await reader.getText('data/places.json');
  const placeDoc = placeRaw
    ? parseJsonSafe<{ places?: Record<string, Place> }>(placeRaw, 'data/places.json', warnings, {})
    : {};
  const places: Record<string, Place> = placeDoc.places || {};

  const srcRaw = await reader.getText('data/sources.json');
  const srcDoc = srcRaw
    ? parseJsonSafe<{ sources?: Record<string, Source> }>(srcRaw, 'data/sources.json', warnings, {})
    : {};
  const sources: Record<string, Source> = srcDoc.sources || {};

  const boardRaw = await reader.getText('data/board.json');
  const board: Board = boardRaw
    ? parseJsonSafe<Board>(boardRaw, 'data/board.json', warnings, { lines: [] })
    : { lines: [] };
  if (!Array.isArray(board.lines)) board.lines = [];

  const searchesRaw = await reader.getText('data/searches.jsonl');
  const searches = searchesRaw ? parseJsonlSafe(searchesRaw, 'data/searches.jsonl', warnings) : [];

  const entries: Record<string, Entry> = {};
  const entryPaths = allPaths.filter((p) => /^data\/entries\/[^/]+\.json$/i.test(p));
  await Promise.all(
    entryPaths.map(async (ep) => {
      const txt = await reader.getText(ep);
      if (!txt) return;
      const rec = parseJsonSafe<Entry | null>(txt, ep, warnings, null);
      if (rec && rec.id) entries[rec.id] = rec;
    }),
  );

  const hypotheses: Record<string, Hypothesis> = {};
  const hypPaths = allPaths.filter((p) => /^data\/hypotheses\/[^/]+\.json$/i.test(p));
  await Promise.all(
    hypPaths.map(async (hp) => {
      const txt = await reader.getText(hp);
      if (!txt) return;
      const rec = parseJsonSafe<Hypothesis | null>(txt, hp, warnings, null);
      if (rec && rec.id) hypotheses[rec.id] = rec;
    }),
  );

  let geoOverrides: Record<string, GeoCoord> | undefined;
  const geoRaw = (await reader.getText('geocache.json')) || (await reader.getText('data/geocache.json'));
  if (geoRaw) {
    geoOverrides = parseJsonSafe<Record<string, GeoCoord>>(geoRaw, 'geocache.json', warnings, {});
  }

  // Resolve media URLs for every image/PDF file present in the workspace
  const mediaUrls: Record<string, string> = {};
  const mediaPaths = allPaths.filter((p) => {
    const ext = p.slice(p.lastIndexOf('.')).toLowerCase();
    return IMAGE_EXTS.has(ext) || PDF_EXTS.has(ext);
  });
  await Promise.all(
    mediaPaths.map(async (mp) => {
      const url = await reader.resolveMediaUrl(mp);
      if (url) mediaUrls[mp] = url;
    }),
  );

  if (Object.keys(people).length === 0) {
    // Check if there's a tree.ged we can fall back to
    const gedText = await reader.getText('tree.ged');
    if (gedText) {
      const gedDs = parseGedcom(gedText, `${originLabel} (tree.ged)`);
      return { ...gedDs, mediaUrls: { ...mediaUrls, ...gedDs.mediaUrls }, _blobUrls: reader.blobUrls };
    }
    warnings.push('No people found in data/people.json.');
  }

  return normalizeDataset({
    config,
    people,
    families,
    places,
    sources,
    entries,
    hypotheses,
    board,
    searches,
    mediaUrls,
    geoOverrides,
    originLabel,
    warnings,
    _blobUrls: reader.blobUrls,
  });
}

/**
 * Parses GEDCOM 5.5.1 files into an AtlasDataset so the viewer is genuinely agnostic.
 */
export function parseGedcom(text: string, originLabel = 'GEDCOM Import'): AtlasDataset {
  const warnings: string[] = [];
  const people: Record<string, Person> = {};
  const families: Record<string, Family> = {};
  const sources: Record<string, Source> = {};
  let title = originLabel;

  type Node = { level: number; xref?: string; tag: string; value: string; children: Node[] };
  const roots: Node[] = [];
  const stack: Node[] = [];

  for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    const m = /^(\d+)\s+(?:@([^@]+)@\s+)?([A-Z0-9_]+)(?:\s(.*))?$/.exec(line);
    if (!m) continue;
    const level = Number(m[1]);
    const xref = m[2];
    const tag = m[3];
    const value = (m[4] || '').trim();

    if ((tag === 'CONT' || tag === 'CONC') && stack.length > 0) {
      const parent = stack[stack.length - 1];
      parent.value += (tag === 'CONT' ? '\n' : '') + value;
      continue;
    }

    const node: Node = { level, xref, tag, value, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  const childVal = (node: Node, tag: string): string => node.children.find((c) => c.tag === tag)?.value || '';
  const childNode = (node: Node, tag: string): Node | undefined => node.children.find((c) => c.tag === tag);
  const cleanXref = (v: string): string => v.replace(/@/g, '').trim();

  const gedEventCat = (tag: string): PersonEvent['category'] => {
    switch (tag) {
      case 'OCCU':
        return 'occupation';
      case 'RESI':
        return 'residence';
      case 'EDUC':
        return 'education';
      case 'MILI':
        return 'service';
      case 'EMIG':
      case 'IMMI':
        return 'migration';
      case 'PROP':
        return 'property_legal';
      case 'RELI':
        return 'religion_community';
      default:
        return 'other';
    }
  };

  for (const root of roots) {
    if (root.tag === 'HEAD') {
      const sourName = childNode(root, 'SOUR')?.children.find((c) => c.tag === 'NAME')?.value;
      const fileVal = childVal(root, 'FILE');
      if (fileVal || sourName) title = fileVal || sourName || title;
    } else if (root.tag === 'SOUR' && root.xref) {
      sources[root.xref] = {
        id: root.xref,
        title: childVal(root, 'TITL') || root.xref,
        repository: childVal(root, 'AUTH') || childVal(root, 'PUBL'),
        notes: childVal(root, 'TEXT') || childVal(root, 'NOTE'),
      };
    } else if (root.tag === 'INDI' && root.xref) {
      const nameNode = childNode(root, 'NAME');
      let given = '';
      let surname = '';
      if (nameNode) {
        const rawName = nameNode.value;
        const sm = /\/([^/]*)\//.exec(rawName);
        if (sm) {
          surname = sm[1].trim();
          given = rawName.replace(/\/[^/]*\//, '').trim();
        } else {
          given = rawName.trim();
        }
        const givn = childVal(nameNode, 'GIVN');
        const surn = childVal(nameNode, 'SURN');
        if (givn) given = givn;
        if (surn) surname = surn;
      }

      const sexRaw = childVal(root, 'SEX').toUpperCase();
      const sex = sexRaw === 'M' || sexRaw === 'F' ? sexRaw : 'U';

      const makeVital = (tag: string) => {
        const n = childNode(root, tag);
        if (!n) return undefined;
        const d = childVal(n, 'DATE');
        const p = childVal(n, 'PLAC');
        const note = childVal(n, 'NOTE');
        return {
          date: d ? { raw: d, calendar: 'gregorian', kind: d.startsWith('ABT') || d.startsWith('CA') ? 'estimated' : 'exact' } : undefined,
          place: p || undefined,
          note: note || undefined,
          confirmed: Boolean(d || p || n.value === 'Y'),
        };
      };

      const birth = makeVital('BIRT');
      const death = makeVital('DEAT');
      const burial = makeVital('BURI');

      const events: PersonEvent[] = [];
      for (const ch of root.children) {
        if (['OCCU', 'RESI', 'EDUC', 'MILI', 'EMIG', 'IMMI', 'PROP', 'RELI', 'EVEN', 'FACT'].includes(ch.tag)) {
          const d = childVal(ch, 'DATE');
          const p = childVal(ch, 'PLAC');
          const t = childVal(ch, 'TYPE') || ch.tag;
          const note = childVal(ch, 'NOTE');
          events.push({
            category: gedEventCat(ch.tag),
            type: t,
            gedcom_tag: ch.tag,
            value: ch.value || undefined,
            date: d ? { raw: d, calendar: 'gregorian', kind: 'exact' } : undefined,
            place: p || undefined,
            note: note || undefined,
          });
        }
      }

      const bio_notes = root.children.filter((c) => c.tag === 'NOTE' && c.value).map((c) => c.value);
      const families_as_child = root.children.filter((c) => c.tag === 'FAMC').map((c) => cleanXref(c.value));
      const families_as_spouse = root.children.filter((c) => c.tag === 'FAMS').map((c) => cleanXref(c.value));

      const birthYear = extractYear(birth?.date);
      const living = death ? false : birthYear !== null && new Date().getFullYear() - birthYear > 110 ? false : 'unknown';

      people[root.xref] = {
        id: root.xref,
        names: { given: given || undefined, surname: surname || undefined },
        sex,
        living,
        confidence: 'fact',
        birth,
        death,
        burial,
        events,
        bio_notes,
        source_entries: [],
        media: [],
        families_as_child,
        families_as_spouse,
      };
    } else if (root.tag === 'FAM' && root.xref) {
      const husb = childVal(root, 'HUSB');
      const wife = childVal(root, 'WIFE');
      const children = root.children.filter((c) => c.tag === 'CHIL').map((c) => cleanXref(c.value));
      const marrNode = childNode(root, 'MARR');
      const marriage = marrNode
        ? {
            date: childVal(marrNode, 'DATE') ? { raw: childVal(marrNode, 'DATE'), calendar: 'gregorian', kind: 'exact' } : undefined,
            place: childVal(marrNode, 'PLAC') || undefined,
          }
        : undefined;

      families[root.xref] = {
        id: root.xref,
        partner1: husb ? cleanXref(husb) : null,
        partner2: wife ? cleanXref(wife) : null,
        children,
        marriage,
        confidence: 'fact',
      };
    }
  }

  return normalizeDataset({
    config: { schema_version: 1, title, language: 'English' },
    people,
    families,
    places: {},
    sources,
    entries: {},
    hypotheses: {},
    board: { lines: [] },
    searches: [],
    mediaUrls: {},
    originLabel,
    warnings,
  });
}

/**
 * Parses either a portable Atlas JSON bundle or genkit's tree.html embedded JSON payload.
 */
export function parseJsonBundle(rawJson: unknown, originLabel = 'JSON Bundle'): AtlasDataset {
  const warnings: string[] = [];
  const obj = (rawJson && typeof rawJson === 'object' ? rawJson : {}) as Record<string, unknown>;

  // Full AtlasDataset-like bundle
  if (obj.people && !Array.isArray(obj.people) && typeof obj.people === 'object') {
    const cfg = (obj.config as ProjectConfig) || { title: String(obj.title || originLabel) };
    return normalizeDataset({
      config: cfg,
      people: (obj.people as Record<string, Person>) || {},
      families: (obj.families as Record<string, Family>) || {},
      places: (obj.places as Record<string, Place>) || {},
      sources: (obj.sources as Record<string, Source>) || {},
      entries: (obj.entries as Record<string, Entry>) || {},
      hypotheses: (obj.hypotheses as Record<string, Hypothesis>) || {},
      board: (obj.board as Board) || { lines: [] },
      searches: Array.isArray(obj.searches) ? (obj.searches as SearchRow[]) : [],
      mediaUrls: (obj.mediaUrls as Record<string, string>) || {},
      geoOverrides: (obj.geoOverrides as Record<string, GeoCoord>) || undefined,
      originLabel,
      warnings,
    });
  }

  // genkit tree.html payload format: { title, people: [...], families: [...] }
  if (Array.isArray(obj.people)) {
    const people: Record<string, Person> = {};
    const entries: Record<string, Entry> = {};
    const sources: Record<string, Source> = {};

    for (const rawP of obj.people as Array<Record<string, unknown>>) {
      const pid = String(rawP.id || '');
      if (!pid) continue;
      const fullName = String(rawP.name || pid);
      const parts = fullName.split(/\s+/);
      const cits = Array.isArray(rawP.citations) ? (rawP.citations as Array<Record<string, unknown>>) : [];
      const entryIds: string[] = [];
      for (const c of cits) {
        const eid = String(c.entry_id || '');
        if (!eid) continue;
        entryIds.push(eid);
        const sid = `S_${String(c.source || eid).slice(0, 24).replace(/[^A-Za-z0-9]/g, '_')}`;
        if (!sources[sid]) {
          sources[sid] = {
            id: sid,
            title: String(c.source || sid),
            call_number: String(c.call_number || ''),
          };
        }
        if (!entries[eid]) {
          entries[eid] = {
            id: eid,
            source_id: sid,
            kind: String(c.kind || 'other'),
            date: c.date ? { raw: String(c.date) } : undefined,
            citation: (c.citation as Entry['citation']) || {},
          };
        }
      }
      people[pid] = {
        id: pid,
        names: {
          given: parts[0],
          patronymic: parts.length >= 3 ? parts[1] : undefined,
          surname: parts.length >= 2 ? parts[parts.length - 1] : undefined,
          maiden: rawP.maiden ? String(rawP.maiden) : undefined,
        },
        label: fullName,
        sex: (rawP.sex as Person['sex']) || 'U',
        living: rawP.redacted ? true : rawP.years === 'Living' ? true : 'unknown',
        confidence: String(rawP.confidence || 'fact'),
        redacted: Boolean(rawP.redacted),
        birth: rawP.birth as Person['birth'],
        death: rawP.death as Person['death'],
        burial: rawP.burial as Person['burial'],
        events: Array.isArray(rawP.events) ? (rawP.events as PersonEvent[]) : [],
        bio_notes: Array.isArray(rawP.notes) ? (rawP.notes as string[]) : [],
        source_entries: entryIds,
        media: Array.isArray(rawP.media) ? (rawP.media as MediaRef[]) : [],
        families_as_child: Array.isArray(rawP.families_as_child) ? (rawP.families_as_child as string[]) : [],
        families_as_spouse: Array.isArray(rawP.families_as_spouse) ? (rawP.families_as_spouse as string[]) : [],
      };
    }

    const families: Record<string, Family> = {};
    if (Array.isArray(obj.families)) {
      for (const rawF of obj.families as Array<Record<string, unknown>>) {
        const fid = String(rawF.id || '');
        if (!fid) continue;
        families[fid] = {
          id: fid,
          partner1: rawF.partner1 ? String(rawF.partner1) : null,
          partner2: rawF.partner2 ? String(rawF.partner2) : null,
          children: Array.isArray(rawF.children) ? (rawF.children as string[]) : [],
          confidence: String(rawF.confidence || 'fact'),
        };
      }
    }

    return normalizeDataset({
      config: { schema_version: 1, title: String(obj.title || originLabel), language: 'English' },
      people,
      families,
      places: {},
      sources,
      entries,
      hypotheses: {},
      board: { lines: [] },
      searches: [],
      mediaUrls: {},
      originLabel,
      warnings,
    });
  }

  throw new Error('Unrecognized JSON format. Drop a genkit workspace folder, .zip, Atlas JSON bundle, tree.html, or .ged file.');
}

export async function loadFromZipFile(file: File): Promise<AtlasDataset> {
  const zip = await JSZip.loadAsync(file);
  const allRawPaths: string[] = [];
  zip.forEach((relPath, entry) => {
    if (!entry.dir && !relPath.startsWith('__MACOSX/')) {
      allRawPaths.push(relPath);
    }
  });
  const strip = stripCommonRootPrefix(allRawPaths);
  const byNorm = new Map<string, JSZip.JSZipObject>();
  for (const raw of allRawPaths) {
    const entry = zip.file(raw);
    if (entry) byNorm.set(strip(raw), entry);
  }
  const blobUrls: string[] = [];
  const reader: TextFileMap = {
    listPaths: () => [...byNorm.keys()],
    async getText(relPath: string) {
      const f = byNorm.get(normalizeRelPath(relPath));
      return f ? f.async('string') : null;
    },
    async resolveMediaUrl(relPath: string) {
      const f = byNorm.get(normalizeRelPath(relPath));
      if (!f) return null;
      const blob = await f.async('blob');
      const url = URL.createObjectURL(blob);
      blobUrls.push(url);
      return url;
    },
    blobUrls,
  };
  return assembleFromWorkspaceReader(reader, file.name);
}

export async function loadFromFiles(files: FileList | File[]): Promise<AtlasDataset> {
  const list = Array.from(files);
  if (list.length === 0) throw new Error('No files selected.');

  // Single file shortcuts: .zip, .ged, .json, .html
  if (list.length === 1) {
    const f = list[0];
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.zip')) return loadFromZipFile(f);
    if (lower.endsWith('.ged') || lower.endsWith('.gedcom')) {
      return parseGedcom(await f.text(), f.name);
    }
    if (lower.endsWith('.json')) {
      return parseJsonBundle(JSON.parse(await f.text()), f.name);
    }
    if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      const html = await f.text();
      const match = /<script[^>]+id=["']tree-data["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
      if (!match) throw new Error('HTML file does not contain a genkit <script id="tree-data"> payload.');
      return parseJsonBundle(JSON.parse(match[1].replace(/<\\\//g, '</')), f.name);
    }
  }

  const rawPaths = list.map((f) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
  const strip = stripCommonRootPrefix(rawPaths);
  const byNorm = new Map<string, File>();
  let folderName = 'Local Workspace';
  if (rawPaths[0]?.includes('/')) {
    folderName = rawPaths[0].split('/')[0] || folderName;
  }
  for (let i = 0; i < list.length; i++) {
    byNorm.set(strip(rawPaths[i]), list[i]);
  }

  const blobUrls: string[] = [];
  const reader: TextFileMap = {
    listPaths: () => [...byNorm.keys()],
    async getText(relPath: string) {
      const f = byNorm.get(normalizeRelPath(relPath));
      return f ? f.text() : null;
    },
    async resolveMediaUrl(relPath: string) {
      const f = byNorm.get(normalizeRelPath(relPath));
      if (!f) return null;
      const url = URL.createObjectURL(f);
      blobUrls.push(url);
      return url;
    },
    blobUrls,
  };

  return assembleFromWorkspaceReader(reader, folderName);
}

interface DirectoryHandleLike {
  name: string;
  entries(): AsyncIterable<[string, FileSystemHandleLike]>;
}
interface FileSystemHandleLike {
  kind: 'file' | 'directory';
  name: string;
  getFile?: () => Promise<File>;
  entries?: () => AsyncIterable<[string, FileSystemHandleLike]>;
}

export async function loadFromDirectoryHandle(dirHandle: DirectoryHandleLike): Promise<AtlasDataset> {
  const byNorm = new Map<string, File>();
  const walk = async (handle: DirectoryHandleLike, prefix: string) => {
    for await (const [name, child] of handle.entries()) {
      if (name.startsWith('.') || name === 'node_modules' || name === 'inbox') continue;
      const rel = prefix ? `${prefix}/${name}` : name;
      if (child.kind === 'directory' && child.entries) {
        // Avoid walking unrelated huge legacy/team folders unless needed
        if (prefix === '' && !['data', 'sources'].includes(name)) continue;
        await walk(child as unknown as DirectoryHandleLike, rel);
      } else if (child.kind === 'file' && child.getFile) {
        byNorm.set(normalizeRelPath(rel), await child.getFile());
      }
    }
  };
  await walk(dirHandle, '');

  const blobUrls: string[] = [];
  const reader: TextFileMap = {
    listPaths: () => [...byNorm.keys()],
    async getText(relPath: string) {
      const f = byNorm.get(normalizeRelPath(relPath));
      return f ? f.text() : null;
    },
    async resolveMediaUrl(relPath: string) {
      const f = byNorm.get(normalizeRelPath(relPath));
      if (!f) return null;
      const url = URL.createObjectURL(f);
      blobUrls.push(url);
      return url;
    },
    blobUrls,
  };

  return assembleFromWorkspaceReader(reader, dirHandle.name);
}

export async function loadFromLocalWorkspaceEndpoint(): Promise<AtlasDataset | null> {
  try {
    const res = await fetch('/__workspace/manifest.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const manifest = (await res.json()) as { available?: boolean; name?: string; files?: string[] };
    if (!manifest.available || !Array.isArray(manifest.files) || manifest.files.length === 0) return null;
    const fileSet = new Set(manifest.files.map(normalizeRelPath));
    const reader: TextFileMap = {
      listPaths: () => [...fileSet],
      async getText(relPath: string) {
        const norm = normalizeRelPath(relPath);
        if (!fileSet.has(norm)) return null;
        const r = await fetch(`/__workspace/files/${encodeURI(norm)}`, { cache: 'no-store' });
        return r.ok ? r.text() : null;
      },
      async resolveMediaUrl(relPath: string) {
        const norm = normalizeRelPath(relPath);
        if (!fileSet.has(norm)) return null;
        return `/__workspace/files/${encodeURI(norm)}`;
      },
      blobUrls: [],
    };
    return assembleFromWorkspaceReader(reader, manifest.name || 'Local Workspace');
  } catch {
    return null;
  }
}

export function resolveMediaUrl(dataset: AtlasDataset, rawPath: string | undefined): string | null {
  if (!rawPath) return null;
  if (/^(https?:|data:|blob:|\/__workspace\/)/.test(rawPath)) return rawPath;
  const norm = normalizeRelPath(rawPath);
  if (dataset.mediaUrls[norm]) return dataset.mediaUrls[norm];
  // Fallback match by suffix/basename if workspace prefix differed
  const basename = norm.split('/').pop();
  if (basename) {
    for (const [k, v] of Object.entries(dataset.mediaUrls)) {
      if (k.endsWith(`/${basename}`) || k === basename) return v;
    }
  }
  return null;
}

const NON_PORTRAIT_RE = /(grave|могил|плит|памятник|метрик|ревиз|список|карточк|удостовер|паспорт|афиш|справоч|домовая|выписк|наград|_crop\.|_page\.|titul)/i;
const PORTRAIT_HINT_RE = /(portrait|портрет|фотопортрет|аватар|\bphoto\b)/i;

export function classifyMediaKind(m: MediaRef): ResolvedMediaItem['kind'] {
  const k = (m.kind || '').toLowerCase();
  if (k === 'portrait') return 'portrait';
  if (k === 'grave') return 'grave';
  if (k === 'crop') return 'crop';
  if (k === 'document') return 'document';
  const norm = normalizeRelPath(m.path).toLowerCase();
  const title = (m.title || '').toLowerCase();
  if (/grave|могил|плит|памятник|серафимовск/i.test(norm) || /могил|плит|памятник|серафимовск/i.test(title)) {
    return 'grave';
  }
  if (PORTRAIT_HINT_RE.test(norm) || PORTRAIT_HINT_RE.test(title)) {
    if (!NON_PORTRAIT_RE.test(norm) && !NON_PORTRAIT_RE.test(title)) return 'portrait';
  }
  if (norm.includes('_crop.')) return 'crop';
  if (k === 'original') return 'original';
  return 'document';
}

export function isPortraitMedia(m: MediaRef): boolean {
  return classifyMediaKind(m) === 'portrait';
}

export function collectAllMedia(dataset: AtlasDataset): ResolvedMediaItem[] {
  const byPath = new Map<string, ResolvedMediaItem>();

  const upsert = (item: ResolvedMediaItem) => {
    const key = normalizeRelPath(item.path);
    const existing = byPath.get(key);
    if (!existing) {
      byPath.set(key, { ...item, path: key });
    } else {
      for (const pid of item.personIds) {
        if (!existing.personIds.includes(pid)) existing.personIds.push(pid);
      }
      if (!existing.entryId && item.entryId) existing.entryId = item.entryId;
      if (!existing.sourceId && item.sourceId) existing.sourceId = item.sourceId;
      if (!existing.dateLabel && item.dateLabel) existing.dateLabel = item.dateLabel;
      if (existing.year == null && item.year != null) existing.year = item.year;
      if (item.kind === 'portrait') existing.kind = 'portrait';
      else if (item.kind === 'grave' && existing.kind !== 'portrait') existing.kind = 'grave';
      else if (item.kind === 'crop' && (existing.kind === 'media' || existing.kind === 'document')) existing.kind = 'crop';
    }
  };

  for (const person of Object.values(dataset.people)) {
    for (let i = 0; i < (person.media || []).length; i++) {
      const m = person.media![i];
      if (!m?.path) continue;
      const norm = normalizeRelPath(m.path);
      upsert({
        id: `PM-${person.id}-${i}`,
        path: norm,
        url: resolveMediaUrl(dataset, norm),
        title: m.title || norm.split('/').pop() || norm,
        kind: classifyMediaKind(m),
        personIds: [person.id],
        isPdf: norm.toLowerCase().endsWith('.pdf'),
      });
    }
  }

  for (const entry of Object.values(dataset.entries)) {
    const mentionedPids = Array.from(
      new Set((entry.mentions || []).map((m) => m.person_id).filter((id): id is string => Boolean(id && dataset.people[id]))),
    );
    const parsed = parseDate(entry.date);
    for (let i = 0; i < (entry.files || []).length; i++) {
      const f = entry.files![i];
      if (!f?.path) continue;
      const norm = normalizeRelPath(f.path);
      upsert({
        id: `EF-${entry.id}-${i}`,
        path: norm,
        url: resolveMediaUrl(dataset, norm),
        title: f.title || `${entry.id} — ${norm.split('/').pop() || norm}`,
        kind: classifyMediaKind(f),
        personIds: mentionedPids,
        entryId: entry.id,
        sourceId: entry.source_id,
        dateLabel: parsed.raw,
        year: parsed.year,
        isPdf: norm.toLowerCase().endsWith('.pdf'),
      });
    }
  }

  return [...byPath.values()].sort((a, b) => {
    const ya = a.year ?? 9999;
    const yb = b.year ?? 9999;
    if (ya !== yb) return ya - yb;
    return a.title.localeCompare(b.title);
  });
}

/**
 * Returns a human portrait URL for avatar display on Tree/Directory/Dossier.
 * Checks both person.media AND linked entry.files, strictly ignoring archival document scans
 * and gravestone plaques so ancestors without portraits render crisp monograms instead of illegible pages.
 */
export function getPrimaryPortraitUrl(dataset: AtlasDataset, person: Person): string | null {
  if (person.redacted) return null;

  const candidates: MediaRef[] = [];
  for (const m of person.media || []) {
    if (m?.path) candidates.push(m);
  }
  const seenEntries = new Set<string>(person.source_entries || []);
  for (const e of Object.values(dataset.entries)) {
    if ((e.mentions || []).some((m) => m.person_id === person.id)) {
      seenEntries.add(e.id);
    }
  }
  for (const eid of seenEntries) {
    const e = dataset.entries[eid];
    for (const f of e?.files || []) {
      if (f?.path) candidates.push(f);
    }
  }

  for (const m of candidates) {
    if (m.path.toLowerCase().endsWith('.pdf')) continue;
    if (!isPortraitMedia(m)) continue;
    const url = resolveMediaUrl(dataset, m.path);
    if (url) return url;
  }
  return null;
}

export function countPersonMedia(dataset: AtlasDataset, person: Person): number {
  if (person.redacted) return 0;
  const paths = new Set<string>();
  for (const m of person.media || []) {
    if (m?.path) paths.add(normalizeRelPath(m.path));
  }
  for (const eid of person.source_entries || []) {
    const e = dataset.entries[eid];
    for (const f of e?.files || []) {
      if (f?.path) paths.add(normalizeRelPath(f.path));
    }
  }
  return paths.size;
}

export function collectTimelineItems(dataset: AtlasDataset, locale: 'ru' | 'en'): TimelineItem[] {
  const items: TimelineItem[] = [];

  for (const p of Object.values(dataset.people)) {
    if (p.redacted) continue;
    const name = getDisplayName(p);

    if (p.birth && (p.birth.date || p.birth.place)) {
      const pd = parseDate(p.birth.date);
      items.push({
        id: `b-${p.id}`,
        year: pd.year,
        sortDate: pd.sortKey,
        dateLabel: formatDate(p.birth.date, locale),
        calendar: pd.calendar,
        kind: 'birth',
        title: locale === 'ru' ? `Рождение: ${name}` : `Birth: ${name}`,
        place: p.birth.place,
        note: p.birth.note,
        personIds: [p.id],
        entryIds: p.birth.source_entries || [],
        confidence: p.confidence,
      });
    }

    if (p.death && (p.death.date || p.death.place)) {
      const pd = parseDate(p.death.date);
      items.push({
        id: `d-${p.id}`,
        year: pd.year,
        sortDate: pd.sortKey,
        dateLabel: formatDate(p.death.date, locale),
        calendar: pd.calendar,
        kind: 'death',
        title: locale === 'ru' ? `Смерть: ${name}` : `Death: ${name}`,
        place: p.death.place,
        note: p.death.note,
        personIds: [p.id],
        entryIds: p.death.source_entries || [],
        confidence: p.confidence,
      });
    }

    if (p.burial && (p.burial.date || p.burial.place)) {
      const pd = parseDate(p.burial.date);
      items.push({
        id: `bu-${p.id}`,
        year: pd.year,
        sortDate: pd.sortKey,
        dateLabel: formatDate(p.burial.date, locale),
        calendar: pd.calendar,
        kind: 'burial',
        title: locale === 'ru' ? `Погребение: ${name}` : `Burial: ${name}`,
        place: p.burial.place,
        note: p.burial.note,
        personIds: [p.id],
        entryIds: p.burial.source_entries || [],
        confidence: p.confidence,
      });
    }

    (p.events || []).forEach((ev, idx) => {
      const pd = parseDate(ev.date);
      const evLabel = ev.type || ev.category || ev.gedcom_tag || 'Event';
      items.push({
        id: `ev-${p.id}-${idx}`,
        year: pd.year,
        sortDate: pd.sortKey,
        dateLabel: formatDate(ev.date, locale),
        calendar: pd.calendar,
        kind: (ev.category as TimelineItem['kind']) || 'other',
        title: ev.value ? `${name} — ${ev.value}` : `${name} (${evLabel})`,
        subtitle: evLabel,
        place: ev.place,
        note: ev.note,
        personIds: [p.id],
        entryIds: ev.source_entries || [],
        confidence: ev.confidence || p.confidence,
      });
    });
  }

  for (const fam of Object.values(dataset.families)) {
    if (!fam.marriage || (!fam.marriage.date && !fam.marriage.place)) continue;
    const p1 = fam.partner1 ? dataset.people[fam.partner1] : undefined;
    const p2 = fam.partner2 ? dataset.people[fam.partner2] : undefined;
    if (p1?.redacted || p2?.redacted) continue;
    const pd = parseDate(fam.marriage.date);
    const pair = [p1 ? getDisplayName(p1) : null, p2 ? getDisplayName(p2) : null].filter(Boolean).join(' & ');
    items.push({
      id: `m-${fam.id}`,
      year: pd.year,
      sortDate: pd.sortKey,
      dateLabel: formatDate(fam.marriage.date, locale),
      calendar: pd.calendar,
      kind: 'marriage',
      title: locale === 'ru' ? `Брак: ${pair}` : `Marriage: ${pair}`,
      place: fam.marriage.place,
      note: fam.marriage.note,
      personIds: [fam.partner1, fam.partner2].filter((x): x is string => Boolean(x)),
      entryIds: fam.marriage.source_entries || fam.source_entries || [],
      confidence: fam.confidence,
    });
  }

  return items.sort((a, b) => a.sortDate.localeCompare(b.sortDate));
}

export function exportPortableJson(dataset: AtlasDataset): string {
  const payload = {
    config: dataset.config,
    people: dataset.people,
    families: dataset.families,
    places: dataset.places,
    sources: dataset.sources,
    entries: dataset.entries,
    hypotheses: dataset.hypotheses,
    board: dataset.board,
    searches: dataset.searches,
    geoOverrides: dataset.geoOverrides || {},
  };
  return JSON.stringify(payload, null, 2);
}
