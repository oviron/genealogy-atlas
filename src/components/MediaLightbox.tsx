import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  RotateCw,
  User,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import type { AtlasDataset, Locale, ResolvedMediaItem } from '../types/genealogy';
import { getDisplayName } from '../lib/dates';
import { formatMediaKind, getTranslations } from '../lib/i18n';

interface MediaLightboxProps {
  items: ResolvedMediaItem[];
  index: number;
  dataset: AtlasDataset;
  locale: Locale;
  onClose: () => void;
  onNavigate: (newIndex: number) => void;
  onSelectPerson: (personId: string) => void;
}

export function MediaLightbox({
  items,
  index,
  dataset,
  locale,
  onClose,
  onNavigate,
  onSelectPerson,
}: MediaLightboxProps) {
  const t = getTranslations(locale);
  const item = items[index];

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && index > 0) onNavigate(index - 1);
      if (e.key === 'ArrowRight' && index < items.length - 1) onNavigate(index + 1);
      if (e.key === '+' || e.key === '=') setZoom((z) => Math.min(6, z * 1.25));
      if (e.key === '-') setZoom((z) => Math.max(0.4, z / 1.25));
      if (e.key === 'r' || e.key === 'R') setRotation((r) => (r + 90) % 360);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onClose, onNavigate]);

  if (!item) return null;

  const entry = item.entryId ? dataset.entries[item.entryId] : undefined;
  const source = item.sourceId
    ? dataset.sources[item.sourceId]
    : entry?.source_id
      ? dataset.sources[entry.source_id]
      : undefined;

  const citationParts: string[] = [];
  if (source?.call_number) citationParts.push(source.call_number);
  if (entry?.citation) {
    const c = entry.citation;
    if (c.film_id) citationParts.push(`Film ${c.film_id}`);
    if (c.item !== undefined) citationParts.push(`Item ${c.item}`);
    if (c.leaf) citationParts.push(`Leaf ${c.leaf}`);
    if (c.image !== undefined) citationParts.push(`Img ${c.image}`);
    if (c.entry_no !== undefined) citationParts.push(`№ ${c.entry_no}`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col lg:flex-row bg-black/88 backdrop-blur-md text-[#f0ebe2]"
      role="dialog"
      aria-modal="true"
    >
      {/* Main image stage */}
      <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden select-none">
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/40 z-10">
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{item.title}</div>
            <div className="text-xs text-white/55 font-mono-code truncate">
              {item.path} · {index + 1} / {items.length}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.4, z / 1.25))}
              className="p-2 rounded-lg hover:bg-white/10 transition cursor-pointer"
              title={t.actions.zoomOut}
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono-code w-12 text-center text-white/80">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(6, z * 1.25))}
              className="p-2 rounded-lg hover:bg-white/10 transition cursor-pointer"
              title={t.actions.zoomIn}
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="p-2 rounded-lg hover:bg-white/10 transition cursor-pointer"
              title={t.actions.rotate}
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setRotation(0);
                setPan({ x: 0, y: 0 });
              }}
              className="p-2 rounded-lg hover:bg-white/10 transition cursor-pointer"
              title={t.actions.reset}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/15 ml-2 transition cursor-pointer"
              title={t.actions.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Interactive zoom/pan canvas */}
        <div
          className="relative flex-1 flex items-center justify-center overflow-hidden"
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
          onWheel={(e) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
            setZoom((z) => Math.max(0.35, Math.min(8, z * factor)));
          }}
          onPointerDown={(e) => {
            setDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onPointerUp={() => setDragging(false)}
          onPointerLeave={() => setDragging(false)}
        >
          {item.url ? (
            item.isPdf ? (
              <iframe src={item.url} title={item.title} className="w-[88%] h-[88%] rounded-lg bg-white" />
            ) : (
              <img
                src={item.url}
                alt={item.title}
                draggable={false}
                className="max-w-[90%] max-h-[86%] object-contain rounded shadow-2xl transition-transform duration-75"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                }}
              />
            )
          ) : (
            <div className="text-center text-white/60 p-8">
              <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <div className="text-sm">{t.gallery.missingFile}</div>
              <div className="text-xs font-mono-code mt-1 opacity-70">{item.path}</div>
            </div>
          )}

          {index > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate(index - 1);
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 cursor-pointer transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          {index < items.length - 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate(index + 1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 cursor-pointer transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Archival Context Sidebar */}
      <aside className="w-full lg:w-[360px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#181614] overflow-y-auto p-5 space-y-5 max-h-[40vh] lg:max-h-full">
        <div>
          <span className="inline-block text-[11px] uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-white/75 mb-2">
            {formatMediaKind(item.kind, locale)}
          </span>
          <h3 className="font-serif-editorial text-lg font-semibold leading-snug">{item.title}</h3>
          {item.dateLabel && (
            <div className="text-xs text-[#e0836c] mt-1 font-mono-code">{item.dateLabel}</div>
          )}
        </div>

        {source && (
          <div className="space-y-1 pt-3 border-t border-white/10">
            <div className="text-[11px] uppercase tracking-wider text-white/45">{t.gallery.citation}</div>
            <div className="text-sm font-medium">{source.title}</div>
            {source.repository && <div className="text-xs text-white/65">{source.repository}</div>}
            {citationParts.length > 0 && (
              <div className="text-xs font-mono-code text-amber-200/85 bg-white/5 px-2.5 py-1.5 rounded-md mt-1.5">
                {citationParts.join(' · ')}
              </div>
            )}
          </div>
        )}

        {entry?.transcript && (
          <div className="space-y-1.5 pt-3 border-t border-white/10">
            <div className="text-[11px] uppercase tracking-wider text-white/45">
              {t.inspector.transcript} ({entry.id})
            </div>
            <blockquote className="text-sm leading-relaxed text-white/85 font-serif-editorial italic bg-white/5 p-3 rounded-lg border-l-2 border-[#e0836c]">
              {entry.transcript}
            </blockquote>
          </div>
        )}

        {item.personIds.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-white/10">
            <div className="text-[11px] uppercase tracking-wider text-white/45">{t.gallery.peopleTagged}</div>
            <div className="flex flex-wrap gap-1.5">
              {item.personIds.map((pid) => {
                const p = dataset.people[pid];
                if (!p) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      onSelectPerson(pid);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full bg-white/10 hover:bg-[#e0836c] hover:text-[#181412] transition cursor-pointer"
                  >
                    <User className="w-3 h-3" />
                    {getDisplayName(p)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
