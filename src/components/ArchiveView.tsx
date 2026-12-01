import { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FileText,
  Scale,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { AtlasDataset, Locale } from '../types/genealogy';
import { formatDate, formatYearSpan, getDisplayName, getInitials } from '../lib/dates';
import { getTranslations, pluralize } from '../lib/i18n';
import { ALL_BIO_FACETS, extractRecurringFanAssociates, getPersonFacets } from '../lib/kinship';
import { getPrimaryPortraitUrl } from '../lib/loaders';
import { ConfidenceBadge, getHypothesisStatusStyle } from './ConfidenceBadge';

interface ArchiveViewProps {
  dataset: AtlasDataset;
  locale: Locale;
  selectedPersonId: string | null;
  onSelectPerson: (personId: string) => void;
}

type ArchiveTab = 'people' | 'sources' | 'entries' | 'hypotheses' | 'board';

export function ArchiveView({
  dataset,
  locale,
  selectedPersonId,
  onSelectPerson,
}: ArchiveViewProps) {
  const t = getTranslations(locale);
  const [tab, setTab] = useState<ArchiveTab>('people');
  const [query, setQuery] = useState('');
  const [confFilter, setConfFilter] = useState<string>('all');

  const people = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(dataset.people)
      .filter((p) => {
        if (confFilter !== 'all' && p.confidence !== confFilter) return false;
        if (!q) return true;
        return `${p.id} ${getDisplayName(p)} ${p.names?.maiden || ''} ${p.birth?.place || ''} ${p.death?.place || ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => getDisplayName(a).localeCompare(getDisplayName(b)));
  }, [confFilter, dataset.people, query]);

  const sources = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(dataset.sources).filter((s) => {
      if (!q) return true;
      return `${s.id} ${s.title} ${s.repository || ''} ${s.call_number || ''} ${s.kind || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [dataset.sources, query]);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(dataset.entries).filter((e) => {
      if (!q) return true;
      const src = e.source_id ? dataset.sources[e.source_id]?.title || '' : '';
      return `${e.id} ${e.kind || ''} ${src} ${e.transcript || ''}`.toLowerCase().includes(q);
    });
  }, [dataset.entries, dataset.sources, query]);

  const hypotheses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(dataset.hypotheses).filter((h) => {
      if (!q) return true;
      return `${h.id} ${h.line || ''} ${h.question || ''} ${h.statement || ''} ${h.decision_rationale || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [dataset.hypotheses, query]);

  const fanAssociates = useMemo(() => extractRecurringFanAssociates(dataset), [dataset]);

  const tabs: Array<{ key: ArchiveTab; label: string; count: number; icon: typeof Users }> = [
    { key: 'people', label: t.archive.peopleTab, count: Object.keys(dataset.people).length, icon: Users },
    { key: 'sources', label: t.archive.sourcesTab, count: Object.keys(dataset.sources).length, icon: Archive },
    { key: 'entries', label: t.archive.entriesTab, count: Object.keys(dataset.entries).length, icon: FileText },
    { key: 'hypotheses', label: t.archive.hypothesesTab, count: Object.keys(dataset.hypotheses).length, icon: Scale },
    { key: 'board', label: t.archive.boardTab, count: (dataset.board?.lines || []).length, icon: ClipboardList },
  ];

  return (
    <div className="h-full flex flex-col bg-[var(--bg)] overflow-hidden">
      {/* Sub-navigation & Search */}
      <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] overflow-x-auto">
          {tabs.map(({ key, label, count, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition cursor-pointer ${
                tab === key
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              <span className="font-mono-code text-[10px] opacity-65">({count})</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {tab === 'people' && (
            <select
              value={confFilter}
              onChange={(e) => setConfFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)]"
            >
              <option value="all">{t.timeline.allCategories}</option>
              <option value="fact">{t.confidence.fact}</option>
              <option value="user_reported">{t.confidence.user_reported}</option>
              <option value="probable">{t.confidence.probable}</option>
              <option value="hypothesis">{t.confidence.hypothesis}</option>
              <option value="lead">{t.confidence.lead}</option>
            </select>
          )}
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
        </div>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-6xl mx-auto">
          {tab === 'people' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {people.map((p) => {
                const isSel = p.id === selectedPersonId;
                const portrait = getPrimaryPortraitUrl(dataset, p);
                const facets = getPersonFacets(p);
                const coveragePct = Math.round((facets.length / ALL_BIO_FACETS.length) * 100);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPerson(p.id)}
                    className={`text-left rounded-2xl border p-4 transition cursor-pointer flex gap-3.5 ${
                      isSel
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/60 shadow-sm'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {portrait ? (
                      <img
                        src={portrait}
                        alt=""
                        className="w-12 h-14 rounded-xl object-cover object-top border border-[var(--border)] shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] flex items-center justify-center font-serif-editorial font-semibold text-sm text-[var(--ink-secondary)] shrink-0">
                        {getInitials(p)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-serif-editorial font-semibold text-[15px] leading-snug truncate">
                          {getDisplayName(p)}
                        </div>
                        <span className="font-mono-code text-[10px] text-[var(--ink-muted)] shrink-0">{p.id}</span>
                      </div>
                      <div className="text-xs font-mono-code text-[var(--ink-secondary)]">
                        {formatYearSpan(p, locale) || '—'}
                        {p.birth?.place && !p.redacted ? ` · ${p.birth.place}` : ''}
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <ConfidenceBadge confidence={p.confidence} locale={locale} compact />
                        <span className="text-[11px] font-mono-code text-[var(--ink-muted)] whitespace-nowrap">
                          {pluralize((p.source_entries || []).length, locale, ['запись', 'записи', 'записей'], ['entry', 'entries'])}
                        </span>
                      </div>
                      {!p.redacted && (
                        <div className="pt-1">
                          <div className="flex items-center justify-between text-[10px] text-[var(--ink-muted)] mb-0.5">
                            <span>{t.archive.facetCoverage}</span>
                            <span className="font-mono-code">{facets.length}/{ALL_BIO_FACETS.length}</span>
                          </div>
                          <div className="h-1 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--accent)]"
                              style={{ width: `${Math.max(4, coveragePct)}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'sources' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-code text-xs font-semibold text-[var(--accent)]">{src.id}</span>
                    <div className="flex items-center gap-1.5">
                      {src.kind && (
                        <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                          {src.kind}
                        </span>
                      )}
                      {src.status && (
                        <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--probable-bg)] text-[var(--probable)] font-medium">
                          {src.status}
                        </span>
                      )}
                    </div>
                  </div>
                  <h3 className="font-serif-editorial text-base font-semibold leading-snug">{src.title}</h3>
                  {src.repository && <div className="text-xs text-[var(--ink-secondary)]">{src.repository}</div>}
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-code text-[var(--ink-muted)]">
                    {src.call_number && <span className="px-2 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)]">{src.call_number}</span>}
                    {src.coverage && (src.coverage.place || src.coverage.from) && (
                      <span>
                        {[src.coverage.place, src.coverage.from && src.coverage.to ? `${src.coverage.from}–${src.coverage.to}` : src.coverage.from]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                    {src.text_layer && <span>· {src.text_layer}</span>}
                  </div>
                  {src.notes && <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">{src.notes}</p>}
                  {src.url && (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[var(--accent)] hover:underline pt-1"
                    >
                      {src.url} <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'entries' && (
            <div className="space-y-3">
              {entries.map((e) => {
                const src = e.source_id ? dataset.sources[e.source_id] : undefined;
                return (
                  <div
                    key={e.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-xs font-semibold text-[var(--accent)]">{e.id}</span>
                        {e.kind && (
                          <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                            {e.kind}
                          </span>
                        )}
                        {e.verified_by && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--fact)]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {e.verified_by}
                          </span>
                        )}
                      </div>
                      {e.date && (
                        <span className="font-mono-code text-xs text-[var(--ink-secondary)]">
                          {formatDate(e.date, locale)}
                        </span>
                      )}
                    </div>

                    {src && (
                      <div className="text-xs text-[var(--ink-secondary)]">
                        <strong className="text-[var(--ink)]">{src.title}</strong>
                        {src.call_number ? ` · ${src.call_number}` : ''}
                        {e.citation?.leaf ? ` · l. ${e.citation.leaf}` : ''}
                        {e.citation?.entry_no ? ` · № ${e.citation.entry_no}` : ''}
                      </div>
                    )}

                    {e.transcript && (
                      <blockquote className="font-serif-editorial italic text-sm leading-relaxed text-[var(--ink)] bg-[var(--bg)]/80 p-3 rounded-xl border-l-2 border-[var(--accent)]">
                        {e.transcript}
                      </blockquote>
                    )}

                    {e.mentions && e.mentions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {e.mentions.map((m, idx) =>
                          m.person_id && dataset.people[m.person_id] ? (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onSelectPerson(m.person_id!)}
                              className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--accent-soft)] text-[var(--accent)] font-medium hover:underline cursor-pointer"
                            >
                              {m.role ? `${m.role}: ` : ''}
                              {m.name_as_written || getDisplayName(dataset.people[m.person_id])}
                            </button>
                          ) : (
                            <span
                              key={idx}
                              className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                            >
                              {m.role ? `${m.role}: ` : ''}
                              {m.name_as_written}
                            </span>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'hypotheses' && (
            <div className="space-y-3.5">
              {hypotheses.map((h) => {
                const st = getHypothesisStatusStyle(h.status);
                const independent = Boolean(h.verified_by && h.found_by && h.verified_by !== h.found_by);
                return (
                  <div
                    key={h.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-code text-xs font-semibold">{h.id}</span>
                        {h.claim_kind && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)]">
                            {h.claim_kind}
                          </span>
                        )}
                        {h.line && (
                          <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">#{h.line}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {independent ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fact)]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {t.archive.independentVerified} ({h.found_by} → {h.verified_by})
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--ink-muted)]">{t.archive.unverified}</span>
                        )}
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase"
                          style={{ backgroundColor: st.bg, color: st.color }}
                        >
                          {h.status}
                        </span>
                      </div>
                    </div>

                    {h.question && <h3 className="font-serif-editorial text-base font-semibold">{h.question}</h3>}
                    {h.statement && <p className="text-sm text-[var(--ink-secondary)]">{h.statement}</p>}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                      {h.competing_explanations && h.competing_explanations.length > 0 && (
                        <div className="rounded-xl bg-[var(--bg)] p-3 space-y-1">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                            {t.archive.competingExplanations}
                          </div>
                          <ul className="space-y-1 text-[var(--ink-secondary)]">
                            {h.competing_explanations.map((c, i) => (
                              <li key={i}>• {c}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {h.decisive_test && (
                        <div className="rounded-xl bg-[var(--bg)] p-3 space-y-1">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                            {t.archive.decisiveTest}
                          </div>
                          <div className="text-[var(--ink-secondary)] leading-relaxed">{h.decisive_test}</div>
                        </div>
                      )}
                    </div>

                    {(h.decision_rationale || h.verifier_notes) && (
                      <div className="rounded-xl bg-[var(--bg-subtle)]/65 p-3 text-xs space-y-1">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-semibold">
                          {t.archive.rationale}
                        </div>
                        <div className="text-[var(--ink)] leading-relaxed">
                          {h.decision_rationale || h.verifier_notes}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                      {(h.evidence_for || []).length > 0 && (
                        <div className="flex items-center gap-1">
                          <span className="text-[var(--fact)] font-medium">{t.archive.evidenceFor}:</span>
                          {h.evidence_for!.map((eid) => (
                            <span
                              key={eid}
                              className="font-mono-code text-[11px] px-1.5 py-0.5 rounded bg-[var(--fact-bg)] text-[var(--fact)]"
                            >
                              {eid}
                            </span>
                          ))}
                        </div>
                      )}
                      {(h.evidence_against || []).length > 0 && (
                        <div className="flex items-center gap-1">
                          <span className="text-[var(--rejected)] font-medium">{t.archive.evidenceAgainst}:</span>
                          {h.evidence_against!.map((eid) => (
                            <span
                              key={eid}
                              className="font-mono-code text-[11px] px-1.5 py-0.5 rounded bg-[var(--rejected-bg)] text-[var(--rejected)]"
                            >
                              {eid}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'board' && (
            <div className="space-y-6">
              {(dataset.board?.lines || []).length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {dataset.board.lines.map((line) => (
                    <div
                      key={line.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-code text-[11px] text-[var(--ink-muted)]">#{line.id}</span>
                        <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] font-semibold">
                          {line.status || 'active'}
                        </span>
                      </div>
                      <h3 className="font-serif-editorial text-base font-semibold">{line.name}</h3>
                      {line.current_question && (
                        <div className="text-xs text-[var(--ink-secondary)]">
                          <span className="text-[var(--ink-muted)]">{t.archive.currentQuestion}: </span>
                          {line.current_question}
                        </div>
                      )}
                      {line.blocker && (
                        <div className="text-xs rounded-lg bg-[var(--hypothesis-bg)] text-[var(--hypothesis)] p-2">
                          <strong>{t.archive.blocker}:</strong> {line.blocker}
                        </div>
                      )}
                      {line.ready_queue && line.ready_queue.length > 0 && (
                        <div className="text-xs space-y-1 pt-1">
                          <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                            {t.archive.readyQueue}
                          </div>
                          <ul className="space-y-1 text-[var(--ink-secondary)]">
                            {line.ready_queue.map((step, i) => (
                              <li key={i}>• {step}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {fanAssociates.length > 0 && (
                <section className="space-y-3">
                  <h3 className="font-serif-editorial text-lg font-semibold">{t.archive.fanAssociates}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {fanAssociates.slice(0, 16).map((fan) => (
                      <div
                        key={fan.name}
                        className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="font-medium text-sm">{fan.name}</div>
                          <div className="text-xs text-[var(--ink-muted)]">
                            {fan.roles.join(' · ')} · {fan.entryIds.join(', ')}
                          </div>
                          {fan.linkedPeopleIds.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {fan.linkedPeopleIds.map((pid) => (
                                <button
                                  key={pid}
                                  type="button"
                                  onClick={() => onSelectPerson(pid)}
                                  className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition cursor-pointer"
                                >
                                  {getDisplayName(dataset.people[pid])}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <span className="font-mono-code text-xs px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold shrink-0">
                          ×{fan.occurrences}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
