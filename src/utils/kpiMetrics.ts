import {
  CemeteryPlot,
  FinancialTransaction,
  FuneralCase,
  KpiTargets,
  NotificationLog,
  PlotStatus,
  RitualStage,
} from '../types/simpi';

export interface MonthlyActualPoint {
  month: string;
  burials: number;
  bookings: number;
  revenueIdr: number;
  efficiencyPct: number;
}

export type KpiHealthSeverity = 'healthy' | 'warning' | 'critical';

export interface KpiHealthItem {
  id: 'burials' | 'efficiency' | 'bookings' | 'revenue';
  label: string;
  category: string;
  actual: number;
  target: number;
  unit: 'Kasus' | '% SLA' | 'Kavling' | 'IDR';
  deviationPct: number;
  pointDiff?: number;
  attainmentPct: number;
  severity: KpiHealthSeverity;
  thresholdRule: string;
  alertMessage: string;
  recommendation: string;
  targetSection: 'funeral' | 'directory' | 'gis' | 'finance';
  actionLabel: string;
}

export function computeLiveMonthlySeries(
  cases: FuneralCase[],
  plots: CemeteryPlot[],
  transactions: FinancialTransaction[],
  notifications: NotificationLog[]
): MonthlyActualPoint[] {
  const liveNovCases = cases.length;
  const liveNovBookings = plots.filter(
    (p) => p.status === PlotStatus.OCCUPIED || p.status === PlotStatus.RESERVED
  ).length;
  const liveNovRevenue = transactions
    .filter((t) => t.type === 'PEMASUKAN')
    .reduce((sum, t) => sum + t.amountIdr, 0);

  const verifiedCaseRatio =
    cases.length > 0
      ? cases.filter((c) => c.dukcapilVerified).length / cases.length
      : 1;
  const completedOrActiveRatio =
    cases.length > 0
      ? cases.filter((c) => c.stage !== RitualStage.REGISTERED).length / cases.length
      : 1;
  const notifSuccessRatio =
    notifications.length > 0
      ? notifications.filter((n) => n.status !== 'Antrean').length / notifications.length
      : 1;

  const liveNovEfficiency = Number(
    Math.min(
      99.8,
      91.2 + verifiedCaseRatio * 3.1 + completedOrActiveRatio * 1.4 + notifSuccessRatio * 1.1
    ).toFixed(1)
  );

  return [
    { month: 'Des', burials: 24, bookings: 21, revenueIdr: 132000000, efficiencyPct: 91.8 },
    { month: 'Jan', burials: 27, bookings: 23, revenueIdr: 148500000, efficiencyPct: 92.6 },
    { month: 'Feb', burials: 22, bookings: 20, revenueIdr: 126400000, efficiencyPct: 93.4 },
    { month: 'Mar', burials: 29, bookings: 25, revenueIdr: 159000000, efficiencyPct: 94.1 },
    { month: 'Apr', burials: 26, bookings: 24, revenueIdr: 147200000, efficiencyPct: 93.8 },
    { month: 'Mei', burials: 31, bookings: 27, revenueIdr: 169400000, efficiencyPct: 95.2 },
    { month: 'Jun', burials: 28, bookings: 24, revenueIdr: 152800000, efficiencyPct: 94.6 },
    { month: 'Jul', burials: 32, bookings: 28, revenueIdr: 174200000, efficiencyPct: 95.9 },
    { month: 'Agu', burials: 29, bookings: 25, revenueIdr: 158600000, efficiencyPct: 95.1 },
    { month: 'Sep', burials: 34, bookings: 29, revenueIdr: 186400000, efficiencyPct: 96.4 },
    { month: 'Okt', burials: 30, bookings: 27, revenueIdr: 168900000, efficiencyPct: 96.1 },
    {
      month: 'Nov',
      burials: 28 + liveNovCases,
      bookings: 18 + liveNovBookings,
      revenueIdr: 158000000 + liveNovRevenue,
      efficiencyPct: liveNovEfficiency,
    },
  ];
}

