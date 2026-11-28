import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  MapPin,
  Truck,
  UserCheck,
  ArrowRight,
} from 'lucide-react';
import {
  CemeteryPlot,
  FuneralCase,
  NavSection,
  RitualStage,
} from '../types/simpi';

interface BurialCalendarSectionProps {
  cases: FuneralCase[];
  plots: CemeteryPlot[];
  onNavigate: (section: NavSection) => void;
  onAdvanceStage: (caseId: string, nextStage: RitualStage) => Promise<void>;
}

type ViewMode = 'grid' | 'list';
type ScheduleFilter = 'upcoming' | 'all';

const STAGE_ORDER: RitualStage[] = [
  RitualStage.REGISTERED,
  RitualStage.BATHING,
  RitualStage.SHROUDING,
  RitualStage.PRAYER,
  RitualStage.BURIAL,
  RitualStage.COMPLETED,
];

const STAGE_LABELS: Record<RitualStage, string> = {
  [RitualStage.REGISTERED]: 'Registrasi',
  [RitualStage.BATHING]: 'Memandikan',
  [RitualStage.SHROUDING]: 'Mengkafani',
  [RitualStage.PRAYER]: 'Shalat Jenazah',
  [RitualStage.BURIAL]: 'Pemakaman',
  [RitualStage.COMPLETED]: 'Selesai',
};

