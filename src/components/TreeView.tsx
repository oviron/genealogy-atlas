import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  Crosshair,
  FileText,
  Heart,
  Image as ImageIcon,
  Maximize2,
  Minus,
  Plus,
  Route,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { AtlasDataset, Locale } from '../types/genealogy';
import { formatYearSpan, getDisplayName, getInitials, getShortName } from '../lib/dates';
import { getTranslations } from '../lib/i18n';
import { findKinshipPath, getDirectLineage, type KinshipPathResult } from '../lib/kinship';
import { countPersonMedia, getPrimaryPortraitUrl } from '../lib/loaders';
import {
  computeTreeLayout,
  type TreeDensity,
  type TreeOrientation,
} from '../lib/treeLayout';
import { getConfidenceStyle } from './ConfidenceBadge';

interface TreeViewProps {
  dataset: AtlasDataset;
  locale: Locale;
  selectedPersonId: string | null;
  lineageRootId: string | null;
  kinshipStartId: string | null;
  focusRequestTick: number;
  onSelectPerson: (personId: string) => void;
  onClearLineage: () => void;
  onCancelKinship: () => void;
}

export function TreeView({
  dataset,
  locale,
  selectedPersonId,
  lineageRootId,
  kinshipStartId,
  focusRequestTick,
  onSelectPerson,
  onClearLineage,
  onCancelKinship,
}: TreeViewProps) {
  const t = getTranslations(locale);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [orientation, setOrientation] = useState<TreeOrientation>('top-down');
  const [density, setDensity] = useState<TreeDensity>('detailed');
  const [pedigreeOnly, setPedigreeOnly] = useState(false);
  const [showUnlinked, setShowUnlinked] = useState(true);
  const [branchFilter, setBranchFilter] = useState<number | null>(null);
  const [kinshipTargetId, setKinshipTargetId] = useState<string | null>(null);
  const [hoveredPersonId, setHoveredPersonId] = useState<string | null>(null);

  const [transform, setTransform] = useState({ x: 40, y: 40, scale: 0.92 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; moved: boolean }>({
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  // Reset branch filter when dataset changes
  useEffect(() => {
    setBranchFilter(null);
    setKinshipTargetId(null);
  }, [dataset.originLabel]);

  // Clear kinship target when start resets
  useEffect(() => {
    if (!kinshipStartId) setKinshipTargetId(null);
  }, [kinshipStartId]);

  const layout = useMemo(
    () =>
      computeTreeLayout(dataset, {
        orientation,
        density,
        showUnlinked,
        branchFilter,
        pedigreeOnly,
      }),
    [dataset, orientation, density, showUnlinked, branchFilter, pedigreeOnly],
  );

  const lineage = useMemo(
    () => (lineageRootId ? getDirectLineage(dataset, lineageRootId) : null),
    [dataset, lineageRootId],
  );

  const kinshipPath = useMemo<KinshipPathResult | null>(() => {
    if (!kinshipStartId || !kinshipTargetId) return null;
    return findKinshipPath(dataset, kinshipStartId, kinshipTargetId, locale);
  }, [dataset, kinshipStartId, kinshipTargetId, locale]);

  const fitAll = useCallback(() => {
    const el = containerRef.current;
    if (!el || layout.nodes.length === 0) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw < 40 || vh < 40) return;
    const minX = Math.min(...layout.nodes.map((n) => n.x));
    const minY = Math.min(...layout.nodes.map((n) => n.y));
    const maxX = Math.max(...layout.nodes.map((n) => n.x + n.width));
    const maxY = Math.max(...layout.nodes.map((n) => n.y + n.height));
    const contentW = Math.max(100, maxX - minX);
    const contentH = Math.max(100, maxY - minY);
    const padX = 48;
    const padTop = 74;
    const padBottom = layout.nodes.length > 4 && vw >= 1024 ? 116 : 72;
    const availW = Math.max(120, vw - padX * 2);
    const availH = Math.max(120, vh - padTop - padBottom);
    const scale = Math.max(0.13, Math.min(1.05, Math.min(availW / contentW, availH / contentH)));
    const x = padX + (availW - contentW * scale) / 2 - minX * scale;
    const y = padTop + (availH - contentH * scale) / 2 - minY * scale;
    setTransform({ x, y, scale });
  }, [layout]);

  const centerOnPerson = useCallback(
    (pid: string, targetScale?: number) => {
      const el = containerRef.current;
      const node = layout.nodesById[pid];
      if (!el || !node) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      setTransform((prev) => {
        const s = targetScale ?? Math.max(prev.scale, 0.85);
        return {
          scale: s,
          x: vw / 2 - (node.x + node.width / 2) * s,
          y: vh / 2 - (node.y + node.height / 2) * s,
        };
      });
    },
    [layout.nodesById],
  );

  // Auto-fit whenever dataset, orientation, density, branch filter, or canvas size changes
  useEffect(() => {
    const raf = requestAnimationFrame(() => fitAll());
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      return () => cancelAnimationFrame(raf);
    }
    let lastW = el.clientWidth;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? lastW;
      if (Math.abs(w - lastW) > 24) {
        lastW = w;
        fitAll();
      }
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [fitAll]);

  // Center when explicitly requested from inspector or search
  useEffect(() => {
    if (focusRequestTick > 0 && selectedPersonId) {
      if (branchFilter !== null && !layout.nodesById[selectedPersonId]) {
        setBranchFilter(null);
      } else if (pedigreeOnly && !layout.nodesById[selectedPersonId]) {
        setPedigreeOnly(false);
      } else {
        centerOnPerson(selectedPersonId, 0.96);
      }
    }
  }, [focusRequestTick, selectedPersonId, centerOnPerson, branchFilter, pedigreeOnly, layout.nodesById]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setTransform((prev) => {
      const nextScale = Math.max(0.12, Math.min(2.4, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: mx - (mx - prev.x) * ratio,
        y: my - (my - prev.y) * ratio,
      };
    });
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-tree-interactive="true"]')) return;
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
    setTransform((prev) => ({
      ...prev,
      x: dragRef.current.origX + dx,
      y: dragRef.current.origY + dy,
    }));
  };

  const handlePointerUp = () => setIsDragging(false);

  const zoomBy = (factor: number) => {
    const el = containerRef.current;
    if (!el) return;
    const cx = el.clientWidth / 2;
    const cy = el.clientHeight / 2;
    setTransform((prev) => {
      const nextScale = Math.max(0.12, Math.min(2.4, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  const highlightActive = Boolean(lineage || (kinshipPath && kinshipPath.found));
  const highlightedPeople = kinshipPath?.found ? kinshipPath.personIds : lineage?.personIds || null;
  const highlightedFamilies = kinshipPath?.found ? kinshipPath.familyIds : lineage?.familyIds || null;

  const hoveredFamilies = useMemo(() => {
    if (!hoveredPersonId) return null;
    const p = dataset.people[hoveredPersonId];
    if (!p) return null;
    return new Set<string>([...(p.families_as_child || []), ...(p.families_as_spouse || [])]);
  }, [dataset.people, hoveredPersonId]);

  const handleCardClick = (pid: string) => {
    if (kinshipStartId && pid !== kinshipStartId) {
      setKinshipTargetId(pid);
      onSelectPerson(pid);
      return;
    }
    onSelectPerson(pid);
  };

  // Minimap metrics
  const miniW = 140;
  const miniH = 84;
  const miniScale = Math.min(miniW / Math.max(1, layout.bounds.width), miniH / Math.max(1, layout.bounds.height));

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden atlas-canvas-bg select-none"
      style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
    >
      {/* Top floating toolbar */}
      <div
        data-tree-interactive="true"
        className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none"
      >
        {/* Branch switcher & unlinked toggle */}
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          {layout.branches.length > 1 && (
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface)]/92 backdrop-blur-md border border-[var(--border)] shadow-sm">
              <button
                type="button"
                onClick={() => setBranchFilter(null)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                  branchFilter === null
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {t.tree.allBranches}
              </button>
              {layout.branches.map((b) => (
                <button
                  key={b.componentId}
                  type="button"
                  onClick={() => setBranchFilter(b.componentId)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                    branchFilter === b.componentId
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {b.isSolo ? t.tree.unlinked : b.label}{' '}
                  <span className="opacity-70 font-mono-code text-[10px]">({b.personCount})</span>
                </button>
              ))}
            </div>
          )}

          {layout.unlinkedCount > 0 && branchFilter === null && (
            <button
              type="button"
              onClick={() => setShowUnlinked((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border backdrop-blur-md shadow-sm transition cursor-pointer ${
                showUnlinked
                  ? 'bg-[var(--surface)]/92 border-[var(--border)] text-[var(--ink-secondary)]'
                  : 'bg-[var(--bg-subtle)]/90 border-[var(--border)] text-[var(--ink-muted)]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              {t.tree.showUnlinked} ({layout.unlinkedCount})
            </button>
          )}
        </div>

        {/* Layout controls */}
        <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
          <div className="flex items-center p-1 rounded-xl bg-[var(--surface)]/92 backdrop-blur-md border border-[var(--border)] shadow-sm">
            <button
              type="button"
              onClick={() => setPedigreeOnly(false)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                !pedigreeOnly
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t.tree.fullTree}
            </button>
            <button
              type="button"
              onClick={() => setPedigreeOnly(true)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                pedigreeOnly
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t.tree.directAncestors}
            </button>
          </div>

          <div className="flex items-center p-1 rounded-xl bg-[var(--surface)]/92 backdrop-blur-md border border-[var(--border)] shadow-sm">
            <button
              type="button"
              onClick={() => setOrientation('top-down')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                orientation === 'top-down'
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
              title={t.tree.topDown}
            >
              <ArrowDownUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.tree.topDown}</span>
            </button>
            <button
              type="button"
              onClick={() => setOrientation('left-right')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                orientation === 'left-right'
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
              title={t.tree.leftRight}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.tree.leftRight}</span>
            </button>
          </div>

          <div className="flex items-center p-1 rounded-xl bg-[var(--surface)]/92 backdrop-blur-md border border-[var(--border)] shadow-sm">
            <button
              type="button"
              onClick={() => setDensity('detailed')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                density === 'detailed'
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t.tree.detailed}
            </button>
            <button
              type="button"
              onClick={() => setDensity('compact')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                density === 'compact'
                  ? 'bg-[var(--bg-subtle)] text-[var(--ink)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {t.tree.compact}
            </button>
          </div>
        </div>
      </div>

      {/* Active mode banners (Kinship Pathfinder or Lineage Trace) — placed cleanly at bottom-center */}
      {(kinshipStartId || lineageRootId) && (
        <div
          data-tree-interactive="true"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-4 py-2 rounded-full bg-[var(--surface-elevated)]/96 backdrop-blur-md border border-[var(--accent)] shadow-lg text-xs max-w-[calc(100%-360px)] whitespace-nowrap"
        >
          {kinshipStartId ? (
            <>
              <Route className="w-4 h-4 text-[var(--accent)] shrink-0" />
              {!kinshipTargetId ? (
                <span>
                  <strong>{getShortName(dataset.people[kinshipStartId])}</strong> → {t.tree.selectSecondPerson}
                </span>
              ) : kinshipPath?.found ? (
                <span>
                  <strong>{getShortName(dataset.people[kinshipStartId])}</strong> ↔{' '}
                  <strong>{getShortName(dataset.people[kinshipTargetId])}</strong>:{' '}
                  <span className="font-semibold text-[var(--accent)]">{kinshipPath.label}</span>
                </span>
              ) : (
                <span className="text-[var(--ink-secondary)]">{t.tree.noPathFound}</span>
              )}
              <button
                type="button"
                onClick={() => {
                  setKinshipTargetId(null);
                  onCancelKinship();
                }}
                className="p-1 rounded-full hover:bg-[var(--bg-subtle)] cursor-pointer"
                title={t.actions.clearPath}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : lineageRootId ? (
            <>
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>
                {t.tree.lineageActive}: <strong>{getShortName(dataset.people[lineageRootId])}</strong>
              </span>
              <button
                type="button"
                onClick={onClearLineage}
                className="p-1 rounded-full hover:bg-[var(--bg-subtle)] cursor-pointer"
                title={t.actions.stopTrace}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </>
          ) : null}
        </div>
      )}

      {/* Transformable infinite stage */}
      <div
        className="origin-top-left will-change-transform"
        style={{
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
          width: layout.bounds.width,
          height: layout.bounds.height,
        }}
      >
        {/* Subtle generation guide bands & labels in top-down mode */}
        {orientation === 'top-down' && layout.generations.length > 1 && (
          <div className="absolute inset-0 pointer-events-none">
            {layout.generations.map((gb) => (
              <div
                key={gb.generation}
                className="absolute left-0 right-0 flex items-center"
                style={{ top: gb.y, height: gb.height }}
              >
                <div className="w-[96px] pl-3 pr-2 shrink-0 flex flex-col items-end justify-center text-right opacity-60">
                  <span className="font-serif-editorial text-[11px] font-semibold text-[var(--ink-secondary)]">
                    {locale === 'ru' ? `Пок. ${gb.generation + 1}` : `Gen ${gb.generation + 1}`}
                  </span>
                  {gb.yearLabel && (
                    <span className="font-mono-code text-[10px] text-[var(--ink-muted)]">
                      {gb.yearLabel}
                    </span>
                  )}
                </div>
                <div className="flex-1 h-px border-t border-dashed border-[var(--border)]/45" />
              </div>
            ))}
          </div>
        )}

        {/* Paternal / Maternal dividing axis and branch labels */}
        {orientation === 'top-down' &&
          layout.rootSplits.map((split) => (
            <div key={`split-${split.componentId}`} className="pointer-events-none">
              <div
                className="absolute"
                style={{
                  left: split.seamX,
                  top: split.minY - 44,
                  height: split.maxY - split.minY + 56,
                  borderLeft: '1.5px dashed var(--border-strong)',
                  opacity: 0.45,
                }}
              />
              <div
                className="absolute -translate-x-full px-3 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap backdrop-blur-xs shadow-xs"
                style={{
                  left: split.seamX - 18,
                  top: split.minY - 48,
                  color: 'var(--branch-paternal)',
                  backgroundColor: 'var(--branch-paternal-soft)',
                  borderColor: 'color-mix(in srgb, var(--branch-paternal) 30%, transparent)',
                }}
              >
                ← {t.tree.paternalLine}
                {split.paternalLabel ? ` · ${split.paternalLabel}` : ''}
              </div>
              <div
                className="absolute px-3 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap backdrop-blur-xs shadow-xs"
                style={{
                  left: split.seamX + 18,
                  top: split.minY - 48,
                  color: 'var(--branch-maternal)',
                  backgroundColor: 'var(--branch-maternal-soft)',
                  borderColor: 'color-mix(in srgb, var(--branch-maternal) 30%, transparent)',
                }}
              >
                {t.tree.maternalLine}
                {split.maternalLabel ? ` · ${split.maternalLabel}` : ''} →
              </div>
            </div>
          ))}

        {/* SVG Edges Layer */}
        <svg
          width={layout.bounds.width}
          height={layout.bounds.height}
          className="absolute inset-0 pointer-events-none overflow-visible"
        >
          {layout.edges.map((edge) => {
            const isHighlighted =
              highlightActive &&
              highlightedFamilies?.has(edge.familyId) &&
              (!edge.toPersonId || highlightedPeople?.has(edge.toPersonId));
            const isHovered =
              !highlightActive &&
              Boolean(hoveredFamilies?.has(edge.familyId)) &&
              (!edge.toPersonId || edge.toPersonId === hoveredPersonId || dataset.families[edge.familyId]?.partner1 === hoveredPersonId || dataset.families[edge.familyId]?.partner2 === hoveredPersonId);
            const dimmed = highlightActive && !isHighlighted;
            const defaultStroke =
              edge.branchSide === 'paternal'
                ? 'var(--branch-paternal)'
                : edge.branchSide === 'maternal'
                  ? 'var(--branch-maternal)'
                  : 'var(--border-strong)';
            return (
              <path
                key={edge.id}
                d={edge.d}
                fill="none"
                stroke={isHighlighted || isHovered ? 'var(--accent)' : defaultStroke}
                strokeWidth={isHighlighted ? 2.8 : isHovered ? 2.4 : edge.kind === 'spouse' ? 2 : 1.65}
                strokeDasharray={edge.kind === 'spouse' && !isHighlighted && !isHovered ? '4 3' : undefined}
                opacity={
                  dimmed
                    ? 0.16
                    : isHighlighted || isHovered
                      ? 1
                      : edge.branchSide && edge.branchSide !== 'root'
                        ? 0.72
                        : 0.82
                }
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        </svg>

        {/* Marriage union pills */}
        {layout.marriages.map((m) => {
          const isHighlighted = highlightActive && highlightedFamilies?.has(m.familyId);
          const dimmed = highlightActive && !isHighlighted;
          const placeTitle = [m.yearLabel, m.family.marriage?.place].filter(Boolean).join(' · ');
          return (
            <div
              key={m.familyId}
              title={placeTitle || m.familyId}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] font-mono-code shadow-xs pointer-events-none transition-opacity"
              style={{
                left: m.x,
                top: m.y,
                opacity: dimmed ? 0.2 : 1,
                backgroundColor: isHighlighted ? 'var(--accent)' : 'var(--surface)',
                borderColor: isHighlighted ? 'var(--accent)' : 'var(--border-strong)',
                color: isHighlighted ? 'var(--accent-ink)' : 'var(--ink-secondary)',
              }}
            >
              <Heart className="w-2.5 h-2.5 fill-current" />
              {m.yearLabel && <span>{m.yearLabel}</span>}
            </div>
          );
        })}

        {/* Person cards */}
        {layout.nodes.map((node) => {
          const p = node.person;
          const isSelected = p.id === selectedPersonId;
          const isHighlighted = highlightActive && highlightedPeople?.has(p.id);
          const dimmed = highlightActive && !isHighlighted;
          const confStyle = getConfidenceStyle(p.confidence);
          const portrait = getPrimaryPortraitUrl(dataset, p);
          const years = formatYearSpan(p, locale);
          const entryCount = (p.source_entries || []).length;
          const mediaCount = countPersonMedia(dataset, p);

          // Crisp 2-line name formatting: Given + Surname on Line 1 (so surname is NEVER truncated!),
          // Patronymic + maiden name on Line 2. If no surname (18th c.), Given + Patronymic on Line 1.
          const primaryName = p.redacted
            ? getDisplayName(p)
            : p.names?.surname
              ? [p.names.given, p.names.surname].filter(Boolean).join(' ')
              : getDisplayName(p);
          const secondaryNameParts: string[] = [];
          if (!p.redacted && p.names?.surname && p.names?.patronymic) {
            secondaryNameParts.push(p.names.patronymic);
          }
          if (!p.redacted && p.names?.maiden) {
            secondaryNameParts.push(locale === 'ru' ? `ур. ${p.names.maiden}` : `née ${p.names.maiden}`);
          }
          const secondaryName = secondaryNameParts.join(' · ');

          return (
            <button
              key={p.id}
              type="button"
              data-tree-interactive="true"
              onClick={(e) => {
                e.stopPropagation();
                handleCardClick(p.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                centerOnPerson(p.id, 1.08);
              }}
              onMouseEnter={() => setHoveredPersonId(p.id)}
              onMouseLeave={() => setHoveredPersonId((cur) => (cur === p.id ? null : cur))}
              className="group absolute text-left rounded-xl border transition-all duration-150 cursor-pointer overflow-hidden flex items-stretch"
              style={{
                left: node.x,
                top: node.y,
                width: node.width,
                height: node.height,
                opacity: dimmed ? 0.22 : 1,
                backgroundColor: 'var(--surface)',
                borderColor: isSelected
                  ? 'var(--accent)'
                  : isHighlighted
                    ? 'var(--accent)'
                    : 'var(--border)',
                boxShadow: isSelected
                  ? '0 0 0 2.5px var(--accent), var(--shadow-float)'
                  : 'var(--shadow-card)',
              }}
            >
              {/* Confidence indicator strip */}
              <div className="w-1.5 shrink-0" style={{ backgroundColor: confStyle.dot }} />

              <div className="flex-1 min-w-0 px-2.5 py-2 flex items-center gap-2.5">
                {/* Avatar / vintage portrait */}
                {portrait ? (
                  <div
                    className={`rounded-lg overflow-hidden shrink-0 border border-[var(--border-strong)] bg-[var(--bg-subtle)] shadow-xs ${
                      density === 'compact' ? 'w-9 h-11' : 'w-11 h-14'
                    }`}
                  >
                    <img src={portrait} alt="" className="w-full h-full object-cover object-top" />
                  </div>
                ) : (
                  <div
                    className={`rounded-lg shrink-0 flex items-center justify-center font-serif-editorial font-semibold border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] ${
                      density === 'compact' ? 'w-8 h-8 text-xs' : 'w-10 h-10 text-sm'
                    }`}
                  >
                    {getInitials(p)}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <div
                    className={`font-serif-editorial font-semibold leading-tight text-[var(--ink)] truncate group-hover:text-[var(--accent)] transition-colors ${
                      density === 'compact' ? 'text-[13px]' : 'text-[14.5px]'
                    }`}
                    title={getDisplayName(p)}
                  >
                    {primaryName}
                  </div>

                  {density === 'detailed' && secondaryName && (
                    <div className="text-[11.5px] text-[var(--ink-secondary)] truncate leading-snug mt-0.5">
                      {secondaryName}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-1.5 mt-1">
                    <span className="font-mono-code text-[11px] text-[var(--ink-secondary)] truncate">
                      {years || p.id}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-[var(--ink-muted)]">
                      {mediaCount > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <ImageIcon className="w-2.5 h-2.5" />
                          {mediaCount}
                        </span>
                      )}
                      {entryCount > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <FileText className="w-2.5 h-2.5" />
                          {entryCount}
                        </span>
                      )}
                    </div>
                  </div>

                  {density === 'detailed' && p.birth?.place && !p.redacted && (
                    <div className="text-[10.5px] text-[var(--ink-muted)] truncate mt-0.5">
                      {p.birth.place}
                    </div>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Bottom-left Minimap */}
      {layout.nodes.length > 4 && (
        <div
          data-tree-interactive="true"
          className="hidden lg:block absolute bottom-4 left-4 z-20 rounded-xl border border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md p-2 shadow-md"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const mx = (e.clientX - rect.left - 8) / miniScale;
            const my = (e.clientY - rect.top - 8) / miniScale;
            const el = containerRef.current;
            if (!el) return;
            setTransform((prev) => ({
              ...prev,
              x: el.clientWidth / 2 - mx * prev.scale,
              y: el.clientHeight / 2 - my * prev.scale,
            }));
          }}
        >
          <svg width={miniW} height={miniH} className="block cursor-pointer">
            {layout.edges.map((ed) => (
              <path
                key={ed.id}
                d={ed.d}
                transform={`scale(${miniScale})`}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth={1 / miniScale}
                opacity={0.55}
              />
            ))}
            {layout.nodes.map((n) => (
              <rect
                key={n.id}
                x={n.x * miniScale}
                y={n.y * miniScale}
                width={Math.max(3, n.width * miniScale)}
                height={Math.max(2, n.height * miniScale)}
                rx={1.5}
                fill={n.id === selectedPersonId ? 'var(--accent)' : 'var(--ink-secondary)'}
                opacity={n.id === selectedPersonId ? 1 : 0.65}
              />
            ))}
          </svg>
        </div>
      )}

      {/* Bottom-right Zoom & Navigation Controls */}
      <div
        data-tree-interactive="true"
        className="absolute bottom-4 right-4 z-20 flex items-center gap-1 p-1 rounded-xl bg-[var(--surface)]/92 backdrop-blur-md border border-[var(--border)] shadow-md"
      >
        <button
          type="button"
          onClick={() => zoomBy(1 / 1.2)}
          className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer transition"
          title={t.actions.zoomOut}
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="font-mono-code text-xs w-11 text-center text-[var(--ink-secondary)]">
          {Math.round(transform.scale * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomBy(1.2)}
          className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer transition"
          title={t.actions.zoomIn}
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="w-px h-5 bg-[var(--border)] mx-0.5" />
        <button
          type="button"
          onClick={fitAll}
          className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer transition"
          title={t.actions.fitView}
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        {selectedPersonId && layout.nodesById[selectedPersonId] && (
          <button
            type="button"
            onClick={() => centerOnPerson(selectedPersonId, 0.96)}
            className="p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--accent)] cursor-pointer transition"
            title={t.actions.centerFocus}
          >
            <Crosshair className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
