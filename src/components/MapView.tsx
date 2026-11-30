import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  Compass,
  Download,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
  Square,
} from 'lucide-react';
import type { AtlasDataset, GeoCoord, Locale } from '../types/genealogy';
import { getDisplayName } from '../lib/dates';
import { getTranslations, pluralize } from '../lib/i18n';
import {
  buildMigrationSegments,
  extractPlaces,
  geocodePlaceNominatim,
  loadStoredGeocache,
  normalizePlaceKey,
  saveStoredGeocache,
  type AggregatedPlace,
} from '../lib/places';

interface MapViewProps {
  dataset: AtlasDataset;
  locale: Locale;
  darkMode: boolean;
  selectedPersonId: string | null;
  focusPlaceName: string | null;
  onSelectPerson: (personId: string) => void;
  onClearFocusPlace: () => void;
}

function makeCurvedArcPoints(from: [number, number], to: [number, number], segments = 24): [number, number][] {
  const [lat1, lon1] = from;
  const [lat2, lon2] = to;
  const midLat = (lat1 + lat2) / 2;
  const midLon = (lon1 + lon2) / 2;
  const dx = lon2 - lon1;
  const dy = lat2 - lat1;
  const dist = Math.hypot(dx, dy);
  const offset = Math.min(4.5, dist * 0.18);
  const ctrlLat = midLat + (dx / Math.max(0.001, dist)) * offset * 0.6;
  const ctrlLon = midLon - (dy / Math.max(0.001, dist)) * offset * 0.4;

  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const inv = 1 - t;
    const lat = inv * inv * lat1 + 2 * inv * t * ctrlLat + t * t * lat2;
    const lon = inv * inv * lon1 + 2 * inv * t * ctrlLon + t * t * lon2;
    pts.push([lat, lon]);
  }
  return pts;
}

