import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  ExternalLink,
  FileText,
  GitBranch,
  GraduationCap,
  Heart,
  Home,
  Image as ImageIcon,
  Landmark,
  MapPin,
  Newspaper,
  Route,
  Scale,
  Shield,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { AtlasDataset, Entry, Locale, Person, ResolvedMediaItem } from '../types/genealogy';
import { extractYear, formatDate, formatYearSpan, getDisplayName, getInitials, parseDate } from '../lib/dates';
import { getTranslations } from '../lib/i18n';
import { getPersonRelations } from '../lib/kinship';
import { getPrimaryPortraitUrl, resolveMediaUrl } from '../lib/loaders';
import { ConfidenceBadge, getHypothesisStatusStyle } from './ConfidenceBadge';

interface PersonInspectorProps {
  dataset: AtlasDataset;
  personId: string | null;
  history: string[];
  locale: Locale;
  privacyMode: boolean;
  lineageActive: boolean;
  onSelectPerson: (personId: string) => void;
  onGoBack: () => void;
  onClose: () => void;
  onShowInTree: (personId: string) => void;
  onToggleLineage: (personId: string) => void;
  onStartKinshipPath: (personId: string) => void;
  onShowPlaceOnMap: (placeName: string) => void;
  onOpenMedia: (mediaItems: ResolvedMediaItem[], startIndex: number) => void;
}

export function getCategoryIcon(category: string | undefined) {
  switch ((category || '').toLowerCase()) {
    case 'residence':
      return Home;
    case 'occupation':
      return Briefcase;
    case 'education':
      return GraduationCap;
    case 'service':
      return Shield;
    case 'honors':
      return Award;
    case 'migration':
      return Compass;
    case 'press':
      return Newspaper;
    case 'property_legal':
      return Scale;
    case 'religion_community':
      return Landmark;
    case 'associates':
      return Users;
    case 'media':
      return ImageIcon;
    case 'burial':
      return Building2;
    default:
      return Calendar;
  }
}