function parseMinutesFromTimeLabel(label: string): number {
  const match = label.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return 24 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatDateHeading(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDayChip(isoDate: string): { weekday: string; dayNum: string; monthShort: string } {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { weekday: '', dayNum: isoDate, monthShort: '' };
  }
  return {
    weekday: parsed.toLocaleDateString('id-ID', { weekday: 'short' }),
    dayNum: parsed.toLocaleDateString('id-ID', { day: '2-digit' }),
    monthShort: parsed.toLocaleDateString('id-ID', { month: 'short' }),
  };
}

function addDaysIso(baseIso: string, delta: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const BurialCalendarSection: React.FC<BurialCalendarSectionProps> = ({
  cases,
  plots,
  onNavigate,
  onAdvanceStage,
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>('upcoming');
  const [selectedDate, setSelectedDate] = useState<string>('ALL');

  const plotLookup = useMemo(() => {
    const map = new Map<string, CemeteryPlot>();
    plots.forEach((p) => map.set(p.id, p));
    return map;
  }, [plots]);

  const sortedCases = useMemo(() => {
    return [...cases].sort((a, b) => {
      const aDone = a.stage === RitualStage.COMPLETED ? 1 : 0;
      const bDone = b.stage === RitualStage.COMPLETED ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      if (a.dateOfDeath !== b.dateOfDeath) {
        return a.dateOfDeath.localeCompare(b.dateOfDeath);
      }
      return (
        parseMinutesFromTimeLabel(a.scheduledBurialTime) -
        parseMinutesFromTimeLabel(b.scheduledBurialTime)
      );
    });
  }, [cases]);

  const upcomingCount = useMemo(
    () => cases.filter((c) => c.stage !== RitualStage.COMPLETED).length,
    [cases]
  );

  // Build 7-day operational strip anchored around earliest active/known case date
  const calendarDays = useMemo(() => {
    const dates = sortedCases
      .map((c) => c.dateOfDeath)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
    const anchor = dates[0] || new Date().toISOString().slice(0, 10);
    return Array.from({ length: 7 }, (_, i) => {
      const iso = addDaysIso(anchor, i);
      const dayCases = cases.filter((c) => c.dateOfDeath === iso);
      const upcomingOnDay = dayCases.filter((c) => c.stage !== RitualStage.COMPLETED).length;
      return {
        iso,
        total: dayCases.length,
        upcoming: upcomingOnDay,
        ...formatDayChip(iso),
      };
    });
  }, [sortedCases, cases]);

  const visibleCases = useMemo(() => {
    return sortedCases.filter((c) => {
      if (scheduleFilter === 'upcoming' && c.stage === RitualStage.COMPLETED) {
        return false;
      }
      if (selectedDate !== 'ALL' && c.dateOfDeath !== selectedDate) {
        return false;
      }
      return true;
    });
  }, [sortedCases, scheduleFilter, selectedDate]);

  return (
    <section
      aria-labelledby="burial-calendar-heading"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <h2
              id="burial-calendar-heading"
              className="font-display text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Burial Calendar · Jadwal Pemakaman Harian
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
            <span>Referensi cepat jadwal shalat jenazah, pengantaran ambulans, dan waktu pemakaman</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
              {upcomingCount} Jadwal Mendatang
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {/* Status Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setScheduleFilter('upcoming')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scheduleFilter === 'upcoming'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Mendatang ({upcomingCount})
            </button>
            <button
              type="button"
              onClick={() => setScheduleFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                scheduleFilter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Semua ({cases.length})
            </button>
          </div>

          {/* Grid / List View Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Tampilan Grid Kalender"
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Tampilan Daftar Jadwal"
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Daftar</span>
            </button>
          </div>
        </div>
      </div>

      {/* 7-Day Operational Calendar Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 border border-slate-200 dark:border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden no-print">
        <button
          type="button"
          onClick={() => setSelectedDate('ALL')}
          className={`p-3 text-left transition-colors cursor-pointer ${
            selectedDate === 'ALL'
              ? 'bg-emerald-50/70 dark:bg-emerald-950/35'
              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
          }`}
        >
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rentang Aktif</p>
          <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            Semua Hari
          </p>
          <p className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {scheduleFilter === 'upcoming' ? upcomingCount : cases.length} jadwal
          </p>
        </button>

        {calendarDays.map((day) => {
          const active = selectedDate === day.iso;
          const count = scheduleFilter === 'upcoming' ? day.upcoming : day.total;
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setSelectedDate(day.iso)}
              className={`p-3 text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/35'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{day.weekday}</span>
                <span>{day.monthShort}</span>
              </div>
              <p className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                {day.dayNum}
              </p>
              <p
                className={`font-mono text-[11px] tabular-nums mt-1 ${
                  count > 0
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {count > 0 ? `${count} pemakaman` : 'Kosong'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {visibleCases.length === 0 ? (
        <div className="py-10 px-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5">
          <Calendar className="h-6 w-6 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Tidak ada jadwal pemakaman untuk filter tanggal ini.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pilih hari lain pada strip kalender di atas atau tampilkan semua jadwal mendatang.
          </p>
          <div className="pt-1 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedDate('ALL');
                setScheduleFilter('all');
              }}
              className="h-8 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Tampilkan Semua Jadwal
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        /* Grid Layout: Daily Operations Reference Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleCases.map((c) => {
            const isCompleted = c.stage === RitualStage.COMPLETED;
            const plot = c.plotId ? plotLookup.get(c.plotId) : undefined;
            const stageIdx = STAGE_ORDER.indexOf(c.stage);
            const nextStage = stageIdx < STAGE_ORDER.length - 1 ? STAGE_ORDER[stageIdx + 1] : null;

            return (
              <article
                key={c.id}
                className="p-5 rounded-lg bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  {/* Top Time & Date Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {c.scheduledBurialTime}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateHeading(c.dateOfDeath)}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        isCompleted
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{STAGE_LABELS[c.stage]}</span>
                    </span>
                  </div>

                  {/* Deceased & Plot Metadata */}
                  <div className="space-y-1">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {c.deceasedName}
                    </h3>
                    <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {c.registrationNo} · Wali: {c.nextOfKinName}
                    </p>
                  </div>

                  {/* Operational Logistics Details */}
                  <dl className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Shalat Jenazah</dt>
                      <dd className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 text-right">
                        {c.scheduledPrayerTime}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Kavling GIS</span>
                      </dt>
                      <dd className="font-mono font-medium text-slate-800 dark:text-slate-200 text-right">
                        {c.plotCode || 'Menunggu'}
                        {plot ? ` (${plot.zone.split(' - ')[0]})` : ''}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                        <span>Pembimbing</span>
                      </dt>
                      <dd className="text-slate-800 dark:text-slate-200 truncate max-w-[180px] text-right">
                        {c.assignedOfficialName || 'Tim Siaga'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <Truck className="h-3.5 w-3.5 text-slate-400" />
                        <span>Armada</span>
                      </dt>
                      <dd className="font-mono text-slate-700 dark:text-slate-300 truncate max-w-[180px] text-right">
                        {c.hearseUnit}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 no-print">
                  <button
                    type="button"
                    onClick={() => onNavigate(c.plotCode ? 'gis' : 'funeral')}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{c.plotCode ? 'Lihat GIS' : 'Detail Prosesi'}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>

                  {nextStage ? (
                    <button
                      type="button"
                      onClick={() => onAdvanceStage(c.id, nextStage)}
                      className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      Lanjut: {STAGE_LABELS[nextStage]}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('funeral')}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Arsip Ritual
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* List Layout: Chronological Schedule Table */
        <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
          {visibleCases.map((c) => {
            const isCompleted = c.stage === RitualStage.COMPLETED;
            const plot = c.plotId ? plotLookup.get(c.plotId) : undefined;
            const stageIdx = STAGE_ORDER.indexOf(c.stage);
            const nextStage = stageIdx < STAGE_ORDER.length - 1 ? STAGE_ORDER[stageIdx + 1] : null;

            return (
              <div
                key={c.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                  <div className="sm:w-40 shrink-0">
                    <p className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {c.scheduledBurialTime}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDateHeading(c.dateOfDeath)}
                    </p>
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {c.deceasedName}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {c.registrationNo}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <span>Shalat: {c.scheduledPrayerTime}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-slate-700 dark:text-slate-300">
                        <MapPin className="h-3 w-3 text-emerald-700 dark:text-emerald-400" />
                        {c.plotCode || 'Menunggu'}
                        {plot ? ` (${plot.zone})` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{c.assignedOfficialName || 'Tim Siaga'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{c.hearseUnit}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 no-print">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      isCompleted
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{STAGE_LABELS[c.stage]}</span>
                  </span>

                  {nextStage ? (
                    <button
                      type="button"
                      onClick={() => onAdvanceStage(c.id, nextStage)}
                      className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      Lanjut: {STAGE_LABELS[nextStage]}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('funeral')}
                      className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Lihat Arsip
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
