import { useMemo, useState } from 'react';
import { FileText, Image as ImageIcon, Search, User } from 'lucide-react';
import type { AtlasDataset, Locale, ResolvedMediaItem } from '../types/genealogy';
import { getShortName } from '../lib/dates';
import { formatMediaKind, getTranslations } from '../lib/i18n';
import { collectAllMedia } from '../lib/loaders';

interface GalleryViewProps {
  dataset: AtlasDataset;
  locale: Locale;
  onSelectPerson: (personId: string) => void;
  onOpenMedia: (items: ResolvedMediaItem[], index: number) => void;
}

export function GalleryView({
  dataset,
  locale,
  onSelectPerson,
  onOpenMedia,
}: GalleryViewProps) {
  const t = getTranslations(locale);
  const [filterKind, setFilterKind] = useState<'all' | 'portrait' | 'crop' | 'original'>('all');
  const [query, setQuery] = useState('');

  const allMedia = useMemo(() => collectAllMedia(dataset), [dataset]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMedia.filter((item) => {
      if (filterKind === 'portrait' && item.kind !== 'portrait') return false;
      if (filterKind === 'crop' && item.kind !== 'crop') return false;
      if (filterKind === 'original' && !['original', 'document', 'grave', 'media'].includes(item.kind)) return false;
      if (!q) return true;
      const peopleNames = item.personIds.map((pid) => getShortName(dataset.people[pid])).join(' ');
      return `${item.title} ${item.path} ${item.entryId || ''} ${peopleNames}`.toLowerCase().includes(q);
    });
  }, [allMedia, dataset.people, filterKind, query]);

  return (
    <div className="h-full flex flex-col bg-[var(--bg)] overflow-hidden">
      {/* Controls */}
      <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)]">
          {(
            [
              ['all', t.gallery.all],
              ['portrait', t.gallery.portraits],
              ['crop', t.gallery.crops],
              ['original', t.gallery.originals],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterKind(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                filterKind === key
                  ? 'bg-[var(--surface-elevated)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.actions.searchShort}
            className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--ink)] w-60 focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-5">
        {filtered.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-10 text-[var(--ink-muted)]">
            <ImageIcon className="w-12 h-12 mb-3 opacity-35" />
            <h3 className="font-serif-editorial text-lg font-medium text-[var(--ink)]">{t.gallery.emptyTitle}</h3>
            <p className="text-xs max-w-sm mt-1.5 leading-relaxed">{t.gallery.emptyHint}</p>
          </div>
        ) : (
          <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((item, idx) => (
              <div
                key={item.id}
                className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-xs hover:shadow-md hover:border-[var(--border-strong)] transition flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onOpenMedia(filtered, idx)}
                  className="relative aspect-[4/3] bg-[var(--bg-subtle)] overflow-hidden cursor-pointer block w-full"
                >
                  {item.url && !item.isPdf ? (
                    <img
                      src={item.url}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-4 text-[var(--ink-muted)]">
                      <FileText className="w-8 h-8 mb-2 opacity-50" />
                      <span className="text-xs text-center">{item.isPdf ? 'PDF' : t.gallery.missingFile}</span>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-mono-code uppercase bg-black/65 text-white backdrop-blur-xs">
                    {formatMediaKind(item.kind, locale)}
                  </span>
                  {item.entryId && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md text-[10px] font-mono-code bg-[var(--accent)] text-[var(--accent-ink)]">
                      {item.entryId}
                    </span>
                  )}
                </button>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="font-serif-editorial text-sm font-semibold leading-snug text-[var(--ink)] line-clamp-2">
                      {item.title}
                    </div>
                    {item.dateLabel && (
                      <div className="font-mono-code text-[11px] text-[var(--ink-muted)] mt-0.5">
                        {item.dateLabel}
                      </div>
                    )}
                  </div>

                  {item.personIds.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-2 border-t border-[var(--border)]/60">
                      {item.personIds.slice(0, 3).map((pid) => {
                        const p = dataset.people[pid];
                        if (!p) return null;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onSelectPerson(pid)}
                            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition cursor-pointer"
                          >
                            <User className="w-2.5 h-2.5" />
                            {getShortName(p)}
                          </button>
                        );
                      })}
                      {item.personIds.length > 3 && (
                        <span className="text-[11px] text-[var(--ink-muted)] px-1">
                          +{item.personIds.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
