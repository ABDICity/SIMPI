import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  HeartPulse,
  Landmark,
  Search,
  Building2,
  Handshake,
} from 'lucide-react';
import {
  CurrencyCode,
  NavSection,
  PlotStatus,
  RitualStage,
  SimpiDataSnapshot,
} from '../types/simpi';
import {
  buildAuditMetadata,
  downloadCsv,
  downloadExcelSheet,
  downloadPdfReport,
  formatCurrency,
} from '../utils/formatters';
import { ExportMenuButton } from './ExportMenuButton';

interface SdgsFrameworkModuleProps {
  data: SimpiDataSnapshot;
  currency: CurrencyCode;
  onNavigate: (section: NavSection) => void;
  onAuditExport?: (payload: {
    module: string;
    format: 'PDF' | 'CSV' | 'EXCEL';
    reportId: string;
    recordCount: number;
    filters: string;
  }) => void;
}

type SdgCode = 'ALL' | 'SDG 3' | 'SDG 11' | 'SDG 16' | 'SDG 17';

interface SdgPillarSpec {
  code: Exclude<SdgCode, 'ALL'>;
  title: string;
  aspect: string;
  sdgRoleSummary: string;
  addedValue: string;
  colorHex: string;
  icon: React.ComponentType<{ className?: string }>;
  points: string[];
  shariahAlignment: string;
  targetsLabel: string;
}

interface FeatureIndicatorMapping {
  id: string;
  sdgCode: Exclude<SdgCode, 'ALL'>;
  sdgTarget: string;
  featureName: string;
  moduleSection: NavSection;
  moduleLabel: string;
  shariahBasis: string;
  operationalMechanism: string;
  evidenceMetric: string;
  proposalOutput: string;
}

const SDG_PILLARS: SdgPillarSpec[] = [
  {
    code: 'SDG 3',
    title: 'Kehidupan Sehat dan Sejahtera',
    aspect: 'Layanan & Higienitas',
    sdgRoleSummary: 'Standar kebersihan pemulasaran, ketepatan waktu, dan koordinasi darurat',
    addedValue: 'Proses pemulasaran dan pemakaman lebih terstandar, bersih, dan tepat waktu.',
    colorHex: '#047857',
    icon: HeartPulse,
    targetsLabel: 'Target 3.8 & 3.d',
    shariahAlignment: 'Kebersihan (Thaharah), ketepatan waktu (Ta’jil al-Janazah), dan penghormatan jenazah',
    points: [
      'Mendukung standar kebersihan dan higienitas dalam proses memandikan serta mengkafani jenazah.',
      'Mempercepat koordinasi pemakaman agar berlangsung aman, tertib, dan sesuai kaidah kesehatan serta syariat.',
    ],
  },
  {
    code: 'SDG 11',
    title: 'Kota dan Permukiman yang Berkelanjutan',
    aspect: 'Tata Kelola Lahan & Kesederhanaan',
    sdgRoleSummary: 'Pemetaan GIS makam, ketersediaan lahan terukur, dan penataan ruang',
    addedValue: 'Pencatatan kapasitas makam lebih rapi dan selaras dengan efisiensi ruang.',
    colorHex: '#0f766e',
    icon: Building2,
    targetsLabel: 'Target 11.3 & 11.7',
    shariahAlignment: 'Kesederhanaan makam (tanpa bangunan berlebihan / israf) & keberlanjutan lahan wakaf',
    points: [
      'Pemetaan koordinat makam dan pencatatan digital membantu penataan ruang pemakaman agar terukur.',
      'Selaras dengan prinsip kesederhanaan Islam tanpa israf sehingga lahan hijau dan ruang publik terjaga.',
    ],
  },
  {
    code: 'SDG 16',
    title: 'Perdamaian, Keadilan, dan Kelembagaan yang Tangguh',
    aspect: 'Tata Kelola & Integritas',
    sdgRoleSummary: 'Digitalisasi administrasi, transparansi biaya, dan akuntabilitas lembaga',
    addedValue: 'Mengurangi potensi manipulasi/ketidakjelasan administrasi layanan pemakaman.',
    colorHex: '#1d4ed8',
    icon: Landmark,
    targetsLabel: 'Target 16.6 & 16.9',
    shariahAlignment: 'Amanah, transparansi muamalah (keuangan), dan pelayanan inklusif tanpa diskriminasi',
    points: [
      'Digitalisasi pencatatan layanan, keanggotaan, dan arus kas memperkuat transparansi serta kepercayaan publik.',
      'Menjaga integritas pengurus dengan jejak audit terenkripsi serta layanan yang adil bagi seluruh jamaah.',
    ],
  },
  {
    code: 'SDG 17',
    title: 'Kemitraan untuk Mencapai Tujuan',
    aspect: 'Koordinasi Komunitas',
    sdgRoleSummary: 'Integrasi keluarga, praktisi pemulasaran, pengurus masjid, dan pengelola lahan',
    addedValue: 'Memperkuat sinergi antar-praktisi dan pengurus layanan sosial-keagamaan.',
    colorHex: '#b45309',
    icon: Handshake,
    targetsLabel: 'Target 17.16 & 17.17',
    shariahAlignment: 'Ta’awun (tolong-menolong dalam kebaikan) antar keluarga, masjid, dan praktisi',
    points: [
      'Menghubungkan keluarga Muslim, praktisi pemulasaran bersertifikat, pengurus masjid, dan pengelola lahan.',
      'Menyatukan alur komunikasi real-time, edukasi sunnah, dan interoperabilitas lintas lembaga komunitas.',
    ],
  },
];

