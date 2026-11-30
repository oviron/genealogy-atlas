import { useMemo, useState } from 'react';
import { Calendar, List, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import type { AtlasDataset, Locale, Person } from '../types/genealogy';
import { extractYear, formatDate, getDisplayName, getShortName } from '../lib/dates';
import { getTranslations, pluralize } from '../lib/i18n';
import { collectTimelineItems } from '../lib/loaders';
import { getConfidenceStyle } from './ConfidenceBadge';
import { getCategoryIcon } from './PersonInspector';

interface TimelineViewProps {
  dataset: AtlasDataset;
  locale: Locale;
  selectedPersonId: string | null;
  onSelectPerson: (personId: string) => void;
  onShowPlaceOnMap: (placeName: string) => void;
}

interface LifespanRow {
  person: Person;
  startYear: number;
  endYear: number;
  inferredStart: boolean;
  inferredEnd: boolean;
  milestones: Array<{ year: number; label: string; kind: string; place?: string }>;
}

export function TimelineView({
  dataset,
  locale,
  selectedPersonId,
  onSelectPerson,
  onShowPlaceOnMap,
}: TimelineViewProps) {
  const t = getTranslations(locale);
  const [mode, setMode] = useState<'lifespans' | 'chronicle'>('lifespans');
  const [sortBy, setSortBy] = useState<'birth' | 'surname'>('birth');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const allItems = useMemo(() => collectTimelineItems(dataset, locale), [dataset, locale]);

  const categoriesPresent = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) set.add(item.kind);
    return [...set];
  }, [allItems]);

  const { rows, minYear, maxYear } = useMemo(() => {
    const nowYear = new Date().getFullYear();
    const list: LifespanRow[] = [];

    for (const p of Object.values(dataset.people)) {
      if (p.redacted) continue;
      if (query.trim()) {
        const hay = `${getDisplayName(p)} ${p.birth?.place || ''} ${p.death?.place || ''}`.toLowerCase();
        if (!hay.includes(query.trim().toLowerCase())) continue;
      }

      const bYear = extractYear(p.birth?.date);
      const dYear = extractYear(p.death?.date);
      const evYears: number[] = [];
      const milestones: LifespanRow['milestones'] = [];

      if (bYear !== null) {
        milestones.push({ year: bYear, label: `${t.inspector.birth}: ${formatDate(p.birth?.date, locale)}`, kind: 'birth', place: p.birth?.place });
      }
      for (const ev of p.events || []) {
        const y = extractYear(ev.date);
        if (y !== null) {
          evYears.push(y);
          milestones.push({
            year: y,
            label: `${t.categories[(ev.category || 'other').toLowerCase()] || ev.type || 'Event'}: ${ev.value || ev.note || ''}`,
            kind: ev.category || 'other',
            place: ev.place,
          });
        }
      }
      for (const fid of p.families_as_spouse || []) {
        const fam = dataset.families[fid];
        const my = extractYear(fam?.marriage?.date);
        if (my !== null) {
          evYears.push(my);
          milestones.push({ year: my, label: `${t.inspector.married} (${formatDate(fam?.marriage?.date, locale)})`, kind: 'marriage', place: fam?.marriage?.place });
        }
      }
      if (dYear !== null) {
        milestones.push({ year: dYear, label: `${t.inspector.death}: ${formatDate(p.death?.date, locale)}`, kind: 'death', place: p.death?.place });
      }

      const allKnown = [bYear, dYear, ...evYears].filter((y): y is number => y !== null);
      if (allKnown.length === 0) continue;

      let startYear = bYear ?? Math.min(...allKnown) - 18;
      let endYear = dYear ?? (p.living === true ? nowYear : Math.min(nowYear, Math.max(...allKnown, startYear + 55)));
      if (endYear < startYear) endYear = startYear + 1;

      list.push({
        person: p,
        startYear,
        endYear,
        inferredStart: bYear === null,
        inferredEnd: dYear === null && p.living !== true,
        milestones: milestones.sort((a, b) => a.year - b.year),
      });
    }

    list.sort((a, b) => {
      if (sortBy === 'surname') {
        const sa = a.person.names?.surname || getDisplayName(a.person);
        const sb = b.person.names?.surname || getDisplayName(b.person);
        const cmp = sa.localeCompare(sb);
        if (cmp !== 0) return cmp;
      }
      return a.startYear - b.startYear;
    });

    const minY = list.length ? Math.floor(Math.min(...list.map((r) => r.startYear)) / 10) * 10 : 1850;
    const maxY = list.length ? Math.ceil(Math.max(...list.map((r) => r.endYear)) / 10) * 10 : nowYear;

    return { rows: list, minYear: minY, maxYear: Math.max(minY + 20, maxY) };
  }, [dataset, locale, query, sortBy, t]);

  const filteredChronicle = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (categoryFilter !== 'all' && item.kind !== categoryFilter) return false;
      if (!q) return true;
      return `${item.title} ${item.place || ''} ${item.note || ''} ${item.dateLabel}`.toLowerCase().includes(q);
    });
  }, [allItems, categoryFilter, query]);

  const decadeGroups = useMemo(() => {
    const groups = new Map<number, typeof filteredChronicle>();
    const undated: typeof filteredChronicle = [];
    for (const item of filteredChronicle) {
      if (item.year === null) {
        undated.push(item);
      } else {
        const dec = Math.floor(item.year / 10) * 10;
        const arr = groups.get(dec) || [];
        arr.push(item);
        groups.set(dec, arr);
      }
    }
    const ordered: Array<[string, typeof filteredChronicle]> = [...groups.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([dec, arr]) => [`${dec}s`, arr]);
    if (undated.length > 0) {
      ordered.push([t.timeline.undatedEvents, undated]);
    }
    return ordered;
  }, [filteredChronicle, t.timeline.undatedEvents]);

  const ticks = useMemo(() => {
    const span = maxYear - minYear;
    const step = span > 180 ? 25 : span > 90 ? 20 : 10;
    const arr: number[] = [];
    for (let y = Math.ceil(minYear / step) * step; y <= maxYear; y += step) {
      arr.push(y);
    }
    return arr;
  }, [minYear, maxYear]);

  const pct = (year: number) => ((year - minYear) / Math.max(1, maxYear - minYear)) * 100;

  return (
    <div className="h-full flex flex-col bg-[var(--bg)] overflow-hidden">
      {/* Controls bar */}
      <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
          <button
            type="button"
            onClick={() => setMode('lifespans')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              mode === 'lifespans'
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {t.timeline.lifespansMode}
          </button>
          <button
            type="button"
            onClick={() => setMode('chronicle')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              mode === 'chronicle'
                ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            {t.timeline.chronicleMode} ({filteredChronicle.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.actions.searchShort}
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)] w-56 focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {mode === 'lifespans' && (
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'birth' | 'surname')}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="birth">{t.timeline.sortByBirth}</option>
              <option value="surname">{t.timeline.sortBySurname}</option>
            </select>
          )}
        </div>
      </div>

      {/* Category filter pills for Chronicle */}
      {mode === 'chronicle' && (
        <div className="px-5 py-2.5 border-b border-[var(--border)] bg-[var(--surface)]/70 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 transition cursor-pointer ${
              categoryFilter === 'all'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
          >
            {t.timeline.allCategories}
          </button>
          {categoriesPresent.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium shrink-0 transition cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {t.categories[cat] || cat}
            </button>
          ))}
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-auto p-5">
        {mode === 'lifespans' ? (
          <div className="min-w-[680px] max-w-6xl mx-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs overflow-hidden">
            {/* Sticky Axis Header */}
            <div className="grid grid-cols-[220px_1fr] border-b border-[var(--border)] bg-[var(--bg-subtle)]/75 sticky top-0 z-10">
              <div className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)] border-r border-[var(--border)]">
                {minYear} — {maxYear} · {rows.length} {t.stats.people.toLowerCase()}
              </div>
              <div className="relative h-9">
                {ticks.map((yr) => (
                  <div
                    key={yr}
                    className="absolute top-0 bottom-0 flex items-center"
                    style={{ left: `${pct(yr)}%` }}
                  >
                    <span className="font-mono-code text-[11px] text-[var(--ink-muted)] -translate-x-1/2">
                      {yr}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Person lifespan rows */}
            <div className="divide-y divide-[var(--border)]/70">
              {rows.map((row) => {
                const isSel = row.person.id === selectedPersonId;
                const conf = getConfidenceStyle(row.person.confidence);
                const leftPct = Math.max(0, Math.min(100, pct(row.startYear)));
                const widthPct = Math.max(1.5, Math.min(100 - leftPct, pct(row.endYear) - leftPct));

                return (
                  <div
                    key={row.person.id}
                    onClick={() => onSelectPerson(row.person.id)}
                    className={`grid grid-cols-[220px_1fr] items-center transition cursor-pointer ${
                      isSel ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]/50'
                    }`}
                  >
                    <div className="px-4 py-2.5 border-r border-[var(--border)]/70 min-w-0">
                      <div className="font-serif-editorial text-sm font-medium truncate text-[var(--ink)]">
                        {getShortName(row.person)}
                      </div>
                      <div className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                        {row.inferredStart ? '~' : ''}
                        {row.startYear} – {row.person.living === true ? (locale === 'ru' ? 'н.в.' : 'now') : `${row.inferredEnd ? '~' : ''}${row.endYear}`}
                      </div>
                    </div>

                    <div className="relative h-11 px-2">
                      {/* Grid lines */}
                      {ticks.map((yr) => (
                        <div
                          key={yr}
                          className="absolute top-0 bottom-0 w-px bg-[var(--border)]/45 pointer-events-none"
                          style={{ left: `${pct(yr)}%` }}
                        />
                      ))}

                      {/* Lifespan bar */}
                      <div
                        className="absolute top-1/2 -translate-y-1/2 h-3.5 rounded-full transition-all"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: isSel ? 'var(--accent)' : conf.dot,
                          opacity: isSel ? 0.92 : 0.42,
                          borderStyle: row.inferredStart || row.inferredEnd ? 'dashed' : 'solid',
                          borderWidth: row.inferredStart || row.inferredEnd ? 1 : 0,
                          borderColor: conf.dot,
                        }}
                      />

                      {/* Milestone dots */}
                      {row.milestones.map((ms, idx) => (
                        <div
                          key={idx}
                          title={`${ms.year} — ${ms.label}${ms.place ? ` (${ms.place})` : ''}`}
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full border-2 border-[var(--surface)] shadow-xs hover:scale-150 transition-transform"
                          style={{
                            left: `${pct(ms.year)}%`,
                            backgroundColor:
                              ms.kind === 'birth'
                                ? 'var(--fact)'
                                : ms.kind === 'death'
                                  ? 'var(--ink)'
                                  : ms.kind === 'marriage'
                                    ? 'var(--accent)'
                                    : 'var(--probable)',
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Chronicle Stream */
          <div className="max-w-3xl mx-auto space-y-8">
            {decadeGroups.map(([decade, items]) => (
              <section key={decade} className="space-y-3">
                <div className="sticky top-0 z-10 py-1.5 bg-[var(--bg)]/95 backdrop-blur flex items-center gap-3">
                  <span className="font-serif-editorial text-xl font-semibold text-[var(--accent)]">
                    {decade}
                  </span>
                  <div className="flex-1 h-px bg-[var(--border)]" />
                  <span className="font-mono-code text-xs text-[var(--ink-muted)]">
                    {pluralize(items.length, locale, ['событие', 'события', 'событий'], ['event', 'events'])}
                  </span>
                </div>

                <div className="relative pl-6 border-l-2 border-[var(--border)] space-y-3">
                  {items.map((item) => {
                    const Icon = getCategoryIcon(item.kind);
                    const isSelected = item.personIds.includes(selectedPersonId || '');
                    return (
                      <div
                        key={item.id}
                        className={`relative rounded-xl border p-3.5 transition ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                            : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <span className="absolute -left-[33px] top-4 w-3.5 h-3.5 rounded-full bg-[var(--surface)] border-2 border-[var(--accent)]" />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                            <Icon className="w-3.5 h-3.5" />
                            {t.categories[item.kind] || item.subtitle || item.kind}
                          </span>
                          <span className="font-mono-code text-xs text-[var(--ink-secondary)]">
                            <Calendar className="w-3 h-3 inline mr-1 opacity-60" />
                            {item.dateLabel || '—'}
                          </span>
                        </div>
                        <div className="font-serif-editorial text-base font-medium text-[var(--ink)] mt-1">
                          {item.title}
                        </div>
                        {item.note && (
                          <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">{item.note}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs">
                          {item.personIds.map((pid) => {
                            const p = dataset.people[pid];
                            if (!p) return null;
                            return (
                              <button
                                key={pid}
                                type="button"
                                onClick={() => onSelectPerson(pid)}
                                className="px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition cursor-pointer font-medium"
                              >
                                {getDisplayName(p)}
                              </button>
                            );
                          })}
                          {item.place && (
                            <button
                              type="button"
                              onClick={() => onShowPlaceOnMap(item.place!)}
                              className="inline-flex items-center gap-1 text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              <MapPin className="w-3 h-3" />
                              {item.place}
                            </button>
                          )}
                          {item.entryIds.map((eid) => (
                            <span
                              key={eid}
                              className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[var(--ink-muted)]"
                            >
                              {eid}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
