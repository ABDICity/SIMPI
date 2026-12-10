import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  Crosshair,
  Layers,
  Maximize2,
  Navigation,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CemeteryPlot, CurrencyCode, PlotStatus } from '../types/simpi';
import { formatCurrency } from '../utils/formatters';
import { PlotNavigationRoute } from '../utils/plotNavigation';

interface LeafletPlotMapProps {
  plots: CemeteryPlot[];
  allPlots: CemeteryPlot[];
  selectedPlot: CemeteryPlot | null;
  currency: CurrencyCode;
  activeRoute?: PlotNavigationRoute | null;
  onClearRoute?: () => void;
  onSelectPlot: (plot: CemeteryPlot) => void;
}

type BaseMapLayer = 'osm' | 'satellite' | 'schematic';

const STATUS_STYLE: Record<
  PlotStatus,
  { label: string; fill: string; stroke: string }
> = {
  [PlotStatus.AVAILABLE]: {
    label: 'Tersedia',
    fill: '#10b981',
    stroke: '#047857',
  },
  [PlotStatus.RESERVED]: {
    label: 'Dipesan',
    fill: '#f59e0b',
    stroke: '#b45309',
  },
  [PlotStatus.OCCUPIED]: {
    label: 'Terisi',
    fill: '#64748b',
    stroke: '#334155',
  },
  [PlotStatus.MAINTENANCE]: {
    label: 'Perawatan',
    fill: '#f43f5e',
    stroke: '#be123c',
  },
};

function createPopupElement(plot: CemeteryPlot, currency: CurrencyCode): HTMLElement {
  const container = document.createElement('div');
  container.style.minWidth = '200px';
  container.style.fontFamily = 'var(--font-sans), system-ui, sans-serif';
  container.style.fontSize = '12px';
  container.style.lineHeight = '1.45';
  container.style.color = '#0f172a';

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.gap = '8px';
  header.style.marginBottom = '4px';

  const title = document.createElement('strong');
  title.textContent = `Kavling ${plot.code}`;
  title.style.fontSize = '13px';

  const status = document.createElement('span');
  status.textContent = STATUS_STYLE[plot.status].label;
  status.style.fontWeight = '600';
  status.style.color = STATUS_STYLE[plot.status].stroke;

  header.appendChild(title);
  header.appendChild(status);
  container.appendChild(header);

  const zoneEl = document.createElement('div');
  zoneEl.textContent = plot.zone;
  zoneEl.style.color = '#475569';
  zoneEl.style.fontSize = '11px';
  zoneEl.style.marginBottom = '6px';
  container.appendChild(zoneEl);

  const coordsEl = document.createElement('div');
  coordsEl.textContent = `GPS: ${plot.lat}, ${plot.lng} · Kiblat ${plot.qiblaBearing}°`;
  coordsEl.style.fontFamily = 'var(--font-mono), monospace';
  coordsEl.style.fontSize = '10px';
  coordsEl.style.color = '#334155';
  container.appendChild(coordsEl);

  const priceEl = document.createElement('div');
  priceEl.textContent = `Retribusi: ${formatCurrency(plot.priceIdr, currency)} (${plot.sizeMeters})`;
  priceEl.style.fontSize = '11px';
  priceEl.style.fontWeight = '600';
  priceEl.style.color = '#047857';
  priceEl.style.marginTop = '4px';
  container.appendChild(priceEl);

  if (plot.deceasedName) {
    const occEl = document.createElement('div');
    occEl.textContent = `Tercatat: ${plot.deceasedName}`;
    occEl.style.marginTop = '6px';
    occEl.style.paddingTop = '6px';
    occEl.style.borderTop = '1px solid #e2e8f0';
    occEl.style.fontSize = '11px';
    occEl.style.fontWeight = '500';
    container.appendChild(occEl);
  }

  return container;
}