export const SdgsFrameworkModule: React.FC<SdgsFrameworkModuleProps> = ({
  data,
  currency,
  onNavigate,
  onAuditExport,
}) => {
  const [selectedSdg, setSelectedSdg] = useState<SdgCode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const liveStats = useMemo(() => {
    const completedCases = data.cases.filter((c) => c.stage === RitualStage.COMPLETED).length;
    const dukcapilVerifiedCount = data.cases.filter((c) => c.dukcapilVerified).length;
    const hygieneItems = data.inventory.filter((i) => i.category === 'Pemulasaran');
    const hygieneStockTotal = hygieneItems.reduce((sum, i) => sum + i.stock, 0);
    const scheduledOrSentReminders = data.reminders.filter((r) => r.status !== 'Dibatalkan').length;

    const totalPlots = data.plots.length;
    const availablePlots = data.plots.filter((p) => p.status === PlotStatus.AVAILABLE).length;
    const wakafPlots = data.plots.filter((p) => p.zone === 'Blok D - Wakaf Umat');
    const wakafAvailable = wakafPlots.filter((p) => p.status === PlotStatus.AVAILABLE).length;

    const verifiedTransactions = data.transactions.filter((t) => t.status === 'TERVERIFIKASI');
    const totalIncomeIdr = data.transactions
      .filter((t) => t.type === 'PEMASUKAN')
      .reduce((sum, t) => sum + t.amountIdr, 0);

    const activeApiKeys = data.apiKeys.filter((k) => k.active).length;

    return {
      completedCases,
      dukcapilVerifiedCount,
      hygieneItemsCount: hygieneItems.length,
      hygieneStockTotal,
      scheduledOrSentReminders,
      totalPlots,
      availablePlots,
      wakafPlotsTotal: wakafPlots.length,
      wakafAvailable,
      verifiedTransactionsCount: verifiedTransactions.length,
      totalIncomeIdr,
      activeApiKeys,
    };
  }, [data]);

  const featureMappings: FeatureIndicatorMapping[] = useMemo(
    () => [
      {
        id: 'MAP-SDG3-01',
        sdgCode: 'SDG 3',
        sdgTarget: 'Target 3.d — Kesiapsiagaan Layanan & Respon Cepat Kesehatan',
        featureName: 'Penjadwalan Pemulasaran & Auto-Reminder WhatsApp',
        moduleSection: 'funeral',
        moduleLabel: 'Pemulasaran & Ritual',
        shariahBasis: 'Ta’jil al-Janazah (percepatan pengurusan jenazah)',
        operationalMechanism:
          'Alur 6 tahap terpantau real-time disertai pengingat otomatis ke petugas & keluarga agar tidak terjadi penundaan.',
        evidenceMetric: `${data.cases.length} kasus aktif/arsip · ${liveStats.scheduledOrSentReminders} pengingat terjadwal/terkirim`,
        proposalOutput: 'Lampiran SOP ketepatan waktu SLA & bukti log pengingat otomatis',
      },
      {
        id: 'MAP-SDG3-02',
        sdgCode: 'SDG 3',
        sdgTarget: 'Target 3.8 — Akses Sarana Kebersihan & Proteksi Higienis',
        featureName: 'Kontrol Stok Perlengkapan Pemulasaran Higienis',
        moduleSection: 'inventory',
        moduleLabel: 'Inventaris',
        shariahBasis: 'Thaharah & kebersihan perlengkapan kafan serta pemandian',
        operationalMechanism:
          'Pemantauan ambang batas minimum kain kafan bersih, sabun bidara, kapur barus, dan APD petugas pemulasaran.',
        evidenceMetric: `${liveStats.hygieneItemsCount} SKU higienitas · ${liveStats.hygieneStockTotal} unit tersedia`,
        proposalOutput: 'Matriks kesiapan logistik sanitasi & standar keselamatan petugas',
      },
      {
        id: 'MAP-SDG11-01',
        sdgCode: 'SDG 11',
        sdgTarget: 'Target 11.3 — Perencanaan Ruang & Tata Lahan Inklusif Berkelanjutan',
        featureName: 'Pemetaan Kavling Makam GIS & Kalibrasi Kiblat',
        moduleSection: 'gis',
        moduleLabel: 'Pemakaman & GIS',
        shariahBasis: 'Kesederhanaan makam (tanpa bangunan berlebihan / israf)',
        operationalMechanism:
          'Pemetaan koordinat WGS84 per kavling (2,5m x 1,2m) berorientasi Kiblat 295.14° untuk mencegah tumpang tindih dan pemborosan ruang.',
        evidenceMetric: `${liveStats.totalPlots} kavling terpetakan · ${liveStats.availablePlots} tersedia`,
        proposalOutput: 'Peta tata guna lahan pemakaman terukur & rasio kapasitas blok',
      },
      {
        id: 'MAP-SDG11-02',
        sdgCode: 'SDG 11',
        sdgTarget: 'Target 11.7 — Akses Ruang Pemakaman Terbuka & Wakaf Umat',
        featureName: 'Alokasi Khusus Zona Blok D — Wakaf Umat',
        moduleSection: 'gis',
        moduleLabel: 'Pemakaman & GIS',
        shariahBasis: 'Solidaritas sosial & hak pemakaman layak bagi dhuafa/mustahik',
        operationalMechanism:
          'Pencatatan khusus kavling wakaf yang terjangkau dan terintegrasi pada peta GIS agar distribusi ruang tetap adil.',
        evidenceMetric: `${liveStats.wakafPlotsTotal} kavling Blok D · ${liveStats.wakafAvailable} siap dialokasikan`,
        proposalOutput: 'Bukti pemenuhan kuota lahan sosial-wakaf berkelanjutan',
      },
      {
        id: 'MAP-SDG16-01',
        sdgCode: 'SDG 16',
        sdgTarget: 'Target 16.6 — Kelembagaan Efektif, Akuntabel & Transparan',
        featureName: 'Buku Kas Digital Multi-Mata Uang & Ekspor Audit',
        moduleSection: 'finance',
        moduleLabel: 'Keuangan & Pembayaran',
        shariahBasis: 'Amanah, transparansi tarif, dan pencatatan muamalah yang jelas',
        operationalMechanism:
          'Pencatatan pemasukan/pengeluaran terverifikasi beserta checksum audit pada setiap unduhan laporan PDF dan CSV.',
        evidenceMetric: `${liveStats.verifiedTransactionsCount} transaksi terverifikasi · ${formatCurrency(liveStats.totalIncomeIdr, currency)}`,
        proposalOutput: 'Laporan akuntabilitas biaya terstandardisasi dengan jejak checksum',
      },
      {
        id: 'MAP-SDG16-02',
        sdgCode: 'SDG 16',
        sdgTarget: 'Target 16.9 — Identitas Hukum & Pencatatan Sipil yang Sah',
        featureName: 'Verifikasi NIK Dukcapil & Jejak Audit AES-256',
        moduleSection: 'security',
        moduleLabel: 'Pengguna, Keamanan & API',
        shariahBasis: 'Hifzh al-nasab & kepastian hukum administrasi wafat',
        operationalMechanism:
          'Validasi 16-digit NIK, kontrol akses berbasis peran (RBAC), dan catatan immutable setiap perubahan data sensitif.',
        evidenceMetric: `${liveStats.dukcapilVerifiedCount}/${data.cases.length} kasus terverifikasi · ${data.auditLogs.length} log audit`,
        proposalOutput: 'Dokumen kepatuhan tata kelola data & perlindungan privasi keluarga',
      },
      {
        id: 'MAP-SDG17-01',
        sdgCode: 'SDG 17',
        sdgTarget: 'Target 17.17 — Kemitraan Publik, Komunitas Masjid & Praktisi',
        featureName: 'Direktori Praktisi Syariah, Masjid & Notifikasi Keluarga',
        moduleSection: 'directory',
        moduleLabel: 'Keluarga & Penyedia',
        shariahBasis: 'Ta’awun kolektif antara keluarga duka, modin/ustadz, dan pengurus',
        operationalMechanism:
          'Menyatukan koordinasi tim pemulasaran putra/putri, imam shalat jenazah, penggali makam, dan komunikasi wali keluarga.',
        evidenceMetric: `${data.providers.length} praktisi bersertifikat · ${data.notifications.length} notifikasi terkirim`,
        proposalOutput: 'Model kemitraan komunitas Islam & jejaring layanan terintegrasi',
      },
      {
        id: 'MAP-SDG17-02',
        sdgCode: 'SDG 17',
        sdgTarget: 'Target 17.16 — Berbagi Pengetahuan & Interoperabilitas Sistem',
        featureName: 'Gateway API Terbuka & Pustaka Pedoman Edukasi',
        moduleSection: 'security',
        moduleLabel: 'Pengguna, Keamanan & API',
        shariahBasis: 'Dakwah edukatif & keterbukaan standar operasional lintas lembaga',
        operationalMechanism:
          'Kunci API untuk integrasi rumah sakit/masjid mitra serta akses pedoman pemulasaran dan kanal Global Islamicity.',
        evidenceMetric: `${liveStats.activeApiKeys} kunci API aktif · 4 modul video & pedoman PDF`,
        proposalOutput: 'Arsitektur interoperabilitas & kerangka kolaborasi riset/ekosistem',
      },
    ],
    [currency, data.auditLogs.length, data.cases.length, data.notifications.length, data.providers.length, liveStats]
  );

  const filteredMappings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return featureMappings.filter((item) => {
      if (selectedSdg !== 'ALL' && item.sdgCode !== selectedSdg) return false;
      if (!q) return true;
      return (
        item.featureName.toLowerCase().includes(q) ||
        item.sdgTarget.toLowerCase().includes(q) ||
        item.shariahBasis.toLowerCase().includes(q) ||
        item.operationalMechanism.toLowerCase().includes(q) ||
        item.proposalOutput.toLowerCase().includes(q)
      );
    });
  }, [featureMappings, searchQuery, selectedSdg]);

  const chartData = useMemo(
    () => [
      {
        pillar: 'SDG 3',
        fullTitle: 'Kesehatan & Higienitas',
        recordCount: data.cases.length + liveStats.hygieneItemsCount + liveStats.scheduledOrSentReminders,
        color: '#047857',
        detail: `${data.cases.length} kasus, ${liveStats.hygieneItemsCount} SKU higienitas, ${liveStats.scheduledOrSentReminders} pengingat`,
      },
      {
        pillar: 'SDG 11',
        fullTitle: 'Lahan Berkelanjutan',
        recordCount: liveStats.totalPlots,
        color: '#0f766e',
        detail: `${liveStats.totalPlots} kavling GIS (${liveStats.wakafPlotsTotal} Blok Wakaf D)`,
      },
      {
        pillar: 'SDG 16',
        fullTitle: 'Tata Kelola & Audit',
        recordCount: liveStats.verifiedTransactionsCount + data.auditLogs.length + liveStats.dukcapilVerifiedCount,
        color: '#1d4ed8',
        detail: `${liveStats.verifiedTransactionsCount} transaksi, ${data.auditLogs.length} log audit, ${liveStats.dukcapilVerifiedCount} verifikasi NIK`,
      },
      {
        pillar: 'SDG 17',
        fullTitle: 'Kemitraan Komunitas',
        recordCount: data.providers.length + data.notifications.length + liveStats.activeApiKeys,
        color: '#b45309',
        detail: `${data.providers.length} praktisi, ${data.notifications.length} komunikasi, ${liveStats.activeApiKeys} API`,
      },
    ],
    [data.auditLogs.length, data.cases.length, data.notifications.length, data.providers.length, liveStats]
  );

  const dateStamp = new Date().toISOString().slice(0, 10);
  const activeFilterSummary = `Pilar: ${selectedSdg}${searchQuery.trim() ? ` | Kata kunci: ${searchQuery.trim()}` : ''}`;

  const handleExportCsv = () => {
    const metadata = buildAuditMetadata({
      moduleCode: 'SDG',
      moduleName: 'Kerangka SDGs & Tata Kelola SIMPI',
      reportTitle: 'Pemetaan Fitur SIMPI ke Indikator SDGs (Proposal & Kajian Ilmiah)',
      appliedFilters: activeFilterSummary,
      recordCount: filteredMappings.length,
    });

    downloadCsv(
      `simpi-kerangka-sdgs-${dateStamp}.csv`,
      [
        'Kode Pemetaan',
        'Pilar SDGs',
        'Target Indikator SDGs',
        'Fitur Aplikasi SIMPI',
        'Modul Terkait',
        'Landasan Syariat',
        'Mekanisme Operasional',
        'Bukti Data Aktual SIMPI',
        'Keluaran Proposal / Kajian',
      ],
      filteredMappings.map((m) => [
        m.id,
        m.sdgCode,
        m.sdgTarget,
        m.featureName,
        m.moduleLabel,
        m.shariahBasis,
        m.operationalMechanism,
        m.evidenceMetric,
        m.proposalOutput,
      ]),
      metadata
    );

    onAuditExport?.({
      module: 'Kerangka SDGs',
      format: 'CSV',
      reportId: metadata.reportId,
      recordCount: filteredMappings.length,
      filters: activeFilterSummary,
    });
  };

  const handleExportPdf = () => {
    const metadata = buildAuditMetadata({
      moduleCode: 'SDG',
      moduleName: 'Kerangka SDGs & Tata Kelola SIMPI',
      reportTitle: 'Peranan SDGs dalam SIMPI — Matriks Fitur & Indikator',
      appliedFilters: activeFilterSummary,
      recordCount: filteredMappings.length,
    });

    downloadPdfReport({
      filename: `simpi-kerangka-sdgs-${dateStamp}.pdf`,
      title: 'Peranan SDGs dalam SIMPI (Sistem Informasi Manajemen Pemakaman & Pemulasaran Islamicity)',
      subtitle: 'Disusun berdasarkan kerangka Benn Al Islamicity & Tim · Pemetaan Fitur ke Target Indikator SDGs',
      metadata,
      summaryRows: [
        { label: 'SDG 3 (Layanan & Higienitas)', value: `${data.cases.length} Kasus · ${liveStats.hygieneStockTotal} Unit Sanitasi` },
        { label: 'SDG 11 (Tata Lahan GIS)', value: `${liveStats.totalPlots} Kavling (${liveStats.wakafPlotsTotal} Wakaf)` },
        { label: 'SDG 16 & 17 (Tata Kelola & Mitra)', value: `${data.auditLogs.length} Audit · ${data.providers.length} Praktisi` },
      ],
      headers: [
        'Pilar',
        'Target Indikator SDGs',
        'Fitur Aplikasi SIMPI',
        'Landasan Syariat',
        'Bukti Data Aktual',
        'Keluaran Proposal',
      ],
      rows: filteredMappings.map((m) => [
        m.sdgCode,
        m.sdgTarget,
        m.featureName,
        m.shariahBasis,
        m.evidenceMetric,
        m.proposalOutput,
      ]),
      orientation: 'landscape',
    });

    onAuditExport?.({
      module: 'Kerangka SDGs',
      format: 'PDF',
      reportId: metadata.reportId,
      recordCount: filteredMappings.length,
      filters: activeFilterSummary,
    });
  };

  const handleExportExcel = () => {
    const metadata = buildAuditMetadata({
      moduleCode: 'SDG',
      moduleName: 'Kerangka SDGs & Tata Kelola SIMPI',
      reportTitle: 'Matriks Excel Pemetaan Fitur SIMPI ke Indikator SDGs',
      appliedFilters: activeFilterSummary,
      recordCount: filteredMappings.length,
    });

    downloadExcelSheet(
      `simpi-kerangka-sdgs-${dateStamp}.xlsx`,
      'Matriks SDGs SIMPI',
      [
        'Kode Pemetaan',
        'Pilar SDGs',
        'Target Indikator SDGs',
        'Fitur Aplikasi SIMPI',
        'Modul Terkait',
        'Landasan Syariat',
        'Mekanisme Operasional',
        'Bukti Data Aktual SIMPI',
        'Keluaran Proposal / Kajian',
      ],
      filteredMappings.map((m) => [
        m.id,
        m.sdgCode,
        m.sdgTarget,
        m.featureName,
        m.moduleLabel,
        m.shariahBasis,
        m.operationalMechanism,
        m.evidenceMetric,
        m.proposalOutput,
      ]),
      metadata
    );

    onAuditExport?.({
      module: 'Kerangka SDGs',
      format: 'EXCEL',
      reportId: metadata.reportId,
      recordCount: filteredMappings.length,
      filters: activeFilterSummary,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5 max-w-3xl">
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
            Bismillahirrahmaanirrahiim · Benn Al Islamicity & Tim · Global Islamicity
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Peranan SDGs dalam SIMPI (Pemakaman & Pemulasaran Islamicity)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Integrasi prinsip Tujuan Pembangunan Berkelanjutan (SDGs) ke dalam arsitektur SIMPI agar pengelolaan pemulasaran dan pemakaman berjalan sesuai syariat Islam, higienis, efisien ruang, transparan, serta berkelanjutan secara sosial dan kelembagaan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <ExportMenuButton
            label="Ekspor Proposal & Matriks"
            recordCount={filteredMappings.length}
            appliedFilters={activeFilterSummary}
            onExportPdf={handleExportPdf}
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
          />
        </div>
      </div>

      {/* 4 Strategic SDG Pillars Interactive Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {SDG_PILLARS.map((pillar) => {
          const Icon = pillar.icon;
          const isSelected = selectedSdg === pillar.code;
          const statRow = chartData.find((c) => c.pillar === pillar.code);

          return (
            <button
              key={pillar.code}
              type="button"
              onClick={() => setSelectedSdg((prev) => (prev === pillar.code ? 'ALL' : pillar.code))}
              className={`text-left p-5 rounded-xl border transition-colors flex flex-col justify-between gap-4 cursor-pointer ${
                isSelected
                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-600 dark:border-emerald-500'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {pillar.code} · {pillar.targetsLabel}
                  </span>
                  <Icon className="h-4 w-4 text-slate-400 shrink-0" />
                </div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {pillar.title}
                </h2>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {pillar.points.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">Rekam Data Aktual</span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {statRow?.recordCount ?? 0} Entitas
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {statRow?.detail}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Analytics + Institutional Impact Matrix Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Left: Live Operational Data Footprint Chart */}
        <div className="xl:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Jejak Data Operasional per Pilar SDGs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Jumlah catatan aktual yang aktif terekam di modul SIMPI (kasus, stok higienitas, kavling GIS, audit, dan mitra komunitas).
            </p>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
                <XAxis
                  dataKey="pillar"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0]?.payload as (typeof chartData)[number] | undefined;
                    if (!item) return null;
                    return (
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-lg text-xs space-y-1">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.pillar} — {item.fullTitle}
                        </p>
                        <p className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {item.recordCount} entitas operasional
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">{item.detail}</p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="recordCount" radius={[4, 4, 0, 0]} barSize={38}>
                  {chartData.map((entry) => (
                    <Cell key={entry.pillar} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Klik kartu pilar SDGs di atas untuk menyaring matriks fitur.</span>
            <button
              type="button"
              onClick={() => onNavigate('funeral')}
              className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Pedoman Syariah
            </button>
          </div>
        </div>

        {/* Right: Ringkasan Dampak pada Pengelolaan SIMPI (Exact Reference Table) */}
        <div className="xl:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Ringkasan Dampak Pendekatan SDGs pada Pengelolaan SIMPI
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Sintesis nilai tambah tata kelola Islam berkelanjutan lintas aspek operasional, lahan, integritas, dan komunitas.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-5">Aspek Pengelolaan</th>
                    <th className="py-3 px-4 whitespace-nowrap">Peran SDGs</th>
                    <th className="py-3 px-5">Nilai Tambah bagi SIMPI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {SDG_PILLARS.map((p) => (
                    <tr
                      key={p.code}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-semibold text-slate-900 dark:text-slate-100 align-top">
                        {p.aspect}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap align-top">
                        {p.code}
                      </td>
                      <td className="py-3.5 px-5 text-slate-600 dark:text-slate-300 leading-relaxed">
                        <p>{p.addedValue}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          Prinsip Syariat: {p.shariahAlignment}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>
                Catatan Akademik: Pemetaan ini menjembatani prinsip syariat & target indikator SDGs untuk proposal dan kajian ilmiah.
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Feature-to-SDG Indicator Matrix (Proposal & Scientific Framework Workspace) */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Matriks Pemetaan Fitur Aplikasi ke Target Indikator SDGs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Rujukan terstruktur untuk penyusunan proposal, kajian ilmiah, dan kerangka kerja operasional SIMPI — lengkap dengan tautan modul aktif.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari fitur, target SDG, atau dalil..."
                className="h-9 pl-8 pr-3 w-56 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['ALL', 'SDG 3', 'SDG 11', 'SDG 16', 'SDG 17'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedSdg(code)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSdg === code
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {code === 'ALL' ? 'Semua Pilar' : code}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredMappings.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Tidak ada pemetaan fitur yang sesuai dengan filter saat ini.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Atur ulang filter pilar atau kata kunci untuk menampilkan seluruh indikator SDGs SIMPI.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedSdg('ALL');
                setSearchQuery('');
              }}
              className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">Pilar & Target</th>
                  <th className="py-3 px-4">Fitur Aplikasi & Mekanisme</th>
                  <th className="py-3 px-4">Landasan Syariat</th>
                  <th className="py-3 px-4">Bukti Data Aktual</th>
                  <th className="py-3 px-4">Keluaran Proposal / Riset</th>
                  <th className="py-3 px-4 text-right no-print">Modul</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {filteredMappings.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 align-top max-w-[210px]">
                      <p className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {item.sdgCode}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-snug">
                        {item.sdgTarget}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-[260px]">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {item.featureName}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                        {item.operationalMechanism}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-[200px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      {item.shariahBasis}
                    </td>
                    <td className="py-3.5 px-4 align-top font-mono tabular-nums text-slate-800 dark:text-slate-200 max-w-[190px]">
                      {item.evidenceMetric}
                    </td>
                    <td className="py-3.5 px-4 align-top text-slate-600 dark:text-slate-400 max-w-[200px] leading-relaxed">
                      <span className="inline-flex items-start gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item.proposalOutput}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right no-print">
                      <button
                        type="button"
                        onClick={() => onNavigate(item.moduleSection)}
                        className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>{item.moduleLabel}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>
              Menampilkan {filteredMappings.length} dari {featureMappings.length} pemetaan fitur-indikator SDGs · Siap diunduh untuk proposal & kajian ilmiah.
            </span>
          </span>
          <span className="font-mono tabular-nums">
            Sumber: Benn Al Islamicity & Tim · Global Islamicity
          </span>
        </div>
      </div>
    </div>
  );
};
