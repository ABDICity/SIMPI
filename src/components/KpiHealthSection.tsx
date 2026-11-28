import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import {
  CemeteryPlot,
  CurrencyCode,
  FinancialTransaction,
  FuneralCase,
  KpiTargets,
  NavSection,
  NotificationLog,
} from '../types/simpi';
import { formatCurrency } from '../utils/formatters';
import {
  computeLiveMonthlySeries,
  evaluateKpiHealth,
  KpiHealthSeverity,
} from '../utils/kpiMetrics';

interface KpiHealthSectionProps {
  cases: FuneralCase[];
  plots: CemeteryPlot[];
  transactions: FinancialTransaction[];
  notifications: NotificationLog[];
  currency: CurrencyCode;
  targets: KpiTargets;
  onNavigate: (section: NavSection) => void;
}

type SeverityFilter = 'all' | KpiHealthSeverity;

export const KpiHealthSection: React.FC<KpiHealthSectionProps> = ({
  cases,
  plots,
  transactions,
  notifications,
  currency,
  targets,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<SeverityFilter>('all');

  const healthItems = useMemo(() => {
    const series = computeLiveMonthlySeries(cases, plots, transactions, notifications);
    const current = series[series.length - 1];
    return evaluateKpiHealth(current, targets);
  }, [cases, plots, transactions, notifications, targets]);

  const criticalItems = healthItems.filter((i) => i.severity === 'critical');
  const warningItems = healthItems.filter((i) => i.severity === 'warning');
  const healthyItems = healthItems.filter((i) => i.severity === 'healthy');

  const visibleItems = useMemo(() => {
    if (filter === 'all') return healthItems;
    return healthItems.filter((i) => i.severity === filter);
  }, [healthItems, filter]);

  const overallState: KpiHealthSeverity =
    criticalItems.length > 0 ? 'critical' : warningItems.length > 0 ? 'warning' : 'healthy';

  const formatMetricVal = (val: number, unit: 'Kasus' | '% SLA' | 'Kavling' | 'IDR') => {
    if (unit === 'IDR') return formatCurrency(val, currency);
    if (unit === '% SLA') return `${val.toFixed(1)}%`;
    return `${val} ${unit}`;
  };

  return (
    <section
      aria-labelledby="kpi-health-heading"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
    >
      {/* Header & Severity Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2
              id="kpi-health-heading"
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              KPI Health · Pemantauan Deviasi & Peringatan Otomatis
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>Evaluasi otomatis realisasi bulan berjalan terhadap target KPI</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-rose-700 dark:text-rose-400 font-medium">
              {criticalItems.length} Kritis
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-medium">
              {warningItems.length} Peringatan
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
              {healthyItems.length} Optimal
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start lg:self-auto no-print">
          {(
            [
              { id: 'all', label: `Semua (${healthItems.length})` },
              { id: 'critical', label: `Kritis (${criticalItems.length})` },
              { id: 'warning', label: `Peringatan (${warningItems.length})` },
              { id: 'healthy', label: `Optimal (${healthyItems.length})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === opt.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Automated Color-Coded Deviation Alert Strip */}
      {overallState === 'critical' ? (
        <div
          role="alert"
          className="p-4 rounded-lg border border-rose-300 dark:border-rose-800/80 bg-rose-50/80 dark:bg-rose-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                Peringatan Deviasi Kritis Terdeteksi ({criticalItems.length} Indikator di Bawah Ambang Toleransi)
              </p>
              <p className="text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                {criticalItems.map((c) => c.alertMessage).join(' ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(criticalItems[0].targetSection)}
            className="h-8 px-3.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer no-print"
          >
            <span>Tindak Lanjut: {criticalItems[0].actionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : overallState === 'warning' ? (
        <div
          role="status"
          className="p-4 rounded-lg border border-amber-300 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Peringatan Kinerja Awal ({warningItems.length} Indikator Mendekati Batas Deviasi)
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                {warningItems.map((w) => w.alertMessage).join(' ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(warningItems[0].targetSection)}
            className="h-8 px-3.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer no-print"
          >
            <span>{warningItems[0].actionLabel}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div
          role="status"
          className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/25 flex items-start gap-3"
        >
          <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              Seluruh Indikator KPI Berada dalam Status Optimal
            </p>
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              Tidak ditemukan deviasi negatif terhadap target bulanan. Sistem memantau penurunan performa secara otomatis pada ambang batas peringatan (&lt;0%) dan kritis (&le;-10%).
            </p>
          </div>
        </div>
      )}

      {/* KPI Health Diagnostic List */}
      {visibleItems.length === 0 ? (
        <div className="py-8 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Tidak ada indikator KPI pada kategori filter ini.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Tampilkan Semua Indikator
          </button>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
          {visibleItems.map((item) => {
            const isCritical = item.severity === 'critical';
            const isWarning = item.severity === 'warning';

            const statusColor = isCritical
              ? 'text-rose-700 dark:text-rose-400'
              : isWarning
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400';

            const barColor = isCritical
              ? 'bg-rose-600'
              : isWarning
                ? 'bg-amber-500'
                : 'bg-emerald-600';

            const rowTint = isCritical
              ? 'bg-rose-50/40 dark:bg-rose-950/15'
              : isWarning
                ? 'bg-amber-50/35 dark:bg-amber-950/15'
                : '';

            const statusText = isCritical
              ? 'Kritis (Deviasi Berat)'
              : isWarning
                ? 'Peringatan (Di Bawah Target)'
                : 'Optimal (Memenuhi Target)';

            const progressWidth = Math.max(4, Math.min(100, item.attainmentPct));

            return (
              <div
                key={item.id}
                className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${rowTint}`}
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusColor}`}>
                      {isCritical ? (
                        <AlertOctagon className="h-4 w-4 shrink-0" />
                      ) : isWarning ? (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      )}
                      <span>{statusText}</span>
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {item.category}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.label}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.alertMessage} <span className="text-slate-500 dark:text-slate-400">{item.recommendation}</span>
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    Aturan Ambang: {item.thresholdRule}
                  </p>
                </div>

                {/* Right Quantitative Telemetry & Progress Bar */}
                <div className="lg:w-80 shrink-0 space-y-2">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatMetricVal(item.actual, item.unit)}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      Target: {formatMetricVal(item.target, item.unit)}
                    </span>
                  </div>

                  <div
                    className="relative h-2 w-full rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden"
                    title={`Pencapaian ${item.attainmentPct.toFixed(1)}%`}
                  >
                    <div
                      className={`h-full transition-all ${barColor}`}
                      style={{ width: `${progressWidth}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-mono font-semibold tabular-nums ${statusColor}`}>
                      {item.id === 'efficiency' && typeof item.pointDiff === 'number'
                        ? `${item.pointDiff >= 0 ? '+' : ''}${item.pointDiff.toFixed(1)} poin SLA`
                        : `${item.deviationPct >= 0 ? '+' : ''}${item.deviationPct.toFixed(1)}% deviasi`}
                    </span>

                    <button
                      type="button"
                      onClick={() => onNavigate(item.targetSection)}
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer no-print"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
