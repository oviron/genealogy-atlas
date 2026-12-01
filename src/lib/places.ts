import type { AtlasDataset, GeoCoord, Place } from '../types/genealogy';
import { extractYear, getDisplayName } from './dates';

export interface PlaceEventRef {
  kind: 'birth' | 'death' | 'burial' | 'marriage' | 'event';
  label: string;
  year: number | null;
  personIds: string[];
  entryIds: string[];
}

export interface AggregatedPlace {
  key: string;
  label: string;
  placeRecord?: Place;
  attestedNames: string[];
  jurisdictions: string[];
  events: PlaceEventRef[];
  personIds: string[];
  yearMin: number | null;
  yearMax: number | null;
  coord: GeoCoord | null;
}

export interface MigrationSegment {
  id: string;
  personId: string;
  personName: string;
  fromPlaceKey: string;
  toPlaceKey: string;
  from: [number, number];
  to: [number, number];
  fromYear: number | null;
  toYear: number | null;
  label: string;
}

const GEOCACHE_STORAGE_KEY = 'genealogy-atlas:geocache:v1';

export function normalizePlaceKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,;]+$/, '');
}

/**
 * Unicode-safe substring/boundary matcher (JS \b only handles ASCII \w, breaking Cyrillic).
 */
function placeRx(pattern: string): RegExp {
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${pattern})(?=$|[^\\p{L}\\p{N}])`, 'iu');
}

/**
 * Built-in lightweight gazetteer for instant offline mapping of major cities/regions
 * and historical names (including synthetic demo places & Russian case inflections).
 * Any unknown place can be geocoded on-demand via Nominatim or pinned manually.
 */
const BUILTIN_GAZETTEER: Array<[RegExp, GeoCoord]> = [
  [placeRx('stockholm|стокгольм[аеу]?'), { lat: 59.3293, lon: 18.0686, accuracy: 'exact', displayName: 'Stockholm, Sweden' }],
  [placeRx('saint petersburg|st\\.?\\s*petersburg|санкт-петербург[аеу]?|петербург[аеу]?|спб|ленинград[аеу]?|петроград[аеу]?|leningrad|petrograd'), { lat: 59.9343, lon: 30.3351, accuracy: 'exact', displayName: 'Saint Petersburg' }],
  [placeRx('vyborg|выборг[аеу]?|виборг[аеу]?|viipuri'), { lat: 60.7105, lon: 28.7498, accuracy: 'exact', displayName: 'Vyborg' }],
  [placeRx('helsinki|хельсинки|гельсингфорс[аеу]?|helsingfors'), { lat: 60.1699, lon: 24.9384, accuracy: 'exact', displayName: 'Helsinki' }],
  [placeRx('tallinn|таллин+а?|таллин+е|ревел[ьяе]|reval'), { lat: 59.437, lon: 24.7536, accuracy: 'exact', displayName: 'Tallinn' }],
  [placeRx('narva|нарв[аеуы]|нарвск\\p{L}+'), { lat: 59.3797, lon: 28.1791, accuracy: 'exact', displayName: 'Narva' }],
  [placeRx('pskov|псков[аеу]?|псковск\\p{L}+'), { lat: 57.8193, lon: 28.3318, accuracy: 'exact', displayName: 'Pskov' }],
  [placeRx('gdov|гдов[аеу]?|гдовск\\p{L}+'), { lat: 58.7426, lon: 27.8195, accuracy: 'exact', displayName: 'Gdov' }],
  [placeRx('veliky novgorod|novgorod|великий новгород|новгород[аеу]?|новгородск\\p{L}+'), { lat: 58.5218, lon: 31.2755, accuracy: 'exact', displayName: 'Veliky Novgorod' }],
  [placeRx('moscow|москв[аеуы]|московск\\p{L}+'), { lat: 55.7558, lon: 37.6173, accuracy: 'exact', displayName: 'Moscow' }],
  [placeRx('riga|риг[аеуи]|рижск\\p{L}+'), { lat: 56.9496, lon: 24.1052, accuracy: 'exact', displayName: 'Riga' }],
  [placeRx('berlin|берлин[аеу]?'), { lat: 52.52, lon: 13.405, accuracy: 'exact', displayName: 'Berlin' }],
  [placeRx('london|лондон[аеу]?'), { lat: 51.5072, lon: -0.1276, accuracy: 'exact', displayName: 'London' }],
  [placeRx('paris|париж[аеу]?'), { lat: 48.8566, lon: 2.3522, accuracy: 'exact', displayName: 'Paris' }],
  [placeRx('vienna|вен[аеуы]|wien'), { lat: 48.2082, lon: 16.3738, accuracy: 'exact', displayName: 'Vienna' }],
  [placeRx('warsaw|варшав[аеуы]|warszawa'), { lat: 52.2297, lon: 21.0122, accuracy: 'exact', displayName: 'Warsaw' }],
  [placeRx('kyiv|kiev|киев[аеу]?|киевск\\p{L}+'), { lat: 50.4501, lon: 30.5234, accuracy: 'exact', displayName: 'Kyiv' }],
  [placeRx('minsk|минск[аеу]?|минск\\p{L}+'), { lat: 53.9006, lon: 27.559, accuracy: 'exact', displayName: 'Minsk' }],
  [placeRx('tbilisi|тбилиси|тифлис[аеу]?'), { lat: 41.7151, lon: 44.8271, accuracy: 'exact', displayName: 'Tbilisi' }],
  [placeRx('kislovodsk|кисловодск[аеу]?'), { lat: 43.9055, lon: 42.7168, accuracy: 'exact', displayName: 'Kislovodsk' }],
  [placeRx('vladikavkaz|владикавказ[аеу]?|орджоникидзе'), { lat: 43.0246, lon: 44.6818, accuracy: 'exact', displayName: 'Vladikavkaz' }],
  [placeRx('kazan|казан[ьи]'), { lat: 55.7961, lon: 49.1064, accuracy: 'exact', displayName: 'Kazan' }],
  [placeRx('nizhny novgorod|нижний новгород|горький'), { lat: 56.3269, lon: 44.0059, accuracy: 'exact', displayName: 'Nizhny Novgorod' }],
  [placeRx('yekaterinburg|екатеринбург[аеу]?|свердловск[аеу]?'), { lat: 56.8389, lon: 60.6057, accuracy: 'exact', displayName: 'Yekaterinburg' }],
  [placeRx('novosibirsk|новосибирск[аеу]?'), { lat: 55.0084, lon: 82.9357, accuracy: 'exact', displayName: 'Novosibirsk' }],
  [placeRx('new york|нью-йорк[аеу]?'), { lat: 40.7128, lon: -74.006, accuracy: 'exact', displayName: 'New York' }],
  [placeRx('turku|турку|або|åbo'), { lat: 60.4518, lon: 22.2666, accuracy: 'exact', displayName: 'Turku' }],
  [placeRx('uppsala|уппсал[аеуы]'), { lat: 59.8586, lon: 17.6389, accuracy: 'exact', displayName: 'Uppsala' }],
];

export function loadStoredGeocache(): Record<string, GeoCoord> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(GEOCACHE_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, GeoCoord>;
  } catch {
    return {};
  }
}

export function saveStoredGeocache(cache: Record<string, GeoCoord>): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(GEOCACHE_STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // storage quota ignored
  }
}

export function lookupOfflineCoord(
  label: string,
  placeRecord: Place | undefined,
  extraCache: Record<string, GeoCoord>,
): GeoCoord | null {
  if (placeRecord) {
    if (typeof placeRecord.lat === 'number' && typeof placeRecord.lon === 'number') {
      return { lat: placeRecord.lat, lon: placeRecord.lon, accuracy: 'exact' };
    }
    if (Array.isArray(placeRecord.coordinates) && placeRecord.coordinates.length === 2) {
      return { lat: placeRecord.coordinates[0], lon: placeRecord.coordinates[1], accuracy: 'exact' };
    }
  }

  const key = normalizePlaceKey(label);
  if (extraCache[key]) return extraCache[key];

  // Try matching built-in gazetteer (only mark exact if the whole string is simple, else approx)
  const parts = label.split(/[,;/]/).map((s) => s.trim()).filter(Boolean);
  for (const [re, coord] of BUILTIN_GAZETTEER) {
    if (re.test(label)) {
      const isSimple = parts.length <= 2 && label.length < 48;
      return { ...coord, accuracy: isSimple ? 'exact' : 'approx' };
    }
  }
  return null;
}

export function extractPlaces(
  dataset: AtlasDataset,
  extraCache: Record<string, GeoCoord> = {},
): AggregatedPlace[] {
  const combinedCache: Record<string, GeoCoord> = {
    ...(dataset.geoOverrides || {}),
    ...extraCache,
  };

  const map = new Map<string, AggregatedPlace>();
  const placeByNameKey = new Map<string, Place>();

  for (const pl of Object.values(dataset.places)) {
    const primary = pl.names?.[pl.names.length - 1]?.text || pl.id;
    for (const n of pl.names || []) {
      placeByNameKey.set(normalizePlaceKey(n.text), pl);
    }
    const key = normalizePlaceKey(primary);
    map.set(key, {
      key,
      label: primary,
      placeRecord: pl,
      attestedNames: (pl.names || []).map((n) => (n.attested_on ? `${n.text} (${n.attested_on})` : n.text)),
      jurisdictions: (pl.jurisdictions || []).map((j) => (j.attested_on ? `${j.name} (${j.attested_on})` : j.name)),
      events: [],
      personIds: [],
      yearMin: null,
      yearMax: null,
      coord: lookupOfflineCoord(primary, pl, combinedCache),
    });
  }

  const addRef = (rawPlace: string | undefined, placeId: string | undefined, ref: PlaceEventRef) => {
    const plRecord = (placeId ? dataset.places[placeId] : undefined) || (rawPlace ? placeByNameKey.get(normalizePlaceKey(rawPlace)) : undefined);
    const label = (rawPlace || plRecord?.names?.[plRecord.names.length - 1]?.text || '').trim();
    if (!label) return;
    const key = plRecord
      ? normalizePlaceKey(plRecord.names?.[plRecord.names.length - 1]?.text || label)
      : normalizePlaceKey(label);

    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        key,
        label,
        placeRecord: plRecord,
        attestedNames: plRecord ? (plRecord.names || []).map((n) => (n.attested_on ? `${n.text} (${n.attested_on})` : n.text)) : [],
        jurisdictions: plRecord ? (plRecord.jurisdictions || []).map((j) => (j.attested_on ? `${j.name} (${j.attested_on})` : j.name)) : [],
        events: [],
        personIds: [],
        yearMin: null,
        yearMax: null,
        coord: lookupOfflineCoord(label, plRecord, combinedCache),
      };
      map.set(key, bucket);
    }

    bucket.events.push(ref);
    for (const pid of ref.personIds) {
      if (!bucket.personIds.includes(pid)) bucket.personIds.push(pid);
    }
    if (ref.year !== null) {
      bucket.yearMin = bucket.yearMin === null ? ref.year : Math.min(bucket.yearMin, ref.year);
      bucket.yearMax = bucket.yearMax === null ? ref.year : Math.max(bucket.yearMax, ref.year);
    }
  };

  for (const p of Object.values(dataset.people)) {
    if (p.redacted) continue;
    const name = getDisplayName(p);
    if (p.birth?.place || p.birth?.place_id) {
      addRef(p.birth.place, p.birth.place_id, {
        kind: 'birth',
        label: name,
        year: extractYear(p.birth.date),
        personIds: [p.id],
        entryIds: p.birth.source_entries || [],
      });
    }
    if (p.death?.place || p.death?.place_id) {
      addRef(p.death.place, p.death.place_id, {
        kind: 'death',
        label: name,
        year: extractYear(p.death.date),
        personIds: [p.id],
        entryIds: p.death.source_entries || [],
      });
    }
    if (p.burial?.place || p.burial?.place_id) {
      addRef(p.burial.place, p.burial.place_id, {
        kind: 'burial',
        label: name,
        year: extractYear(p.burial.date),
        personIds: [p.id],
        entryIds: p.burial.source_entries || [],
      });
    }
    for (const ev of p.events || []) {
      if (ev.place || ev.place_id) {
        addRef(ev.place, ev.place_id, {
          kind: 'event',
          label: ev.value ? `${name}: ${ev.value}` : `${name} (${ev.type || ev.category || 'event'})`,
          year: extractYear(ev.date),
          personIds: [p.id],
          entryIds: ev.source_entries || [],
        });
      }
    }
  }

  for (const fam of Object.values(dataset.families)) {
    if (!fam.marriage?.place && !fam.marriage?.place_id) continue;
    const p1 = fam.partner1 ? dataset.people[fam.partner1] : undefined;
    const p2 = fam.partner2 ? dataset.people[fam.partner2] : undefined;
    if (p1?.redacted || p2?.redacted) continue;
    const pair = [p1 ? getDisplayName(p1) : null, p2 ? getDisplayName(p2) : null].filter(Boolean).join(' & ');
    addRef(fam.marriage.place, fam.marriage.place_id, {
      kind: 'marriage',
      label: pair || fam.id,
      year: extractYear(fam.marriage.date),
      personIds: [fam.partner1, fam.partner2].filter((x): x is string => Boolean(x)),
      entryIds: fam.marriage.source_entries || fam.source_entries || [],
    });
  }

  return [...map.values()].sort((a, b) => b.events.length - a.events.length || a.label.localeCompare(b.label));
}

export function buildMigrationSegments(
  dataset: AtlasDataset,
  places: AggregatedPlace[],
  filterPersonId?: string | null,
): MigrationSegment[] {
  const byKey = new Map(places.map((p) => [p.key, p]));
  const byPlaceId = new Map<string, AggregatedPlace>();
  for (const pl of places) {
    if (pl.placeRecord?.id) byPlaceId.set(pl.placeRecord.id, pl);
  }
  const segments: MigrationSegment[] = [];

  const targetPeople = filterPersonId && dataset.people[filterPersonId]
    ? [dataset.people[filterPersonId]]
    : Object.values(dataset.people);

  for (const p of targetPeople) {
    if (p.redacted) continue;
    type Stop = { placeKey: string; coord: [number, number]; year: number | null; order: number; label: string };
    const stops: Stop[] = [];

    const pushStop = (rawPlace: string | undefined, placeId: string | undefined, year: number | null, order: number, label: string) => {
      const pl = (placeId ? byPlaceId.get(placeId) : undefined) || (rawPlace ? byKey.get(normalizePlaceKey(rawPlace)) : undefined);
      if (!pl?.coord) return;
      stops.push({ placeKey: pl.key, coord: [pl.coord.lat, pl.coord.lon], year, order, label: label || pl.label });
    };

    pushStop(p.birth?.place, p.birth?.place_id, extractYear(p.birth?.date), 0, p.birth?.place || '');
    (p.events || []).forEach((ev, idx) => {
      pushStop(ev.place, ev.place_id, extractYear(ev.date), 10 + idx, ev.place || '');
    });
    pushStop(p.death?.place, p.death?.place_id, extractYear(p.death?.date), 900, p.death?.place || '');

    stops.sort((a, b) => {
      if (a.year !== null && b.year !== null && a.year !== b.year) return a.year - b.year;
      return a.order - b.order;
    });

    // Deduplicate consecutive stops at the exact same coordinates
    const compact: Stop[] = [];
    for (const s of stops) {
      const prev = compact[compact.length - 1];
      if (prev && Math.abs(prev.coord[0] - s.coord[0]) < 0.01 && Math.abs(prev.coord[1] - s.coord[1]) < 0.01) {
        continue;
      }
      compact.push(s);
    }

    const personName = getDisplayName(p);
    for (let i = 0; i < compact.length - 1; i++) {
      const a = compact[i];
      const b = compact[i + 1];
      segments.push({
        id: `mig-${p.id}-${i}`,
        personId: p.id,
        personName,
        fromPlaceKey: a.placeKey,
        toPlaceKey: b.placeKey,
        from: a.coord,
        to: b.coord,
        fromYear: a.year,
        toYear: b.year,
        label: `${a.label} → ${b.label}`,
      });
    }
  }

  return segments;
}

/**
 * Generates cleaned candidate queries for historical place strings
 * (strips parenthetical notes, historical abbreviations, and street prefixes).
 */
export function buildGeocodeCandidates(rawPlace: string): Array<{ query: string; accuracy: 'exact' | 'approx' }> {
  const cleaned = rawPlace
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(д\.|дер\.|с\.|г\.|пос\.|ул\.|пр\.|губ\.|уезд|волость|обл\.|р-н|район)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const out: Array<{ query: string; accuracy: 'exact' | 'approx' }> = [];
  if (cleaned) out.push({ query: cleaned, accuracy: 'exact' });

  const commaParts = cleaned
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  if (commaParts.length > 1) {
    // Drop the most specific left-most token (e.g. street address or hamlet)
    out.push({ query: commaParts.slice(1).join(', '), accuracy: 'approx' });
    // Also try the last 2 segments or just the last segment
    if (commaParts.length > 2) {
      out.push({ query: commaParts.slice(-2).join(', '), accuracy: 'approx' });
    }
  }
  return out;
}

export async function geocodePlaceNominatim(rawPlace: string, signal?: AbortSignal): Promise<GeoCoord | null> {
  const candidates = buildGeocodeCandidates(rawPlace);
  for (const cand of candidates) {
    if (signal?.aborted) return null;
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cand.query)}`;
    try {
      const res = await fetch(url, {
        signal,
        headers: {
          Accept: 'application/json',
        },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
      if (data && data.length > 0 && data[0].lat && data[0].lon) {
        return {
          lat: Number(data[0].lat),
          lon: Number(data[0].lon),
          accuracy: cand.accuracy,
          displayName: data[0].display_name,
        };
      }
    } catch {
      if (signal?.aborted) return null;
    }
    // Polite pause between fallback attempts
    await new Promise((r) => setTimeout(r, 1100));
  }
  return null;
}