function createSchematicGridLayer(): L.GridLayer {
  const GridLayerClass = L.GridLayer.extend({
    createTile(coords: L.Coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, size.x, size.y);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1;
        const step = 32;
        for (let x = 0; x <= size.x; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, size.y);
          ctx.stroke();
        }
        for (let y = 0; y <= size.y; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size.x, y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
        ctx.font = '10px monospace';
        ctx.fillText(`${coords.z}/${coords.x}/${coords.y}`, 8, 16);
      }
      return tile;
    },
  });
  return new (GridLayerClass as unknown as { new (): L.GridLayer })();
}

export const LeafletPlotMap: React.FC<LeafletPlotMapProps> = ({
  plots,
  allPlots,
  selectedPlot,
  currency,
  activeRoute,
  onClearRoute,
  onSelectPlot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.Layer | null>(null);
  const vectorGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const rectByPlotIdRef = useRef<Map<string, L.Rectangle>>(new Map());

  const [baseLayer, setBaseLayer] = useState<BaseMapLayer>('osm');
  const [showQiblaVector, setShowQiblaVector] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(18);
  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;

  // Initialize Leaflet instance once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-6.28505, 106.8253],
      zoom: 18,
      minZoom: 15,
      maxZoom: 21,
      zoomControl: false,
      attributionControl: true,
    });

    const vectorGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    vectorGroupRef.current = vectorGroup;
    routeGroupRef.current = routeGroup;

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(containerRef.current);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      vectorGroupRef.current = null;
      routeGroupRef.current = null;
      baseLayerRef.current = null;
    };
  }, []);

  // Switch Base Layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }

    let nextLayer: L.Layer;
    if (baseLayer === 'osm') {
      nextLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxNativeZoom: 19,
        maxZoom: 21,
        attribution: '&copy; OpenStreetMap contributors',
      });
    } else if (baseLayer === 'satellite') {
      nextLayer = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxNativeZoom: 19,
          maxZoom: 21,
          attribution: '&copy; Esri World Imagery',
        }
      );
    } else {
      nextLayer = createSchematicGridLayer();
    }

    nextLayer.addTo(map);
    if ('bringToBack' in nextLayer && typeof (nextLayer as L.TileLayer).bringToBack === 'function') {
      (nextLayer as L.TileLayer).bringToBack();
    }
    baseLayerRef.current = nextLayer;
  }, [baseLayer]);

  // Render Zone boundaries, Qibla vector, and Plot rectangles
  useEffect(() => {
    const map = mapRef.current;
    const group = vectorGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    rectByPlotIdRef.current.clear();

    // 1. Zone Bounding Envelopes
    const zoneNames = Array.from(new Set(allPlots.map((p) => p.zone)));
    zoneNames.forEach((zoneName) => {
      const zPlots = allPlots.filter((p) => p.zone === zoneName);
      if (zPlots.length === 0) return;

      const lats = zPlots.map((p) => p.lat);
      const lngs = zPlots.map((p) => p.lng);
      const south = Math.min(...lats) - 0.00008;
      const north = Math.max(...lats) + 0.00008;
      const west = Math.min(...lngs) - 0.00009;
      const east = Math.max(...lngs) + 0.00009;

      const zoneBox = L.rectangle(
        [
          [south, west],
          [north, east],
        ],
        {
          color: baseLayer === 'satellite' ? '#e2e8f0' : '#475569',
          weight: 1.25,
          dashArray: '5 4',
          fillColor: '#0f172a',
          fillOpacity: baseLayer === 'satellite' ? 0.14 : 0.04,
          interactive: false,
        }
      );
      zoneBox.bindTooltip(zoneName, {
        permanent: true,
        direction: 'top',
        offset: [0, -2],
        className: 'simpi-zone-label',
      });
      zoneBox.addTo(group);
    });

    // 2. Masjid Al-Ikhlas & Pos GIS Reference Landmark
    const masjidMarker = L.circleMarker([-6.28412, 106.82438], {
      radius: 7,
      color: '#064e3b',
      weight: 2,
      fillColor: '#10b981',
      fillOpacity: 0.9,
    });
    masjidMarker.bindTooltip('Masjid Al-Ikhlas & Pos GIS', {
      permanent: true,
      direction: 'left',
      offset: [-8, 0],
      className: 'simpi-zone-label',
    });
    masjidMarker.addTo(group);

    // 3. Qibla Orientation Vector (295.14 deg WNW)
    if (showQiblaVector) {
      const originLat = -6.28555;
      const originLng = 106.82605;
      const bearingRad = (295.14 * Math.PI) / 180;
      const length = 0.00175;
      const endLat = originLat + Math.cos(bearingRad) * length;
      const endLng = originLng + Math.sin(bearingRad) * length;

      const qiblaLine = L.polyline(
        [
          [originLat, originLng],
          [endLat, endLng],
        ],
        {
          color: '#047857',
          weight: 2.5,
          dashArray: '7 5',
          interactive: false,
        }
      );
      qiblaLine.addTo(group);

      const qiblaHead = L.circleMarker([endLat, endLng], {
        radius: 5,
        color: '#ffffff',
        weight: 2,
        fillColor: '#047857',
        fillOpacity: 1,
        interactive: false,
      });
      qiblaHead.bindTooltip('Arah Kiblat 295.14° WNW', {
        permanent: true,
        direction: 'top',
        offset: [0, -6],
        className: 'simpi-qibla-label',
      });
      qiblaHead.addTo(group);
    }

    // 4. Individual Plot Parcels
    plots.forEach((plot) => {
      const style = STATUS_STYLE[plot.status];
      const isSelected = selectedPlot?.id === plot.id;
      const bounds: L.LatLngBoundsExpression = [
        [plot.lat - 0.000042, plot.lng - 0.00005],
        [plot.lat + 0.000042, plot.lng + 0.00005],
      ];

      const rect = L.rectangle(bounds, {
        color: isSelected
          ? baseLayer === 'satellite'
            ? '#34d399'
            : '#064e3b'
          : style.stroke,
        weight: isSelected ? 3 : 1.5,
        fillColor: style.fill,
        fillOpacity: isSelected ? 0.72 : 0.42,
      });

      if (zoomLevel >= 18 || isSelected) {
        rect.bindTooltip(plot.code, {
          permanent: true,
          direction: 'center',
          className: 'simpi-plot-code',
        });
      }

      rect.bindPopup(() => createPopupElement(plot, currency), {
        maxWidth: 260,
      });

      rect.on('click', () => {
        onSelectPlotRef.current(plot);
      });

      rect.addTo(group);
      rectByPlotIdRef.current.set(plot.id, rect);
    });
  }, [plots, allPlots, selectedPlot, currency, baseLayer, showQiblaVector, zoomLevel]);

  // Render active shortest-path pedestrian route when present
  useEffect(() => {
    const map = mapRef.current;
    const routeGroup = routeGroupRef.current;
    if (!map || !routeGroup) return;

    routeGroup.clearLayers();
    if (!activeRoute || activeRoute.waypoints.length < 2) return;

    // White high-contrast casing underneath dashed sky-blue walkway route
    L.polyline(activeRoute.waypoints, {
      color: '#ffffff',
      weight: 6.5,
      opacity: 0.9,
      interactive: false,
    }).addTo(routeGroup);

    const routeLine = L.polyline(activeRoute.waypoints, {
      color: '#0284c7',
      weight: 3.5,
      dashArray: '8 6',
      opacity: 1,
      interactive: false,
    });
    routeLine.addTo(routeGroup);

    const startPoint = activeRoute.waypoints[0];
    const originMarker = L.circleMarker(startPoint, {
      radius: 7,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#0284c7',
      fillOpacity: 1,
    });
    originMarker.bindTooltip(`Mulai: ${activeRoute.originLabel}`, {
      permanent: true,
      direction: 'top',
      offset: [0, -8],
      className: 'simpi-qibla-label',
    });
    originMarker.addTo(routeGroup);

    const routeBounds = L.latLngBounds(activeRoute.waypoints);
    map.fitBounds(routeBounds.pad(0.22), { animate: true, maxZoom: 19 });
  }, [activeRoute]);

  // Fit bounds on initial mount or when filtered plot list narrows significantly
  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map) return;
    const source = plots.length > 0 ? plots : allPlots;
    if (source.length === 0) return;
    const bounds = L.latLngBounds(source.map((p) => [p.lat, p.lng] as [number, number]));
    map.fitBounds(bounds.pad(0.18), { animate: true, maxZoom: 19 });
  };

  const handleFocusSelected = () => {
    const map = mapRef.current;
    if (!map || !selectedPlot) return;
    map.flyTo([selectedPlot.lat, selectedPlot.lng], Math.max(map.getZoom(), 19), {
      duration: 0.45,
    });
    const rect = rectByPlotIdRef.current.get(selectedPlot.id);
    if (rect) {
      rect.openPopup();
    }
  };

  // Auto-pan smoothly when selectedPlot changes externally (e.g., from search/grid)
  const prevSelectedIdRef = useRef<string | null>(selectedPlot?.id ?? null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlot) return;
    if (prevSelectedIdRef.current !== selectedPlot.id) {
      prevSelectedIdRef.current = selectedPlot.id;
      map.panTo([selectedPlot.lat, selectedPlot.lng], { animate: true });
    }
  }, [selectedPlot]);

  // Fit bounds when filtered plot set changes (e.g., zone dropdown or search query)
  const plotSignature = plots.map((p) => p.id).join(',');
  const prevSignatureRef = useRef<string>(plotSignature);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || plots.length === 0) return;
    if (prevSignatureRef.current !== plotSignature) {
      prevSignatureRef.current = plotSignature;
      const bounds = L.latLngBounds(plots.map((p) => [p.lat, p.lng] as [number, number]));
      map.fitBounds(bounds.pad(0.22), { animate: true, maxZoom: 19 });
    }
  }, [plotSignature, plots]);

  return (
    <div className="space-y-0">
      {/* Leaflet Map Toolbar */}
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => setShowQiblaVector((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showQiblaVector
                ? 'border-emerald-600/40 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Garis Kiblat 295.14°</span>
          </button>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <Layers className="h-3.5 w-3.5 text-slate-400 ml-1.5 mr-0.5 shrink-0" />
            {(
              [
                { id: 'osm', label: 'Peta Jalan' },
                { id: 'satellite', label: 'Satelit' },
                { id: 'schematic', label: 'Vektor GIS' },
              ] as const
            ).map((layer) => (
              <button
                key={layer.id}
                type="button"
                onClick={() => setBaseLayer(layer.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  baseLayer === layer.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {layer.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedPlot && (
            <button
              type="button"
              onClick={handleFocusSelected}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>Fokus {selectedPlot.code}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Perkecil peta"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono text-xs tabular-nums px-1.5 text-slate-600 dark:text-slate-300">
            Z{zoomLevel}
          </span>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Perbesar peta"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleFitAll}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Pusatkan semua zona"
            title="Pusatkan Semua Zona"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Active Shortest-Path Navigation Banner */}
      {activeRoute && (
        <div className="px-5 py-2.5 bg-sky-50/90 dark:bg-sky-950/50 border-b border-sky-200 dark:border-sky-900/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-sky-900 dark:text-sky-200">
            <Navigation className="h-4 w-4 text-sky-700 dark:text-sky-400 shrink-0" />
            <span className="font-semibold">
              Rute Terpendek → Kavling {activeRoute.targetPlot.code}
            </span>
            <span className="text-sky-700 dark:text-sky-300">
              dari {activeRoute.originLabel} ·{' '}
              <strong className="font-mono tabular-nums">{activeRoute.distanceMeters} m</strong>{' '}
              (±{activeRoute.estimatedMinutes} menit jalan kaki · {activeRoute.compassDirection})
            </span>
          </div>
          {onClearRoute && (
            <button
              type="button"
              onClick={onClearRoute}
              className="h-7 px-2.5 rounded-md border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 text-[11px] font-semibold text-sky-800 dark:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Hapus Rute</span>
            </button>
          )}
        </div>
      )}

      {/* Isolated Stacking Context so Leaflet panes never bleed over modals */}
      <div className="relative isolate z-0 w-full h-[460px] bg-slate-100 dark:bg-slate-950">
        <div ref={containerRef} className="w-full h-full" />
      </div>
    </div>
  );
};
