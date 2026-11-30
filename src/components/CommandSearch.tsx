import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, MapPin, Scale, Search, User, X } from 'lucide-react';
import type { AtlasDataset, Locale } from '../types/genealogy';
import { formatYearSpan, getDisplayName } from '../lib/dates';
import { getTranslations } from '../lib/i18n';
import { extractPlaces } from '../lib/places';

interface CommandSearchProps {
  dataset: AtlasDataset;
  locale: Locale;
  onClose: () => void;
  onSelectPerson: (personId: string) => void;
  onSelectPlace: (placeName: string) => void;
  onOpenArchiveTab: () => void;
}

interface SearchHit {
  id: string;
  kind: 'person' | 'place' | 'entry' | 'hypothesis';
  title: string;
  subtitle: string;
  action: () => void;
}

export function CommandSearch({
  dataset,
  locale,
  onClose,
  onSelectPerson,
  onSelectPlace,
  onOpenArchiveTab,
}: CommandSearchProps) {
  const t = getTranslations(locale);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const places = useMemo(() => extractPlaces(dataset), [dataset]);

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchHit[] = [];

    for (const p of Object.values(dataset.people)) {
      const name = getDisplayName(p);
      const hay = `${p.id} ${name} ${p.names?.maiden || ''} ${(p.names?.variants || []).join(' ')} ${p.birth?.place || ''} ${p.death?.place || ''}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `p-${p.id}`,
          kind: 'person',
          title: name,
          subtitle: [p.id, formatYearSpan(p, locale), p.birth?.place].filter(Boolean).join(' · '),
          action: () => {
            onSelectPerson(p.id);
            onClose();
          },
        });
      }
    }

    if (q) {
      for (const pl of places) {
        if (pl.label.toLowerCase().includes(q) || pl.attestedNames.some((n) => n.toLowerCase().includes(q))) {
          out.push({
            id: `pl-${pl.key}`,
            kind: 'place',
            title: pl.label,
            subtitle: `${pl.personIds.length} ${t.stats.people.toLowerCase()} · ${pl.events.length} ${t.timeline.eventsCount}`,
            action: () => {
              onSelectPlace(pl.label);
              onClose();
            },
          });
        }
      }

      for (const e of Object.values(dataset.entries)) {
        const src = e.source_id ? dataset.sources[e.source_id]?.title || '' : '';
        const hay = `${e.id} ${e.kind || ''} ${src} ${e.transcript || ''}`.toLowerCase();
        if (hay.includes(q)) {
          const firstPid = e.mentions?.find((m) => m.person_id && dataset.people[m.person_id])?.person_id;
          out.push({
            id: `e-${e.id}`,
            kind: 'entry',
            title: `${e.id} · ${src || e.kind || ''}`,
            subtitle: (e.transcript || '').slice(0, 110),
            action: () => {
              if (firstPid) onSelectPerson(firstPid);
              else onOpenArchiveTab();
              onClose();
            },
          });
        }
      }

      for (const h of Object.values(dataset.hypotheses)) {
        const hay = `${h.id} ${h.question || ''} ${h.statement || ''} ${h.decision_rationale || ''}`.toLowerCase();
        if (hay.includes(q)) {
          out.push({
            id: `h-${h.id}`,
            kind: 'hypothesis',
            title: `${h.id}: ${h.question || h.statement || ''}`,
            subtitle: `${h.status || ''} · ${h.line || ''}`,
            action: () => {
              onOpenArchiveTab();
              onClose();
            },
          });
        }
      }
    }

    return out.slice(0, 24);
  }, [dataset, locale, onClose, onOpenArchiveTab, onSelectPerson, onSelectPlace, places, query, t]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/55 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border)]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(hits.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && hits[activeIdx]) {
                e.preventDefault();
                hits[activeIdx].action();
              }
            }}
            placeholder={t.actions.searchPlaceholder}
            className="flex-1 bg-transparent text-sm text-[var(--ink)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-subtle)] text-[var(--ink-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[54vh] overflow-y-auto divide-y divide-[var(--border)]/60">
          {hits.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--ink-muted)]">—</div>
          ) : (
            hits.map((hit, idx) => {
              const Icon =
                hit.kind === 'person'
                  ? User
                  : hit.kind === 'place'
                    ? MapPin
                    : hit.kind === 'entry'
                      ? FileText
                      : Scale;
              return (
                <button
                  key={hit.id}
                  type="button"
                  onClick={hit.action}
                  onMouseEnter={() => setActiveIdx(idx)}
                  className={`w-full px-4 py-2.5 flex items-start gap-3 text-left transition cursor-pointer ${
                    idx === activeIdx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]/50'
                  }`}
                >
                  <Icon className="w-4 h-4 mt-0.5 text-[var(--accent)] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--ink)] truncate">{hit.title}</div>
                    {hit.subtitle && (
                      <div className="text-xs text-[var(--ink-muted)] truncate mt-0.5">{hit.subtitle}</div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
