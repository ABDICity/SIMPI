import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  MapPin,
  Navigation,
  Printer,
  QrCode,
  Route,
  Smartphone,
  X,
} from 'lucide-react';
import { CemeteryPlot, PlotStatus } from '../types/simpi';
import {
  CEMETERY_ORIGINS,
  computeShortestPlotRoute,
  PlotNavigationRoute,
  RouteOriginOption,
} from '../utils/plotNavigation';
import {
  downloadBatchPlotQrLabelsPdf,
  downloadSinglePlotQrLabelPdf,
  generatePlotQrDataUrl,
} from '../utils/plotQrLabelsPdf';

interface PlotQrLabelModalProps {
  open: boolean;
  onClose: () => void;
  plot: CemeteryPlot | null;
  batchPlots: CemeteryPlot[];
  batchScopeLabel: string;
  initialMode?: 'label' | 'pilgrim';
  onShowRouteOnMap: (route: PlotNavigationRoute) => void;
  onExported?: (payload: {
    module: string;
    format: 'PDF';
    reportId: string;
    recordCount: number;
    filters: string;
  }) => void;
}

export const PlotQrLabelModal: React.FC<PlotQrLabelModalProps> = ({
  open,
  onClose,
  plot,
  batchPlots,
  batchScopeLabel,
  initialMode = 'label',
  onShowRouteOnMap,
  onExported,
}) => {
  const [mode, setMode] = useState<'label' | 'pilgrim'>(initialMode);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [scanUrl, setScanUrl] = useState<string>('');
  const [includeDeceasedName, setIncludeDeceasedName] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloadingSingle, setDownloadingSingle] = useState(false);
  const [downloadingBatch, setDownloadingBatch] = useState(false);

  // Shortest-Path Pilgrim Navigation State
  const [selectedOriginId, setSelectedOriginId] =
    useState<RouteOriginOption['id']>('masjid');
  const [gpsOrigin, setGpsOrigin] = useState<RouteOriginOption | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setGpsError(null);
    }
  }, [open, initialMode]);

  useEffect(() => {
    let active = true;
    if (!open || !plot) return;
    generatePlotQrDataUrl(plot.code).then((res) => {
      if (active) {
        setQrDataUrl(res.qrDataUrl);
        setScanUrl(res.scanUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [open, plot]);

  const activeOrigin: RouteOriginOption = useMemo(() => {
    if (selectedOriginId === 'gps' && gpsOrigin) {
      return gpsOrigin;
    }
    return (
      CEMETERY_ORIGINS.find((o) => o.id === selectedOriginId) || CEMETERY_ORIGINS[0]
    );
  }, [selectedOriginId, gpsOrigin]);

  const activeRoute: PlotNavigationRoute | null = useMemo(() => {
    if (!plot) return null;
    return computeShortestPlotRoute({
      origin: activeOrigin,
      targetPlot: plot,
    });
  }, [activeOrigin, plot]);

  if (!open) return null;

  const handleCopyUrl = async () => {
    if (!scanUrl) return;
    try {
      await navigator.clipboard.writeText(scanUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleUseDeviceGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Browser ini tidak mendukung akses GPS lokasi perangkat.');
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsOrigin({
          id: 'gps',
          label: 'Lokasi GPS Smartphone Anda',
          shortLabel: 'GPS Anda',
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setSelectedOriginId('gps');
        setGpsLoading(false);
      },
      () => {
        setGpsError(
          'Izin lokasi GPS tidak aktif atau tidak tersedia. Gunakan titik gerbang di bawah.'
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleDownloadSingle = async () => {
    if (!plot) return;
    setDownloadingSingle(true);
    try {
      const { metadata } = await downloadSinglePlotQrLabelPdf({
        plot,
        includeDeceasedName,
      });
      onExported?.({
        module: 'Label QR Fisik Kavling',
        format: 'PDF',
        reportId: metadata.reportId,
        recordCount: 1,
        filters: `Kavling ${plot.code}`,
      });
    } finally {
      setDownloadingSingle(false);
    }
  };

  const handleDownloadBatch = async () => {
    if (batchPlots.length === 0) return;
    setDownloadingBatch(true);
    try {
      const { metadata } = await downloadBatchPlotQrLabelsPdf({
        plots: batchPlots,
        scopeLabel: batchScopeLabel,
        includeDeceasedName,
      });
      onExported?.({
        module: 'Cetak Massal Label QR Kavling',
        format: 'PDF',
        reportId: metadata.reportId,
        recordCount: batchPlots.length,
        filters: batchScopeLabel,
      });
    } finally {
      setDownloadingBatch(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs no-print">
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {plot
                  ? `Label QR Fisik & Navigasi Peziarah · Kavling ${plot.code}`
                  : 'Kavling Makam Tidak Ditemukan'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Plakat QR Code siap cetak dan pemindaian smartphone untuk rute pejalan kaki terpendek
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup modal QR kavling"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!plot ? (
          <div className="p-6 text-center text-xs text-slate-600 dark:text-slate-400">
            Kode kavling makam dari pemindaian QR tidak ditemukan dalam database GIS SIMPI.
          </div>
        ) : (
          <>
            {/* Mode Switcher Tabs */}
            <div className="px-5 pt-3.5 pb-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMode('label')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'label'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Label QR Fisik (Cetak PDF)</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('pilgrim')}
                className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'pilgrim'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Tampilan Peziarah &amp; Jalur Terpendek</span>
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
              {mode === 'label' ? (
                <>
                  {/* Physical Plaque Preview */}
                  <div className="rounded-xl border-2 border-emerald-800/30 dark:border-emerald-700/40 overflow-hidden bg-slate-50/70 dark:bg-slate-950/40">
                    <div className="bg-emerald-800 text-white px-4 py-3 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-semibold tracking-wider text-amber-200">
                          SIMPI · PENANDA FISIK KAVLING MAKAM
                        </p>
                        <h4 className="font-display text-lg font-bold">
                          KAVLING {plot.code}
                        </h4>
                      </div>
                      <span className="text-xs font-medium text-emerald-100">{plot.zone}</span>
                    </div>

                    <div className="p-4 flex flex-col sm:flex-row items-center gap-4">
                      <div className="p-2.5 rounded-xl bg-white border border-slate-200 dark:border-slate-700 shrink-0 text-center space-y-1">
                        {qrDataUrl ? (
                          <img
                            src={qrDataUrl}
                            alt={`QR Kavling ${plot.code}`}
                            className="h-36 w-36 object-contain"
                          />
                        ) : (
                          <div className="h-36 w-36 flex items-center justify-center">
                            <QrCode className="h-10 w-10 text-slate-400 animate-pulse" />
                          </div>
                        )}
                        <p className="text-[10px] font-bold text-emerald-800">
                          PINDAI QR ZIARAH
                        </p>
                      </div>

                      <div className="flex-1 min-w-0 space-y-2.5 text-xs">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Identitas Makam
                          </p>
                          <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {includeDeceasedName && plot.deceasedName
                              ? plot.deceasedName
                              : `Kavling ${plot.code} (${
                                  plot.status === PlotStatus.AVAILABLE
                                    ? 'Tersedia'
                                    : plot.status === PlotStatus.RESERVED
                                      ? 'Dipesan'
                                      : 'Terisi'
                                })`}
                          </p>
                          {includeDeceasedName && plot.burialDate && (
                            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Tanggal Pemakaman: {plot.burialDate}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px]">
                          <div>
                            <span className="text-slate-500 dark:text-slate-400 block">
                              Koordinat GPS
                            </span>
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                              {plot.lat}, {plot.lng}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 dark:text-slate-400 block">
                              Arah Kiblat
                            </span>
                            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {plot.qiblaBearing}° WNW
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {scanUrl}
                          </span>
                          <button
                            type="button"
                            onClick={handleCopyUrl}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                          >
                            {copied ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copied ? 'Tersalin' : 'Salin URL'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Print Options */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeDeceasedName}
                        onChange={(e) => setIncludeDeceasedName(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span>Cantumkan nama almarhum &amp; tanggal makam di plakat fisik</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => setMode('pilgrim')}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>Simulasi Pindai Peziarah →</span>
                    </button>
                  </div>

                  {/* Single vs Batch Print Actions */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={downloadingSingle}
                      onClick={handleDownloadSingle}
                      className="h-10 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                      <span>
                        {downloadingSingle
                          ? 'Menyusun Plakat PDF...'
                          : `Unduh Plakat PDF (${plot.code})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={downloadingBatch || batchPlots.length === 0}
                      onClick={handleDownloadBatch}
                      className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                    >
                      <Printer className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                      <span>
                        {downloadingBatch
                          ? 'Menyusun Lembar A4...'
                          : `Cetak Massal (${batchPlots.length} Kavling A4)`}
                      </span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Mode B: Pilgrim Scan Landing & Shortest-Path Navigation */}
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                          Informasi Ziarah Kavling {plot.code}
                        </p>
                        <h4 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                          {plot.deceasedName || `Kavling ${plot.code} (Belum Terisi)`}
                        </h4>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          {plot.zone} · Baris ke-{plot.row}, Kolom {plot.col}
                          {plot.burialDate ? ` · Dimakamkan ${plot.burialDate}` : ''}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                        <Compass className="h-3.5 w-3.5" />
                        Kiblat {plot.qiblaBearing}° WNW
                      </span>
                    </div>

                    <p className="text-[11px] italic text-slate-600 dark:text-slate-400 pt-2 border-t border-emerald-200/70 dark:border-emerald-900/50">
                      “Assalamu’alaikum ahlad-diyar minal mu’minina wal muslimin, wa inna insya-Allahu bikum lahiqun...”
                    </p>
                  </div>

                  {/* Origin Picker + Live GPS */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Pilih Titik Awal Peziarah untuk Hitung Jalur Terpendek
                      </label>
                      <button
                        type="button"
                        disabled={gpsLoading}
                        onClick={handleUseDeviceGps}
                        className="h-7 px-2.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        <span>
                          {gpsLoading ? 'Mendeteksi GPS...' : 'Gunakan GPS Smartphone'}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {CEMETERY_ORIGINS.map((origin) => (
                        <button
                          key={origin.id}
                          type="button"
                          onClick={() => setSelectedOriginId(origin.id)}
                          className={`p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                            selectedOriginId === origin.id
                              ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
                            <span className="truncate">{origin.shortLabel}</span>
                          </div>
                        </button>
                      ))}
                    </div>

                    {gpsOrigin && selectedOriginId === 'gps' && (
                      <p className="text-[11px] font-mono text-sky-700 dark:text-sky-400">
                        Titik awal GPS aktif: {gpsOrigin.lat}, {gpsOrigin.lng}
                      </p>
                    )}
                    {gpsError && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">{gpsError}</p>
                    )}
                  </div>

                  {/* Shortest-Path Summary + Step-by-step */}
                  {activeRoute && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900">
                      <div className="grid grid-cols-3 gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">
                            Jarak Terpendek
                          </span>
                          <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {activeRoute.distanceMeters} m
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">
                            Estimasi Jalan Kaki
                          </span>
                          <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {activeRoute.estimatedMinutes} menit
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">
                            Arah Kompas
                          </span>
                          <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {activeRoute.compassDirection} ({activeRoute.compassBearingDeg}°)
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                          <Route className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
                          <span>Panduan Jalur Pejalan Kaki Terpendek</span>
                        </p>
                        <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                          {activeRoute.steps.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                {idx + 1}.
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      <div className="pt-2 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onShowRouteOnMap(activeRoute);
                            onClose();
                          }}
                          className="flex-1 h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <Navigation className="h-3.5 w-3.5" />
                          <span>Tampilkan Rute di Peta GIS</span>
                        </button>

                        <a
                          href={activeRoute.externalMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>Google Maps</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        )}

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