export function PersonInspector({
  dataset,
  personId,
  history,
  locale,
  privacyMode,
  lineageActive,
  onSelectPerson,
  onGoBack,
  onClose,
  onShowInTree,
  onToggleLineage,
  onStartKinshipPath,
  onShowPlaceOnMap,
  onOpenMedia,
}: PersonInspectorProps) {
  const t = getTranslations(locale);
  const [expandedEntries, setExpandedEntries] = useState<Record<string, boolean>>({});

  const person: Person | undefined = personId ? dataset.people[personId] : undefined;

  const relations = useMemo(
    () => (person ? getPersonRelations(dataset, person.id) : null),
    [dataset, person],
  );

  const portraitUrl = useMemo(
    () => (person ? getPrimaryPortraitUrl(dataset, person) : null),
    [dataset, person],
  );

  const personEntries = useMemo(() => {
    if (!person || person.redacted) return [];
    const ids = new Set<string>(person.source_entries || []);
    for (const ev of [person.birth, person.death, person.burial, ...(person.events || [])]) {
      for (const eid of ev?.source_entries || []) ids.add(eid);
    }
    for (const e of Object.values(dataset.entries)) {
      if ((e.mentions || []).some((m) => m.person_id === person.id)) ids.add(e.id);
    }
    return [...ids]
      .map((id) => dataset.entries[id])
      .filter((e): e is Entry => Boolean(e))
      .sort((a, b) => parseDate(a.date).sortKey.localeCompare(parseDate(b.date).sortKey));
  }, [dataset.entries, person]);

  const personMedia = useMemo<ResolvedMediaItem[]>(() => {
    if (!person || person.redacted) return [];
    const map = new Map<string, ResolvedMediaItem>();
    for (let i = 0; i < (person.media || []).length; i++) {
      const m = person.media![i];
      if (!m.path) continue;
      map.set(m.path, {
        id: `p-${person.id}-${i}`,
        path: m.path,
        url: resolveMediaUrl(dataset, m.path),
        title: m.title || m.path.split('/').pop() || m.path,
        kind: m.kind === 'portrait' ? 'portrait' : 'media',
        personIds: [person.id],
        isPdf: m.path.toLowerCase().endsWith('.pdf'),
      });
    }
    for (const entry of personEntries) {
      for (let i = 0; i < (entry.files || []).length; i++) {
        const f = entry.files![i];
        if (!f.path || map.has(f.path)) continue;
        map.set(f.path, {
          id: `e-${entry.id}-${i}`,
          path: f.path,
          url: resolveMediaUrl(dataset, f.path),
          title: f.title || `${entry.id} · ${f.path.split('/').pop()}`,
          kind: f.kind === 'crop' ? 'crop' : 'original',
          personIds: [person.id],
          entryId: entry.id,
          sourceId: entry.source_id,
          dateLabel: formatDate(entry.date, locale),
          year: extractYear(entry.date),
          isPdf: f.path.toLowerCase().endsWith('.pdf'),
        });
      }
    }
    return [...map.values()];
  }, [dataset, locale, person, personEntries]);

  const linkedHypotheses = useMemo(() => {
    if (!person || person.redacted) return [];
    const entrySet = new Set(personEntries.map((e) => e.id));
    const surname = person.names?.surname?.toLowerCase();
    return Object.values(dataset.hypotheses).filter((h) => {
      const refs = [...(h.evidence_for || []), ...(h.evidence_against || [])];
      if (refs.some((id) => entrySet.has(id))) return true;
      const text = `${h.question || ''} ${h.statement || ''}`;
      if (text.includes(person.id)) return true;
      if (surname && surname.length > 3 && person.names?.given && text.toLowerCase().includes(`${person.names.given.toLowerCase()} ${surname}`)) {
        return true;
      }
      return false;
    });
  }, [dataset.hypotheses, person, personEntries]);

  const sortedEvents = useMemo(() => {
    if (!person?.events) return [];
    return [...person.events].sort((a, b) => parseDate(a.date).sortKey.localeCompare(parseDate(b.date).sortKey));
  }, [person]);

  if (!person) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center text-[var(--ink-muted)]">
        <BookOpen className="w-10 h-10 mb-3 opacity-40" />
        <p className="text-sm max-w-[240px] leading-relaxed">{t.inspector.selectPrompt}</p>
      </div>
    );
  }

  const fullName = getDisplayName(person);
  const years = formatYearSpan(person, locale);
  const firstPlace = person.birth?.place || person.death?.place || person.events?.find((e) => e.place)?.place;

  const toggleEntry = (eid: string) =>
    setExpandedEntries((prev) => ({ ...prev, [eid]: !prev[eid] }));

  return (
    <div className="h-full flex flex-col bg-[var(--surface)] text-[var(--ink)]">
      {/* Top sticky header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {history.length > 1 && (
            <button
              type="button"
              onClick={onGoBack}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer transition"
              title={t.actions.back}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <span className="font-mono-code text-xs px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
            {person.id}
          </span>
          {person.sex && person.sex !== 'U' && (
            <span className="text-xs text-[var(--ink-muted)]">
              {person.sex === 'M' ? '♂' : person.sex === 'F' ? '♀' : person.sex}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer transition"
          title={t.actions.close}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable dossier content */}
      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
        {/* Hero identity block */}
        <div className="flex gap-4 items-start">
          {portraitUrl ? (
            <button
              type="button"
              onClick={() => {
                const idx = personMedia.findIndex((m) => m.url === portraitUrl);
                if (idx >= 0) onOpenMedia(personMedia, idx);
              }}
              className="w-20 h-24 rounded-xl overflow-hidden shrink-0 border border-[var(--border-strong)] shadow-sm hover:scale-[1.03] transition cursor-pointer bg-[var(--bg-subtle)]"
            >
              <img src={portraitUrl} alt={fullName} className="w-full h-full object-cover" />
            </button>
          ) : (
            <div className="w-16 h-16 rounded-2xl shrink-0 flex items-center justify-center font-serif-editorial text-xl font-semibold border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
              {getInitials(person)}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <h2 className="font-serif-editorial text-2xl font-semibold leading-tight tracking-tight break-words">
              {fullName}
            </h2>
            {person.names?.maiden && !person.redacted && (
              <div className="text-xs text-[var(--ink-secondary)] mt-1">
                {t.inspector.maidenName}: <span className="font-medium">{person.names.maiden}</span>
              </div>
            )}
            {years && (
              <div className="font-mono-code text-sm text-[var(--ink-secondary)] mt-1">{years}</div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
              <ConfidenceBadge confidence={person.confidence} locale={locale} />
              {person.living === true && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">
                  {t.inspector.livingBadge}
                </span>
              )}
              {person.needs_source_citation && !person.redacted && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 font-medium">
                  {t.inspector.needsCitation}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Name variants */}
        {person.names?.variants && person.names.variants.length > 0 && !person.redacted && (
          <div className="text-xs text-[var(--ink-secondary)] bg-[var(--bg-subtle)]/70 px-3 py-2 rounded-lg">
            <span className="text-[var(--ink-muted)]">{t.inspector.variants}: </span>
            {person.names.variants.join(' · ')}
          </div>
        )}

        {/* Quick actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onShowInTree(person.id)}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
          >
            <GitBranch className="w-3.5 h-3.5" />
            {t.actions.showInTree}
          </button>
          <button
            type="button"
            onClick={() => onToggleLineage(person.id)}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
              lineageActive
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {lineageActive ? t.actions.stopTrace : t.actions.traceLineage}
          </button>
          <button
            type="button"
            onClick={() => onStartKinshipPath(person.id)}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
          >
            <Route className="w-3.5 h-3.5" />
            {t.actions.kinshipPath}
          </button>
          {firstPlace && (
            <button
              type="button"
              onClick={() => onShowPlaceOnMap(firstPlace)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              {t.actions.showOnMap}
            </button>
          )}
        </div>

        {/* Vital milestones */}
        {!person.redacted && (person.birth?.date || person.birth?.place || person.death?.date || person.death?.place || person.burial?.place) && (
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t.inspector.vitals}
            </h3>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/55 divide-y divide-[var(--border)]">
              {[
                { key: 'birth', label: t.inspector.birth, ev: person.birth },
                { key: 'death', label: t.inspector.death, ev: person.death },
                { key: 'burial', label: t.inspector.burial, ev: person.burial },
              ]
                .filter((row) => row.ev && (row.ev.date || row.ev.place || row.ev.note))
                .map(({ key, label, ev }) => (
                  <div key={key} className="px-3.5 py-2.5 text-sm space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--ink-muted)]">{label}</span>
                      {ev?.date && (
                        <span className="font-mono-code text-xs font-medium text-[var(--ink)]">
                          {formatDate(ev.date, locale)}
                        </span>
                      )}
                    </div>
                    {ev?.place && (
                      <button
                        type="button"
                        onClick={() => onShowPlaceOnMap(ev.place!)}
                        className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline text-left cursor-pointer"
                      >
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span>{ev.place}</span>
                      </button>
                    )}
                    {ev?.note && <div className="text-xs text-[var(--ink-secondary)]">{ev.note}</div>}
                    {ev?.source_entries && ev.source_entries.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {ev.source_entries.map((eid) => (
                          <button
                            key={eid}
                            type="button"
                            onClick={() => toggleEntry(eid)}
                            className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                          >
                            {eid}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </section>
        )}

        {/* Family connections */}
        {relations && (
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t.inspector.relations}
            </h3>
            <div className="space-y-2.5">
              {(
                [
                  { label: t.inspector.parents, people: relations.parents },
                  { label: t.inspector.siblings, people: relations.siblings },
                  { label: t.inspector.children, people: relations.children },
                ] as const
              )
                .filter((g) => g.people.length > 0)
                .map((group) => (
                  <div key={group.label} className="space-y-1">
                    <div className="text-xs text-[var(--ink-muted)]">{group.label}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {group.people.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => onSelectPerson(rel.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer text-left"
                        >
                          <span className="font-medium">{getDisplayName(rel)}</span>
                          <span className="text-[11px] font-mono-code text-[var(--ink-muted)]">
                            {formatYearSpan(rel, locale)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}

              {relations.spouses.length > 0 && (
                <div className="space-y-1">
                  <div className="text-xs text-[var(--ink-muted)]">{t.inspector.spouses}</div>
                  <div className="space-y-1.5">
                    {relations.spouses.map(({ family, spouse }) => (
                      <div
                        key={family.id}
                        className="rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-2 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          {spouse ? (
                            <button
                              type="button"
                              onClick={() => onSelectPerson(spouse.id)}
                              className="inline-flex items-center gap-1.5 font-medium hover:text-[var(--accent)] transition cursor-pointer"
                            >
                              <Heart className="w-3 h-3 text-[var(--accent)]" />
                              {getDisplayName(spouse)}
                              <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                                {formatYearSpan(spouse, locale)}
                              </span>
                            </button>
                          ) : (
                            <span className="text-[var(--ink-muted)]">{family.id}</span>
                          )}
                        </div>
                        {(family.marriage?.date || family.marriage?.place) && (
                          <div className="text-[11px] text-[var(--ink-secondary)] pl-4">
                            {t.inspector.married}:{' '}
                            {[formatDate(family.marriage.date, locale), family.marriage.place]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Biography & Life Events */}
        {!person.redacted && (
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t.inspector.biography}
            </h3>
            {sortedEvents.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">{t.inspector.noEvents}</p>
            ) : (
              <div className="relative pl-4 border-l border-[var(--border-strong)] space-y-3.5">
                {sortedEvents.map((ev, idx) => {
                  const Icon = getCategoryIcon(ev.category);
                  const catLabel = t.categories[(ev.category || 'other').toLowerCase()] || ev.type || ev.category || 'Event';
                  return (
                    <div key={idx} className="relative">
                      <span className="absolute -left-[22px] top-1 w-3 h-3 rounded-full bg-[var(--surface)] border-2 border-[var(--accent)]" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
                          <Icon className="w-3 h-3 text-[var(--accent)]" />
                          {catLabel}
                        </span>
                        {ev.date && (
                          <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                            {formatDate(ev.date, locale)}
                          </span>
                        )}
                      </div>
                      {ev.value && (
                        <div className="text-sm font-medium text-[var(--ink)] mt-0.5 leading-snug">
                          {ev.value}
                        </div>
                      )}
                      {ev.place && (
                        <button
                          type="button"
                          onClick={() => onShowPlaceOnMap(ev.place!)}
                          className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline mt-0.5 cursor-pointer text-left"
                        >
                          <MapPin className="w-3 h-3 shrink-0" />
                          {ev.place}
                        </button>
                      )}
                      {ev.note && (
                        <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">{ev.note}</p>
                      )}
                      {ev.source_entries && ev.source_entries.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {ev.source_entries.map((eid) => (
                            <button
                              key={eid}
                              type="button"
                              onClick={() => toggleEntry(eid)}
                              className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                            >
                              {eid}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Private bio_notes */}
        {!privacyMode && !person.redacted && person.bio_notes && person.bio_notes.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                {t.inspector.notes}
              </h3>
              <span className="text-[10px] text-[var(--ink-muted)]">{t.inspector.privateNotesHint}</span>
            </div>
            <ul className="space-y-1.5 text-xs leading-relaxed text-[var(--ink-secondary)] bg-[var(--bg-subtle)]/65 p-3 rounded-xl">
              {person.bio_notes.map((note, idx) => (
                <li key={idx} className="flex gap-2">
                  <span className="text-[var(--accent)] shrink-0">•</span>
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Photos & Scans Strip */}
        {!person.redacted && personMedia.length > 0 && (
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t.inspector.media} ({personMedia.length})
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {personMedia.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onOpenMedia(personMedia, idx)}
                  className="group relative aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--accent)] transition cursor-pointer text-left"
                >
                  {m.url && !m.isPdf ? (
                    <img
                      src={m.url}
                      alt={m.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-2 text-[var(--ink-muted)]">
                      <FileText className="w-5 h-5 mb-1 opacity-60" />
                      <span className="text-[10px] truncate max-w-full">{m.title}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-1.5 py-1 text-[10px] text-white truncate">
                    {m.title}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Cited Archival Entries */}
        {!person.redacted && (
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t.inspector.citations} ({personEntries.length})
            </h3>
            {personEntries.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">{t.inspector.noCitations}</p>
            ) : (
              <div className="space-y-2">
                {personEntries.map((entry) => {
                  const src = entry.source_id ? dataset.sources[entry.source_id] : undefined;
                  const open = Boolean(expandedEntries[entry.id]);
                  const citLoc = [
                    src?.call_number,
                    entry.citation?.leaf ? `л. ${entry.citation.leaf}` : null,
                    entry.citation?.entry_no ? `№ ${entry.citation.entry_no}` : null,
                    entry.citation?.image !== undefined ? `img ${entry.citation.image}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleEntry(entry.id)}
                        className="w-full px-3 py-2.5 flex items-start gap-2 text-left hover:bg-[var(--bg-subtle)]/60 transition cursor-pointer"
                      >
                        {open ? (
                          <ChevronDown className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--ink-muted)]" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--ink-muted)]" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-code text-xs font-semibold text-[var(--accent)]">
                              {entry.id}
                            </span>
                            {entry.date && (
                              <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">
                                {formatDate(entry.date, locale)}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-medium text-[var(--ink)] truncate mt-0.5">
                            {src?.title || entry.kind || entry.id}
                          </div>
                          {citLoc && (
                            <div className="text-[11px] font-mono-code text-[var(--ink-muted)] truncate mt-0.5">
                              {citLoc}
                            </div>
                          )}
                        </div>
                      </button>

                      {open && (
                        <div className="px-3.5 pb-3 pt-1 border-t border-[var(--border)] space-y-2.5 text-xs">
                          {entry.transcript && (
                            <blockquote className="font-serif-editorial italic text-[var(--ink)] leading-relaxed bg-[var(--surface)] p-2.5 rounded-lg border-l-2 border-[var(--accent)]">
                              {entry.transcript}
                            </blockquote>
                          )}
                          {entry.mentions && entry.mentions.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                                {t.inspector.mentions}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {entry.mentions.map((m, i) =>
                                  m.person_id && dataset.people[m.person_id] ? (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => onSelectPerson(m.person_id!)}
                                      className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-medium hover:underline cursor-pointer"
                                    >
                                      {m.role ? `${m.role}: ` : ''}
                                      {m.name_as_written || getDisplayName(dataset.people[m.person_id])}
                                    </button>
                                  ) : (
                                    <span
                                      key={i}
                                      className="px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                                    >
                                      {m.role ? `${m.role}: ` : ''}
                                      {m.name_as_written}
                                    </span>
                                  ),
                                )}
                              </div>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                            <span className="inline-flex items-center gap-1">
                              {entry.verified_by && (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-[var(--fact)]" />
                                  {t.inspector.verifiedBy}: {entry.verified_by}
                                </>
                              )}
                            </span>
                            {(entry.citation?.url || src?.url) && (
                              <a
                                href={entry.citation?.url || src?.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                              >
                                Archive <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Linked Hypotheses */}
        {!person.redacted && linkedHypotheses.length > 0 && (
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
              {t.inspector.hypotheses} ({linkedHypotheses.length})
            </h3>
            <div className="space-y-2">
              {linkedHypotheses.map((h) => {
                const st = getHypothesisStatusStyle(h.status);
                return (
                  <div
                    key={h.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/45 p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-code font-semibold">{h.id}</span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {h.status}
                      </span>
                    </div>
                    {h.question && <div className="font-medium text-[var(--ink)]">{h.question}</div>}
                    {h.decision_rationale && (
                      <div className="text-[var(--ink-secondary)] leading-relaxed">{h.decision_rationale}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
