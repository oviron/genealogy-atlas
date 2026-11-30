import type { AtlasDataset, Entry, Locale, Person, PersonEvent, VitalEvent } from '../types/genealogy';
import { extractYear } from './dates';

/**
 * Matches genkit's privacy contract:
 * Living or unknown-without-confirmed-death individuals are redacted in public mode.
 */
export function isLivingOrUnknown(person: Person): boolean {
  if (person.living === true) return true;
  if (person.living === false) return false;
  if (person.death?.confirmed) return false;
  if (person.death?.date && extractYear(person.death.date) !== null) return false;
  const birthYear = extractYear(person.birth?.date);
  if (birthYear !== null && new Date().getFullYear() - birthYear > 115) return false;
  return true;
}

export function entryTouchesLiving(entry: Entry, people: Record<string, Person>): boolean {
  for (const m of entry.mentions || []) {
    if (m.person_id && people[m.person_id] && isLivingOrUnknown(people[m.person_id])) {
      return true;
    }
  }
  const entryYear = extractYear(entry.date);
  if (entryYear !== null && new Date().getFullYear() - entryYear < 100) {
    const hasUnlinked = (entry.mentions || []).some((m) => !m.person_id);
    if (hasUnlinked) return true;
  }
  return false;
}

function eventTouchesLiving(
  ev: VitalEvent | PersonEvent | undefined,
  entries: Record<string, Entry>,
  people: Record<string, Person>,
): boolean {
  if (!ev) return false;
  for (const eid of ev.source_entries || []) {
    const e = entries[eid];
    if (e && entryTouchesLiving(e, people)) return true;
  }
  return false;
}

export function applyPrivacyRedaction(dataset: AtlasDataset, locale: Locale = 'en'): AtlasDataset {
  const livingIds = new Set<string>();
  for (const [pid, p] of Object.entries(dataset.people)) {
    if (isLivingOrUnknown(p)) livingIds.add(pid);
  }

  const redactedEntries: Record<string, Entry> = {};
  const blockedMediaPaths = new Set<string>();
  for (const [eid, entry] of Object.entries(dataset.entries)) {
    if (entryTouchesLiving(entry, dataset.people)) {
      for (const f of entry.files || []) {
        if (f.path) blockedMediaPaths.add(f.path);
      }
      continue;
    }
    redactedEntries[eid] = entry;
  }

  const redactedPeople: Record<string, Person> = {};
  for (const [pid, p] of Object.entries(dataset.people)) {
    if (livingIds.has(pid)) {
      redactedPeople[pid] = {
        id: pid,
        label: locale === 'ru' ? 'Жив(а) (скрыто)' : 'Living (Private)',
        names: {},
        sex: '',
        living: true,
        confidence: 'fact',
        redacted: true,
        birth: {},
        death: {},
        burial: {},
        events: [],
        bio_notes: [],
        source_entries: [],
        media: [],
        families_as_child: [...(p.families_as_child || [])],
        families_as_spouse: [...(p.families_as_spouse || [])],
      };
      continue;
    }

    const sanitizeVital = (ev: VitalEvent | undefined): VitalEvent | undefined => {
      if (!ev) return undefined;
      if (eventTouchesLiving(ev, dataset.entries, dataset.people)) return undefined;
      return {
        ...ev,
        note: undefined,
        source_entries: (ev.source_entries || []).filter((eid) => Boolean(redactedEntries[eid])),
      };
    };

    const safeEvents = (p.events || [])
      .filter((ev) => !eventTouchesLiving(ev, dataset.entries, dataset.people))
      .map((ev) => ({
        ...ev,
        note: undefined,
        source_entries: (ev.source_entries || []).filter((eid) => Boolean(redactedEntries[eid])),
      }));

    redactedPeople[pid] = {
      ...p,
      birth: sanitizeVital(p.birth),
      death: sanitizeVital(p.death),
      burial: sanitizeVital(p.burial),
      events: safeEvents,
      bio_notes: [],
      source_entries: (p.source_entries || []).filter((eid) => Boolean(redactedEntries[eid])),
      media: (p.media || []).filter((m) => m.path && !blockedMediaPaths.has(m.path)),
    };
  }

  const usedSourceIds = new Set<string>();
  for (const e of Object.values(redactedEntries)) {
    if (e.source_id) usedSourceIds.add(e.source_id);
  }
  const redactedSources: AtlasDataset['sources'] = {};
  for (const [sid, src] of Object.entries(dataset.sources)) {
    if (usedSourceIds.has(sid)) redactedSources[sid] = src;
  }

  const redactedHyps: AtlasDataset['hypotheses'] = {};
  for (const [hid, h] of Object.entries(dataset.hypotheses)) {
    const touchesBlocked = [...(h.evidence_for || []), ...(h.evidence_against || [])].some(
      (eid) => dataset.entries[eid] && !redactedEntries[eid],
    );
    if (!touchesBlocked) redactedHyps[hid] = h;
  }

  const safeMediaUrls: Record<string, string> = {};
  for (const [k, v] of Object.entries(dataset.mediaUrls)) {
    if (!blockedMediaPaths.has(k)) safeMediaUrls[k] = v;
  }

  return {
    ...dataset,
    people: redactedPeople,
    entries: redactedEntries,
    sources: redactedSources,
    hypotheses: redactedHyps,
    board: { schema_version: 1, lines: [] },
    searches: [],
    mediaUrls: safeMediaUrls,
  };
}