export function MapView({
  dataset,
  locale,
  darkMode,
  selectedPersonId,
  focusPlaceName,
  onSelectPerson,
  onClearFocusPlace,
}: MapViewProps) {
  const t = getTranslations(locale);
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const geocodeAbortRef = useRef<AbortController | null>(null);

  const [geoCache, setGeoCache] = useState<Record<string, GeoCoord>>(() => loadStoredGeocache());
  const [selectedPlaceKey, setSelectedPlaceKey] = useState<string | null>(null);
  const [showMigrations, setShowMigrations] = useState(true);
  const [migrationScope, setMigrationScope] = useState<'all' | 'selected'>('all');
  const [yearCeiling, setYearCeiling] = useState<number>(new Date().getFullYear());
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [geocodeProgress, setGeocodeProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [manualEditKey, setManualEditKey] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');

  const allPlaces = useMemo(() => extractPlaces(dataset, geoCache), [dataset, geoCache]);

  const yearBounds = useMemo(() => {
    const years = allPlaces
      .flatMap((p) => [p.yearMin, p.yearMax])
      .filter((y): y is number => y !== null);
    if (years.length === 0) return { min: 1800, max: new Date().getFullYear() };
    return { min: Math.min(...years), max: Math.max(...years) };
  }, [allPlaces]);

  useEffect(() => {
    setYearCeiling(yearBounds.max);
  }, [yearBounds.max, dataset.originLabel]);

  const mappedPlaces = useMemo(
    () =>
      allPlaces.filter(
        (p) => p.coord !== null && (p.yearMin === null || p.yearMin <= yearCeiling),
      ),
    [allPlaces, yearCeiling],
  );

  const unmappedPlaces = useMemo(
    () => allPlaces.filter((p) => p.coord === null),
    [allPlaces],
  );

  const migrationSegments = useMemo(() => {
    if (!showMigrations) return [];
    const segs = buildMigrationSegments(
      dataset,
      allPlaces,
      migrationScope === 'selected' ? selectedPersonId : null,
    );
    return segs.filter((s) => s.fromYear === null || s.fromYear <= yearCeiling);
  }, [allPlaces, dataset, migrationScope, selectedPersonId, showMigrations, yearCeiling]);

  const selectedPlace: AggregatedPlace | null = useMemo(
    () => allPlaces.find((p) => p.key === selectedPlaceKey) || null,
    [allPlaces, selectedPlaceKey],
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [56.5, 28.0],
      zoom: 5,
      zoomControl: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    overlayGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  // Mount OpenStreetMap basemap tiles (zero API key; dark/light styling handled via CSS)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || tileLayerRef.current) return;
    tileLayerRef.current = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
  }, []);

  // Render markers & curved migration arcs
  useEffect(() => {
    const map = mapRef.current;
    const group = overlayGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    // Migration arcs first (under markers)
    for (const seg of migrationSegments) {
      const pts = makeCurvedArcPoints(seg.from, seg.to);
      const isSelectedPerson = seg.personId === selectedPersonId;
      const line = L.polyline(pts, {
        color: isSelectedPerson ? '#c84b31' : darkMode ? '#e0836c' : '#8e3b2e',
        weight: isSelectedPerson ? 3 : 1.75,
        opacity: isSelectedPerson ? 0.92 : 0.45,
        dashArray: isSelectedPerson ? undefined : '5 5',
      });
      line.bindTooltip(`${seg.personName}: ${seg.label}`, { sticky: true });
      line.addTo(group);
    }

    // Place markers
    for (const pl of mappedPlaces) {
      if (!pl.coord) continue;
      const isSel = pl.key === selectedPlaceKey;
      const hasSelectedPerson = Boolean(selectedPersonId && pl.personIds.includes(selectedPersonId));
      const radius = Math.min(20, 7 + Math.sqrt(pl.events.length) * 3.2);

      const marker = L.circleMarker([pl.coord.lat, pl.coord.lon], {
        radius: isSel ? radius + 3 : radius,
        fillColor: isSel || hasSelectedPerson ? '#c84b31' : darkMode ? '#e0836c' : '#8e3b2e',
        color: darkMode ? '#141210' : '#fffdf9',
        weight: isSel ? 3 : 2,
        fillOpacity: pl.coord.accuracy === 'approx' ? 0.65 : 0.9,
      });

      marker.bindTooltip(
        `<div style="font-weight:600">${pl.label}</div><div style="font-size:11px;opacity:.75">${pluralize(pl.personIds.length, locale, ['персона', 'персоны', 'персон'], ['person', 'people'])} · ${pluralize(pl.events.length, locale, ['событие', 'события', 'событий'], ['event', 'events'])}</div>`,
        { direction: 'top', offset: [0, -6] },
      );

      marker.on('click', () => {
        setSelectedPlaceKey(pl.key);
      });
      marker.addTo(group);
    }
  }, [mappedPlaces, migrationSegments, selectedPlaceKey, selectedPersonId, darkMode, t]);

  // Fit map bounds on dataset change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mappedPlaces.length === 0) return;
    const pts = mappedPlaces
      .filter((p) => p.coord)
      .map((p) => [p.coord!.lat, p.coord!.lon] as [number, number]);
    if (pts.length === 1) {
      map.setView(pts[0], 8);
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [56, 56], maxZoom: 10 });
    }
  }, [dataset.originLabel, mappedPlaces.length > 0]);

  // Respond to external focusPlaceName click from inspector/timeline
  useEffect(() => {
    if (!focusPlaceName) return;
    const key = normalizePlaceKey(focusPlaceName);
    const match = allPlaces.find((p) => p.key === key || p.label.toLowerCase().includes(key));
    if (match) {
      setSelectedPlaceKey(match.key);
      if (match.coord && mapRef.current) {
        mapRef.current.flyTo([match.coord.lat, match.coord.lon], 9, { duration: 0.7 });
      }
    }
    onClearFocusPlace();
  }, [focusPlaceName, allPlaces, onClearFocusPlace]);

  const startGeocoding = async () => {
    if (isGeocoding || unmappedPlaces.length === 0) return;
    const ctrl = new AbortController();
    geocodeAbortRef.current = ctrl;
    setIsGeocoding(true);

    const nextCache = { ...geoCache };
    for (let i = 0; i < unmappedPlaces.length; i++) {
      if (ctrl.signal.aborted) break;
      const pl = unmappedPlaces[i];
      setGeocodeProgress({ done: i, total: unmappedPlaces.length, current: pl.label });
      const coord = await geocodePlaceNominatim(pl.label, ctrl.signal);
      if (coord) {
        nextCache[pl.key] = coord;
        setGeoCache({ ...nextCache });
        saveStoredGeocache(nextCache);
      }
      if (i < unmappedPlaces.length - 1 && !ctrl.signal.aborted) {
        await new Promise((r) => setTimeout(r, 1100));
      }
    }

    setIsGeocoding(false);
    setGeocodeProgress(null);
    geocodeAbortRef.current = null;
  };

  const stopGeocoding = () => {
    geocodeAbortRef.current?.abort();
    setIsGeocoding(false);
    setGeocodeProgress(null);
  };

  const saveManualCoord = (placeKey: string) => {
    const parts = manualInput.split(/[,\s]+/).map((s) => Number(s.trim()));
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      const next = {
        ...geoCache,
        [placeKey]: { lat: parts[0], lon: parts[1], accuracy: 'manual' as const },
      };
      setGeoCache(next);
      saveStoredGeocache(next);
      setManualEditKey(null);
      setManualInput('');
      mapRef.current?.flyTo([parts[0], parts[1]], 9, { duration: 0.6 });
    }
  };

  const downloadGeocache = () => {
    const merged: Record<string, GeoCoord> = { ...(dataset.geoOverrides || {}), ...geoCache };
    for (const pl of allPlaces) {
      if (pl.coord) merged[pl.key] = pl.coord;
    }
    const blob = new Blob([JSON.stringify(merged, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'geocache.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative w-full h-full flex flex-col md:flex-row overflow-hidden bg-[var(--bg)]">
      {/* Left sidebar: places directory & geocoding */}
      <aside className="w-full md:w-[330px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--border)] bg-[var(--surface)] flex flex-col max-h-[38vh] md:max-h-full z-10">
        <div className="p-4 border-b border-[var(--border)] space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-medium">
              <span className="px-2 py-0.5 rounded-full bg-[var(--fact-bg)] text-[var(--fact)]">
                {t.map.mappedPlaces}: {mappedPlaces.length}
              </span>
              {unmappedPlaces.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--hypothesis-bg)] text-[var(--hypothesis)]">
                  {t.map.unmappedPlaces}: {unmappedPlaces.length}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={downloadGeocache}
              className="p-1.5 rounded-lg hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] cursor-pointer transition"
              title={t.actions.exportCoords}
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Geocode CTA when unmapped places exist */}
          {unmappedPlaces.length > 0 && (
            <div>
              {isGeocoding ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[var(--accent)] truncate">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      {geocodeProgress ? `${geocodeProgress.done + 1}/${geocodeProgress.total}: ${geocodeProgress.current}` : t.map.geocodingProgress}
                    </span>
                    <button
                      type="button"
                      onClick={stopGeocoding}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[var(--bg-subtle)] text-[var(--ink)] text-[11px] cursor-pointer shrink-0"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      {t.actions.stopGeocode}
                    </button>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all"
                      style={{
                        width: geocodeProgress
                          ? `${((geocodeProgress.done + 1) / Math.max(1, geocodeProgress.total)) * 100}%`
                          : '10%',
                      }}
                    />
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={startGeocoding}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-92 transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t.actions.geocodeAll} ({unmappedPlaces.length})
                </button>
              )}
            </div>
          )}

          {/* Migration & Year Slider controls */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[var(--ink-secondary)]">
                <input
                  type="checkbox"
                  checked={showMigrations}
                  onChange={(e) => setShowMigrations(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <Compass className="w-3.5 h-3.5" />
                {t.map.migrationPaths}
              </label>
              {showMigrations && selectedPersonId && (
                <select
                  value={migrationScope}
                  onChange={(e) => setMigrationScope(e.target.value as 'all' | 'selected')}
                  className="text-[11px] px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)]"
                >
                  <option value="all">{t.map.allFamily}</option>
                  <option value="selected">{t.map.selectedOnly}</option>
                </select>
              )}
            </div>

            {yearBounds.max > yearBounds.min && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                  <span>{t.map.yearFilter}</span>
                  <span className="font-mono-code font-medium text-[var(--ink)]">
                    {yearBounds.min} – {yearCeiling}
                  </span>
                </div>
                <input
                  type="range"
                  min={yearBounds.min}
                  max={yearBounds.max}
                  value={yearCeiling}
                  onChange={(e) => setYearCeiling(Number(e.target.value))}
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
              </div>
            )}
          </div>
        </div>

        {/* Scrollable body: either Selected Place Detail (docked cleanly!) or Places Directory */}
        {selectedPlace ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            <button
              type="button"
              onClick={() => setSelectedPlaceKey(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t.actions.allPlaces}
            </button>

            <div>
              <h3 className="font-serif-editorial text-lg font-semibold leading-snug">{selectedPlace.label}</h3>
              {selectedPlace.coord && (
                <div className="font-mono-code text-[11px] text-[var(--ink-muted)] mt-0.5">
                  {selectedPlace.coord.lat.toFixed(4)}, {selectedPlace.coord.lon.toFixed(4)}
                  {selectedPlace.coord.accuracy === 'approx' && ` · ${t.map.approximatePin}`}
                </div>
              )}
            </div>

            {selectedPlace.attestedNames.length > 0 && (
              <div className="text-xs space-y-1 pt-2 border-t border-[var(--border)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  {t.map.attestedNames}
                </div>
                <div className="text-[var(--ink-secondary)]">{selectedPlace.attestedNames.join(' → ')}</div>
              </div>
            )}

            {selectedPlace.jurisdictions.length > 0 && (
              <div className="text-xs space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  {t.map.jurisdictions}
                </div>
                <div className="text-[var(--ink-secondary)]">{selectedPlace.jurisdictions.join(' · ')}</div>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
              <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                {t.map.eventsHere} ({selectedPlace.events.length})
              </div>
              <div className="space-y-1.5">
                {selectedPlace.events
                  .slice()
                  .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))
                  .map((ev, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg bg-[var(--bg)]/85 border border-[var(--border)]/60 px-2.5 py-2 text-xs flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wide font-semibold text-[var(--accent)]">
                          {ev.kind === 'event' ? t.categories.other : t.categories[ev.kind] || ev.kind}
                        </span>
                        <div className="text-[var(--ink)] leading-snug mt-0.5">
                          {ev.personIds.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => onSelectPerson(ev.personIds[0])}
                              className="hover:text-[var(--accent)] hover:underline text-left cursor-pointer font-medium"
                            >
                              {ev.label}
                            </button>
                          ) : (
                            ev.label
                          )}
                        </div>
                      </div>
                      {ev.year && (
                        <span className="font-mono-code text-[11px] text-[var(--ink-muted)] shrink-0">
                          {ev.year}
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            </div>

            {selectedPlace.personIds.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-2 border-t border-[var(--border)]">
                {selectedPlace.personIds.map((pid) => {
                  const p = dataset.people[pid];
                  if (!p) return null;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => onSelectPerson(pid)}
                      className="px-2 py-0.5 rounded-full text-[11px] bg-[var(--bg-subtle)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] transition cursor-pointer"
                    >
                      {getDisplayName(p)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]/70">
          {allPlaces.map((pl) => {
            const isSel = pl.key === selectedPlaceKey;
            const isMapped = pl.coord !== null;
            return (
              <div
                key={pl.key}
                className={`px-4 py-2.5 transition ${
                  isSel ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]/60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlaceKey(pl.key);
                    if (pl.coord && mapRef.current) {
                      mapRef.current.flyTo([pl.coord.lat, pl.coord.lon], 9, { duration: 0.65 });
                    }
                  }}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ink)] leading-snug flex items-start gap-1.5">
                      <MapPin
                        className="w-3.5 h-3.5 mt-0.5 shrink-0"
                        style={{ color: isMapped ? 'var(--accent)' : 'var(--ink-muted)' }}
                      />
                      <span>{pl.label}</span>
                    </span>
                    <span className="font-mono-code text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-secondary)] shrink-0">
                      {pl.events.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 pl-5 text-[11px] text-[var(--ink-muted)]">
                    <span>
                      {pl.yearMin ? (pl.yearMax && pl.yearMax !== pl.yearMin ? `${pl.yearMin}–${pl.yearMax}` : pl.yearMin) : '—'}
                    </span>
                    {pl.coord?.accuracy === 'approx' && <span>~ {t.map.approximatePin}</span>}
                  </div>
                </button>

                {!isMapped && (
                  <div className="pl-5 mt-1.5">
                    {manualEditKey === pl.key ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder="59.93, 30.33"
                          className="flex-1 text-[11px] font-mono-code px-2 py-1 rounded border border-[var(--border)] bg-[var(--bg)]"
                        />
                        <button
                          type="button"
                          onClick={() => saveManualCoord(pl.key)}
                          className="px-2 py-1 rounded bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] cursor-pointer"
                        >
                          OK
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setManualEditKey(pl.key);
                          setManualInput('');
                        }}
                        className="text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        + {t.map.setManualCoords}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </aside>

      {/* Main Leaflet Canvas */}
      <div className="relative flex-1 min-h-0">
        <div ref={mapElRef} className="w-full h-full" />

        {/* Empty map helper banner */}
        {mappedPlaces.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-[400] p-6">
            <div className="max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md p-6 text-center shadow-lg pointer-events-auto">
              <Navigation className="w-8 h-8 mx-auto mb-2 text-[var(--accent)]" />
              <h3 className="font-serif-editorial text-lg font-semibold">{t.map.noMappedYet}</h3>
              <p className="text-xs text-[var(--ink-secondary)] mt-1.5 leading-relaxed">{t.map.noMappedHint}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
