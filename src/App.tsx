import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CalendarRange,
  Compass,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  GitBranch,
  Image as ImageIcon,
  Languages,
  Map as MapIcon,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import type { AtlasDataset, AtlasView, Locale, ResolvedMediaItem } from './types/genealogy';
import { createDemoDataset } from './lib/demoData';
import { detectLocaleFromConfig, getTranslations } from './lib/i18n';
import {
  collectAllMedia,
  exportPortableJson,
  loadFromFiles,
  loadFromLocalWorkspaceEndpoint,
  revokeDatasetBlobs,
} from './lib/loaders';
import { applyPrivacyRedaction } from './lib/privacy';
import { TreeView } from './components/TreeView';
import { TimelineView } from './components/TimelineView';
import { MapView } from './components/MapView';
import { GalleryView } from './components/GalleryView';
import { ArchiveView } from './components/ArchiveView';
import { PersonInspector } from './components/PersonInspector';
import { MediaLightbox } from './components/MediaLightbox';
import { ImportModal, extractDroppedFiles } from './components/ImportModal';
import { CommandSearch } from './components/CommandSearch';

export function App() {
  const [rawDataset, setRawDataset] = useState<AtlasDataset | null>(() =>
    import.meta.env.DEV ? null : createDemoDataset(),
  );
  const [locale, setLocale] = useState<Locale>(() => detectLocaleFromConfig());
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const [privacyMode, setPrivacyMode] = useState(false);

  const [view, setView] = useState<AtlasView>('tree');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(() =>
    import.meta.env.DEV ? null : 'P0009',
  );
  const [selectionHistory, setSelectionHistory] = useState<string[]>(() =>
    import.meta.env.DEV ? [] : ['P0009'],
  );
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [lineageRootId, setLineageRootId] = useState<string | null>(null);
  const [kinshipStartId, setKinshipStartId] = useState<string | null>(null);
  const [focusRequestTick, setFocusRequestTick] = useState(0);
  const [focusPlaceName, setFocusPlaceName] = useState<string | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{ items: ResolvedMediaItem[]; index: number } | null>(null);
  const [globalDragOver, setGlobalDragOver] = useState(false);

  const t = getTranslations(locale);

  // Apply dark class & lang attribute to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Check if a local genkit workspace was mounted via GENKIT_WORKSPACE env var before falling back to demo
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let cancelled = false;
    loadFromLocalWorkspaceEndpoint()
      .then((localDs) => {
        if (cancelled) return;
        if (localDs) {
          setRawDataset((prev) => {
            if (prev) revokeDatasetBlobs(prev);
            return localDs;
          });
          setLocale(detectLocaleFromConfig(localDs.config.language));
          const firstId = Object.keys(localDs.people)[0] || null;
          setSelectedPersonId(firstId);
          setSelectionHistory(firstId ? [firstId] : []);
          return;
        }
        const demo = createDemoDataset();
        setRawDataset(demo);
        setSelectedPersonId('P0009');
        setSelectionHistory(['P0009']);
      })
      .catch(() => {
        if (cancelled) return;
        const demo = createDemoDataset();
        setRawDataset(demo);
        setSelectedPersonId('P0009');
        setSelectionHistory(['P0009']);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeDataset = useMemo(
    () => (rawDataset ? (privacyMode ? applyPrivacyRedaction(rawDataset, locale) : rawDataset) : null),
    [rawDataset, privacyMode, locale],
  );

  const mediaCount = useMemo(() => (activeDataset ? collectAllMedia(activeDataset).length : 0), [activeDataset]);

  const handleDatasetLoaded = useCallback((nextDs: AtlasDataset) => {
    setRawDataset((prev) => {
      if (prev) revokeDatasetBlobs(prev);
      return nextDs;
    });
    if (nextDs.config.language) {
      setLocale(detectLocaleFromConfig(nextDs.config.language));
    }
    const firstId = Object.keys(nextDs.people)[0] || null;
    setSelectedPersonId(firstId);
    setSelectionHistory(firstId ? [firstId] : []);
    setLineageRootId(null);
    setKinshipStartId(null);
    setView('tree');
  }, []);

  const handleLoadDemo = useCallback(() => {
    const demo = createDemoDataset();
    handleDatasetLoaded(demo);
    setSelectedPersonId('P0009');
    setSelectionHistory(['P0009']);
  }, [handleDatasetLoaded]);

  const handleSelectPerson = useCallback((pid: string) => {
    setSelectedPersonId(pid);
    setInspectorOpen(true);
    setSelectionHistory((prev) => (prev[prev.length - 1] === pid ? prev : [...prev.slice(-24), pid]));
  }, []);

  const handleGoBack = useCallback(() => {
    setSelectionHistory((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.slice(0, -1);
      setSelectedPersonId(next[next.length - 1]);
      return next;
    });
  }, []);

  const handleShowInTree = useCallback((pid: string) => {
    setSelectedPersonId(pid);
    setView('tree');
    setFocusRequestTick((n) => n + 1);
  }, []);

  const handleToggleLineage = useCallback((pid: string) => {
    setKinshipStartId(null);
    setLineageRootId((cur) => (cur === pid ? null : pid));
    setView('tree');
  }, []);

  const handleStartKinshipPath = useCallback((pid: string) => {
    setLineageRootId(null);
    setKinshipStartId(pid);
    setView('tree');
  }, []);

  const handleShowPlaceOnMap = useCallback((placeName: string) => {
    setFocusPlaceName(placeName);
    setView('map');
  }, []);

  const handleExportJson = () => {
    if (!activeDataset) return;
    const json = exportPortableJson(activeDataset);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (activeDataset.config.title || 'genealogy-atlas')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-|-$/g, '');
    a.download = `${slug || 'genealogy-atlas'}${privacyMode ? '-public' : ''}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!activeDataset) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[var(--bg)] text-[var(--ink)] gap-3 select-none">
        <div className="w-10 h-10 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shadow-xs animate-pulse">
          <Compass className="w-5 h-5" />
        </div>
        <div className="text-xs font-mono-code text-[var(--ink-muted)] tracking-wide">
          {t.actions.loadingWorkspace}
        </div>
      </div>
    );
  }

  const navItems: Array<{ key: AtlasView; label: string; icon: typeof GitBranch }> = [
    { key: 'tree', label: t.views.tree, icon: GitBranch },
    { key: 'timeline', label: t.views.timeline, icon: CalendarRange },
    { key: 'map', label: t.views.map, icon: MapIcon },
    { key: 'gallery', label: t.views.gallery, icon: ImageIcon },
    { key: 'archive', label: t.views.archive, icon: Archive },
  ];

  const peopleCount = Object.keys(activeDataset.people).length;
  const familiesCount = Object.keys(activeDataset.families).length;
  const entriesCount = Object.keys(activeDataset.entries).length;

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--bg)] text-[var(--ink)]"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setGlobalDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragOver(false);
      }}
      onDrop={async (e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setGlobalDragOver(false);
        try {
          const files = await extractDroppedFiles(e.dataTransfer);
          if (files.length > 0) {
            const ds = await loadFromFiles(files);
            handleDatasetLoaded(ds);
          }
        } catch {
          setImportOpen(true);
        }
      }}
    >
      {/* Editorial Top Header */}
      <header className="h-14 px-3 sm:px-4 border-b border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0 z-30">
        {/* Brand & Project Title */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1 max-w-[340px]">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shrink-0 shadow-xs">
            <Compass className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1
              className="font-serif-editorial text-[15px] font-semibold leading-tight truncate"
              title={activeDataset.config.title || t.appName}
            >
              {activeDataset.config.title || t.appName}
            </h1>
            <div className="hidden sm:block text-[11px] font-mono-code text-[var(--ink-muted)] truncate whitespace-nowrap mt-0.5">
              {peopleCount} {t.stats.people.toLowerCase()} · {familiesCount} {t.stats.families.toLowerCase()}
              {entriesCount > 0 ? ` · ${entriesCount} ${t.stats.entries.toLowerCase()}` : ''}
              {mediaCount > 0 ? ` · ${mediaCount} ${t.stats.media.toLowerCase()}` : ''}
            </div>
          </div>
        </div>

        {/* Center Navigation Tabs */}
        <nav className="flex items-center gap-0.5 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border)] shrink-0">
          {navItems.map(({ key, label, icon: Icon }) => {
            const active = view === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={`inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-[var(--surface-elevated)] text-[var(--accent)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink)]'
                }`}
                title={label}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Utilities */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--accent)] text-xs text-[var(--ink-secondary)] whitespace-nowrap transition cursor-pointer"
            title={`${t.actions.searchShort} (⌘K)`}
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden 2xl:inline">{t.actions.searchShort.replace('…', '')}</span>
            <kbd className="hidden md:inline font-mono-code text-[10px] px-1 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-muted)]">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => setPrivacyMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap transition cursor-pointer ${
              privacyMode
                ? 'border-[var(--fact)] bg-[var(--fact-bg)] text-[var(--fact)]'
                : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:text-[var(--ink)]'
            }`}
            title={privacyMode ? t.actions.privacyOn : t.actions.privacyOff}
          >
            {privacyMode ? <EyeOff className="w-3.5 h-3.5 shrink-0" /> : <Eye className="w-3.5 h-3.5 shrink-0" />}
            <span className="hidden xl:inline">{privacyMode ? t.actions.privacyOn : t.actions.privacyOff}</span>
          </button>

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-92 whitespace-nowrap transition cursor-pointer shadow-xs"
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.actions.openData}</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="hidden sm:inline-flex p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)] cursor-pointer transition"
            title={t.actions.exportJson}
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setLocale((l) => (l === 'ru' ? 'en' : 'ru'))}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] text-xs font-mono-code text-[var(--ink-secondary)] whitespace-nowrap cursor-pointer transition"
            title="RU / EN"
          >
            <Languages className="w-3.5 h-3.5 shrink-0" />
            <span>{locale.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            className="p-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)] text-[var(--ink-secondary)] cursor-pointer transition"
            title={darkMode ? t.actions.lightTheme : t.actions.darkTheme}
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Workspace Area + Docked Inspector */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <main className="flex-1 min-w-0 min-h-0 relative">
          {view === 'tree' && (
            <TreeView
              dataset={activeDataset}
              locale={locale}
              selectedPersonId={selectedPersonId}
              lineageRootId={lineageRootId}
              kinshipStartId={kinshipStartId}
              focusRequestTick={focusRequestTick}
              onSelectPerson={handleSelectPerson}
              onClearLineage={() => setLineageRootId(null)}
              onCancelKinship={() => setKinshipStartId(null)}
            />
          )}
          {view === 'timeline' && (
            <TimelineView
              dataset={activeDataset}
              locale={locale}
              selectedPersonId={selectedPersonId}
              onSelectPerson={handleSelectPerson}
              onShowPlaceOnMap={handleShowPlaceOnMap}
            />
          )}
          {view === 'map' && (
            <MapView
              dataset={activeDataset}
              locale={locale}
              darkMode={darkMode}
              selectedPersonId={selectedPersonId}
              focusPlaceName={focusPlaceName}
              onSelectPerson={handleSelectPerson}
              onClearFocusPlace={() => setFocusPlaceName(null)}
            />
          )}
          {view === 'gallery' && (
            <GalleryView
              dataset={activeDataset}
              locale={locale}
              onSelectPerson={handleSelectPerson}
              onOpenMedia={(items, index) => setLightboxState({ items, index })}
            />
          )}
          {view === 'archive' && (
            <ArchiveView
              dataset={activeDataset}
              locale={locale}
              selectedPersonId={selectedPersonId}
              onSelectPerson={handleSelectPerson}
            />
          )}
        </main>

        {/* Right Person Inspector Drawer */}
        {inspectorOpen && selectedPersonId && activeDataset.people[selectedPersonId] && (
          <aside className="fixed inset-y-14 right-0 w-full sm:w-[390px] lg:static lg:inset-auto lg:w-[385px] shrink-0 border-l border-[var(--border)] shadow-xl lg:shadow-none z-30">
            <PersonInspector
              dataset={activeDataset}
              personId={selectedPersonId}
              history={selectionHistory}
              locale={locale}
              privacyMode={privacyMode}
              lineageActive={lineageRootId === selectedPersonId}
              onSelectPerson={handleSelectPerson}
              onGoBack={handleGoBack}
              onClose={() => setInspectorOpen(false)}
              onShowInTree={handleShowInTree}
              onToggleLineage={handleToggleLineage}
              onStartKinshipPath={handleStartKinshipPath}
              onShowPlaceOnMap={handleShowPlaceOnMap}
              onOpenMedia={(items, index) => setLightboxState({ items, index })}
            />
          </aside>
        )}
      </div>

      {/* Global Drag-and-Drop Overlay */}
      {globalDragOver && (
        <div className="fixed inset-0 z-50 bg-[var(--bg)]/85 backdrop-blur-md flex items-center justify-center p-8 pointer-events-none">
          <div className="rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface)] px-12 py-10 text-center shadow-2xl">
            <FolderOpen className="w-12 h-12 mx-auto text-[var(--accent)] mb-3" />
            <div className="font-serif-editorial text-2xl font-semibold">{t.importModal.dropHint}</div>
            <div className="text-xs text-[var(--ink-secondary)] mt-2">{t.importModal.privacyGuarantee}</div>
          </div>
        </div>
      )}

      {/* Modals */}
      {importOpen && (
        <ImportModal
          locale={locale}
          onClose={() => setImportOpen(false)}
          onDatasetLoaded={handleDatasetLoaded}
          onLoadDemo={handleLoadDemo}
        />
      )}

      {searchOpen && (
        <CommandSearch
          dataset={activeDataset}
          locale={locale}
          onClose={() => setSearchOpen(false)}
          onSelectPerson={handleSelectPerson}
          onSelectPlace={handleShowPlaceOnMap}
          onOpenArchiveTab={() => setView('archive')}
        />
      )}

      {lightboxState && (
        <MediaLightbox
          items={lightboxState.items}
          index={lightboxState.index}
          dataset={activeDataset}
          locale={locale}
          onClose={() => setLightboxState(null)}
          onNavigate={(index) => setLightboxState((prev) => (prev ? { ...prev, index } : null))}
          onSelectPerson={handleSelectPerson}
        />
      )}
    </div>
  );
}
