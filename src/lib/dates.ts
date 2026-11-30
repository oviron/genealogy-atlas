import type { DateInput, DateObj, Locale, Person } from '../types/genealogy';

export interface ParsedDate {
  raw: string;
  year: number | null;
  yearMin: number | null;
  yearMax: number | null;
  sortKey: string;
  calendar: string;
  kind: string;
}

const YEAR_RE = /\b(1\d{3}|20\d{2})\b/g;
const ISO_RE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export function extractYearFromString(text: string | undefined | null): number | null {
  if (!text) return null;
  const iso = ISO_RE.exec(text.trim());
  if (iso) return Number(iso[1]);
  const matches = [...text.matchAll(YEAR_RE)];
  if (matches.length === 0) return null;
  return Number(matches[0][1]);
}

export function parseDate(input: DateInput): ParsedDate {
  if (!input) {
    return { raw: '', year: null, yearMin: null, yearMax: null, sortKey: '9999-99-99', calendar: 'gregorian', kind: 'unknown' };
  }

  if (typeof input === 'string') {
    const raw = input.trim();
    const matches = [...raw.matchAll(YEAR_RE)].map((m) => Number(m[1]));
    const yearMin = matches.length ? Math.min(...matches) : null;
    const yearMax = matches.length ? Math.max(...matches) : null;
    const year = yearMin;
    const iso = ISO_RE.exec(raw);
    const sortKey = iso
      ? `${iso[1]}-${iso[2] || '06'}-${iso[3] || '15'}`
      : year !== null
        ? `${String(year).padStart(4, '0')}-06-15`
        : '9999-99-99';
    return {
      raw,
      year,
      yearMin,
      yearMax,
      sortKey,
      calendar: 'gregorian',
      kind: matches.length > 1 ? 'range' : raw.toLowerCase().includes('ca') || raw.includes('~') || raw.includes('ок.') ? 'estimated' : 'exact',
    };
  }

  const obj: DateObj = input;
  const raw = (obj.raw || obj.value || (obj.from && obj.to ? `${obj.from} – ${obj.to}` : obj.from || obj.to) || '').trim();
  const yVal = extractYearFromString(obj.value);
  const yFrom = extractYearFromString(obj.from);
  const yTo = extractYearFromString(obj.to);
  const yRawMatches = [...raw.matchAll(YEAR_RE)].map((m) => Number(m[1]));

  let year: number | null = yVal;
  let yearMin: number | null = yFrom ?? yVal ?? (yRawMatches.length ? Math.min(...yRawMatches) : null);
  let yearMax: number | null = yTo ?? yVal ?? (yRawMatches.length ? Math.max(...yRawMatches) : null);

  if (year === null) {
    if (yFrom !== null) {
      year = yFrom;
    } else {
      year = yearMin ?? yearMax;
    }
  }

  const isoTarget = obj.value || obj.from || raw;
  const iso = ISO_RE.exec(isoTarget.trim());
  const sortKey = iso
    ? `${iso[1]}-${iso[2] || '06'}-${iso[3] || '15'}`
    : year !== null
      ? `${String(year).padStart(4, '0')}-06-15`
      : '9999-99-99';

  return {
    raw,
    year,
    yearMin,
    yearMax,
    sortKey,
    calendar: (obj.calendar || 'gregorian').toLowerCase(),
    kind: (obj.kind || 'exact').toLowerCase(),
  };
}

export function extractYear(input: DateInput): number | null {
  return parseDate(input).year;
}

export function formatDate(input: DateInput, locale: Locale = 'en'): string {
  const parsed = parseDate(input);
  if (!parsed.raw) return '';
  const calSuffix =
    parsed.calendar === 'julian'
      ? locale === 'ru'
        ? ' (ст. ст.)'
        : ' (O.S.)'
      : parsed.calendar && parsed.calendar !== 'gregorian'
        ? ` (${parsed.calendar})`
        : '';
  return `${parsed.raw}${calSuffix}`;
}

export function getDisplayName(person: Person | undefined | null, fallbackId = ''): string {
  if (!person) return fallbackId;
  if (person.redacted) return person.label || 'Living (Private)';
  const n = person.names || {};
  const parts = [n.given, n.patronymic, n.surname].filter((p): p is string => Boolean(p && p.trim()));
  if (parts.length > 0) return parts.join(' ');
  return person.label || person.id || fallbackId;
}

export function getShortName(person: Person | undefined | null): string {
  if (!person) return '';
  if (person.redacted) return person.label || 'Living';
  const n = person.names || {};
  const parts = [n.given, n.surname].filter((p): p is string => Boolean(p && p.trim()));
  if (parts.length > 0) return parts.join(' ');
  return getDisplayName(person);
}

export function getInitials(person: Person | undefined | null): string {
  if (!person || person.redacted) return '•';
  const n = person.names || {};
  const a = n.given?.trim()?.[0] || '';
  const b = n.surname?.trim()?.[0] || n.patronymic?.trim()?.[0] || '';
  const res = (a + b).toUpperCase();
  return res || person.id.slice(0, 2);
}

export function formatYearSpan(person: Person, locale: Locale = 'en'): string {
  if (person.redacted) return locale === 'ru' ? 'жив(а)' : 'living';
  const b = parseDate(person.birth?.date);
  const d = parseDate(person.death?.date);
  const bStr = b.year !== null ? (b.kind === 'estimated' || b.kind === 'range' ? `~${b.year}` : String(b.year)) : '?';
  let dStr = '?';
  if (d.year !== null) {
    dStr = d.kind === 'estimated' || d.kind === 'range' ? `~${d.year}` : String(d.year);
  } else if (person.death?.confirmed) {
    dStr = '†';
  } else if (person.living === true) {
    dStr = locale === 'ru' ? 'н.в.' : 'living';
  } else if (person.living === false) {
    dStr = '†?';
  }
  if (bStr === '?' && dStr === '?') return '';
  return `${bStr} — ${dStr}`;
}