export function evaluateKpiHealth(
  current: MonthlyActualPoint,
  targets: KpiTargets
): KpiHealthItem[] {
  const classifyVolume = (actual: number, target: number): KpiHealthSeverity => {
    const dev = ((actual - target) / Math.max(1, target)) * 100;
    if (dev <= -10) return 'critical';
    if (dev < 0) return 'warning';
    return 'healthy';
  };

  const burialDev = ((current.burials - targets.monthlyBurialTarget) / Math.max(1, targets.monthlyBurialTarget)) * 100;
  const burialSeverity = classifyVolume(current.burials, targets.monthlyBurialTarget);

  const bookingDev = ((current.bookings - targets.monthlyBookingTarget) / Math.max(1, targets.monthlyBookingTarget)) * 100;
  const bookingSeverity = classifyVolume(current.bookings, targets.monthlyBookingTarget);

  const revenueDev = ((current.revenueIdr - targets.monthlyRevenueTargetIdr) / Math.max(1, targets.monthlyRevenueTargetIdr)) * 100;
  const revenueSeverity = classifyVolume(current.revenueIdr, targets.monthlyRevenueTargetIdr);

  const effPointDiff = Number((current.efficiencyPct - targets.serviceEfficiencyTargetPct).toFixed(1));
  const effRelDev = ((current.efficiencyPct - targets.serviceEfficiencyTargetPct) / Math.max(1, targets.serviceEfficiencyTargetPct)) * 100;
  const effSeverity: KpiHealthSeverity =
    effPointDiff <= -5 || effRelDev <= -10 ? 'critical' : effPointDiff < 0 ? 'warning' : 'healthy';

  return [
    {
      id: 'burials',
      label: 'Volume Pemakaman & Pemulasaran',
      category: 'Operasional Pemakaman',
      actual: current.burials,
      target: targets.monthlyBurialTarget,
      unit: 'Kasus',
      deviationPct: burialDev,
      attainmentPct: Math.min(125, (current.burials / Math.max(1, targets.monthlyBurialTarget)) * 100),
      severity: burialSeverity,
      thresholdRule: 'Kritis jika deviasi <= -10% · Peringatan jika < 0%',
      alertMessage:
        burialSeverity === 'critical'
          ? `Deviasi Kritis: Realisasi pemakaman ${Math.abs(burialDev).toFixed(1)}% di bawah target (${current.burials} dari ${targets.monthlyBurialTarget} kasus).`
          : burialSeverity === 'warning'
            ? `Mendekati Batas: Realisasi pemakaman ${Math.abs(burialDev).toFixed(1)}% di bawah target bulanan.`
            : `Target tercapai (+${burialDev.toFixed(1)}% di atas sasaran bulanan).`,
      recommendation:
        burialSeverity === 'healthy'
          ? 'Pertahankan kesiapan tim pemulasaran & armada jenazah 24 jam.'
          : 'Evaluasi jadwal koordinasi rumah sakit rujukan & percepat alur registrasi pemakaman.',
      targetSection: 'funeral',
      actionLabel: 'Buka Pemulasaran',
    },
    {
      id: 'efficiency',
      label: 'Efisiensi Layanan Syariah (SLA)',
      category: 'Kualitas & Ketepatan Waktu',
      actual: current.efficiencyPct,
      target: targets.serviceEfficiencyTargetPct,
      unit: '% SLA',
      deviationPct: effRelDev,
      pointDiff: effPointDiff,
      attainmentPct: Math.min(125, (current.efficiencyPct / Math.max(1, targets.serviceEfficiencyTargetPct)) * 100),
      severity: effSeverity,
      thresholdRule: 'Kritis jika selisih <= -5.0 poin SLA · Peringatan jika < 0 poin',
      alertMessage:
        effSeverity === 'critical'
          ? `Deviasi Kritis: Efisiensi layanan ${Math.abs(effPointDiff).toFixed(1)} poin di bawah standar SLA (${current.efficiencyPct.toFixed(1)}% vs ${targets.serviceEfficiencyTargetPct.toFixed(1)}%).`
          : effSeverity === 'warning'
            ? `Peringatan SLA: Efisiensi layanan tertinggal ${Math.abs(effPointDiff).toFixed(1)} poin dari target.`
            : `Performa SLA optimal (+${effPointDiff.toFixed(1)} poin melampaui target efisiensi).`,
      recommendation:
        effSeverity === 'healthy'
          ? 'Tingkat ketepatan waktu & pengiriman notifikasi keluarga terjaga.'
          : 'Tinjau antrean pengiriman WhatsApp/SMS dan percepat transisi tahap pemulasaran.',
      targetSection: 'directory',
      actionLabel: 'Tinjau Notifikasi',
    },
    {
      id: 'bookings',
      label: 'Pemesanan Kavling Makam GIS',
      category: 'Kapasitas & Reservasi Lahan',
      actual: current.bookings,
      target: targets.monthlyBookingTarget,
      unit: 'Kavling',
      deviationPct: bookingDev,
      attainmentPct: Math.min(125, (current.bookings / Math.max(1, targets.monthlyBookingTarget)) * 100),
      severity: bookingSeverity,
      thresholdRule: 'Kritis jika deviasi <= -10% · Peringatan jika < 0%',
      alertMessage:
        bookingSeverity === 'critical'
          ? `Deviasi Kritis: Pemesanan kavling GIS turun ${Math.abs(bookingDev).toFixed(1)}% di bawah target (${current.bookings} dari ${targets.monthlyBookingTarget} kavling).`
          : bookingSeverity === 'warning'
            ? `Peringatan Reservasi: Pemesanan kavling masih ${Math.abs(bookingDev).toFixed(1)}% di bawah target bulanan.`
            : `Okupansi & reservasi kavling GIS melampaui target (+${bookingDev.toFixed(1)}%).`,
      recommendation:
        bookingSeverity === 'healthy'
          ? 'Pantau ketersediaan Blok A–D agar cadangan kavling tetap seimbang.'
          : 'Aktifkan penawaran reservasi kavling keluarga daring & cek blok dalam pemeliharaan.',
      targetSection: 'gis',
      actionLabel: 'Buka Peta GIS',
    },
    {
      id: 'revenue',
      label: 'Realisasi Pendapatan Operasional',
      category: 'Keuangan & Arus Kas Syariah',
      actual: current.revenueIdr,
      target: targets.monthlyRevenueTargetIdr,
      unit: 'IDR',
      deviationPct: revenueDev,
      attainmentPct: Math.min(125, (current.revenueIdr / Math.max(1, targets.monthlyRevenueTargetIdr)) * 100),
      severity: revenueSeverity,
      thresholdRule: 'Kritis jika deviasi <= -10% · Peringatan jika < 0%',
      alertMessage:
        revenueSeverity === 'critical'
          ? `Deviasi Kritis: Pendapatan operasional tertinggal ${Math.abs(revenueDev).toFixed(1)}% dari target bulanan.`
          : revenueSeverity === 'warning'
            ? `Peringatan Arus Kas: Pendapatan saat ini ${Math.abs(revenueDev).toFixed(1)}% di bawah target bulanan.`
            : `Realisasi pendapatan sehat (+${revenueDev.toFixed(1)}% di atas target bulanan).`,
      recommendation:
        revenueSeverity === 'healthy'
          ? 'Arus kas masuk terverifikasi dan mendukung cadangan dana wakaf umat.'
          : 'Periksa tagihan berstatus MENUNGGU & dorong pelunasan melalui QRIS atau VA Syariah.',
      targetSection: 'finance',
      actionLabel: 'Buka Keuangan',
    },
  ];
}
