import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Plus,
  QrCode,
  Sprout,
  Users,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CurrencyCode,
  FinancialTransaction,
  WaqfContribution,
  WaqfMaintenanceAllocation,
  WaqfProgram,
} from '../types/simpi';
import {
  buildAuditMetadata,
  downloadCsv,
  downloadExcelSheet,
  downloadPdfReport,
  formatCurrency,
} from '../utils/formatters';
import { downloadOfficialAiwPdf } from '../utils/aiwCertificatePdf';
import { AiwVerificationModal } from './AiwVerificationModal';
import { ExportMenuButton } from './ExportMenuButton';

interface AuditExportPayload {
  module: string;
  format: 'PDF' | 'CSV' | 'EXCEL';
  reportId: string;
  recordCount: number;
  filters: string;
}

interface WaqfDonationModuleProps {
  programs: WaqfProgram[];
  contributions: WaqfContribution[];
  allocations: WaqfMaintenanceAllocation[];
  currency: CurrencyCode;
  searchQuery: string;
  onContribute: (payload: {
    programId: string;
    donorName: string;
    donorType: WaqfContribution['donorType'];
    isAnonymous: boolean;
    dedicatedTo?: string;
    paymentMethod: FinancialTransaction['paymentMethod'];
    currencyPaid: CurrencyCode;
    amountIdr: number;
    donorPhone?: string;
  }) => Promise<void>;
  onAllocate: (payload: {
    programId: string;
    zone: string;
    activity: string;
    vendorOrTeam: string;
    amountIdr: number;
    status: WaqfMaintenanceAllocation['status'];
  }) => Promise<void>;
  onAuditExport?: (payload: AuditExportPayload) => void;
}

const PRESET_AMOUNTS_IDR = [500000, 1000000, 5000000, 10000000, 25000000];

const ZONE_OPTIONS = [
  'Blok A–D (Seluruh Area)',
  'Blok A - Raudhah',
  'Blok B - Al-Firdaus',
  'Blok C - As-Salam',
  'Blok D - Wakaf Umat',
  'Jalur Utama & Masjid Al-Ikhlas',
];

export const WaqfDonationModule: React.FC<WaqfDonationModuleProps> = ({
  programs,
  contributions,
  allocations,
  currency,
  searchQuery,
  onContribute,
  onAllocate,
  onAuditExport,
}) => {
  const [activeTab, setActiveTab] = useState<'contributions' | 'allocations'>('contributions');
  const [donorTypeFilter, setDonorTypeFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');

  // Contribution Modal State
  const [showContributeModal, setShowContributeModal] = useState(false);
  const [selectedProgramId, setSelectedProgramId] = useState(programs[0]?.id || 'WQF-01');
  const [donorType, setDonorType] = useState<WaqfContribution['donorType']>('Wakaf Abadi (Wakif)');
  const [donorName, setDonorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [dedicatedTo, setDedicatedTo] = useState('');
  const [amountIdr, setAmountIdr] = useState(5000000);
  const [paymentMethod, setPaymentMethod] =
    useState<FinancialTransaction['paymentMethod']>('VA Syariah');
  const [currencyPaid, setCurrencyPaid] = useState<CurrencyCode>('IDR');
  const [donorPhone, setDonorPhone] = useState('');
  const [submittingContribution, setSubmittingContribution] = useState(false);

  // Allocation Modal State
  const [showAllocateModal, setShowAllocateModal] = useState(false);
  const [allocProgramId, setAllocProgramId] = useState(programs[0]?.id || 'WQF-01');
  const [allocZone, setAllocZone] = useState('Blok A–D (Seluruh Area)');
  const [allocActivity, setAllocActivity] = useState('');
  const [allocVendor, setAllocVendor] = useState('Tim Lanskap & Perawatan Lahan SIMPI');
  const [allocAmountIdr, setAllocAmountIdr] = useState(8500000);
  const [allocStatus, setAllocStatus] =
    useState<WaqfMaintenanceAllocation['status']>('Terealisasi');
  const [submittingAllocation, setSubmittingAllocation] = useState(false);

  // Official AIW Preview & Download State
  const [previewContribution, setPreviewContribution] = useState<WaqfContribution | null>(null);
  const [downloadingCertId, setDownloadingCertId] = useState<string | null>(null);

  const summary = useMemo(() => {
    const collectedTotalIdr = programs.reduce((sum, p) => sum + p.collectedAmountIdr, 0);
    const targetTotalIdr = programs.reduce((sum, p) => sum + p.targetAmountIdr, 0);
    const disbursedTotalIdr = programs.reduce((sum, p) => sum + p.disbursedAmountIdr, 0);
    const availableEndowmentIdr = Math.max(0, collectedTotalIdr - disbursedTotalIdr);
    const verifiedDonors = contributions.filter((c) => c.status === 'TERVERIFIKASI').length;
    const realizedAllocations = allocations.filter((a) => a.status === 'Terealisasi').length;
    const progressPct = Math.round(
      (collectedTotalIdr / Math.max(1, targetTotalIdr)) * 100
    );

    return {
      collectedTotalIdr,
      targetTotalIdr,
      disbursedTotalIdr,
      availableEndowmentIdr,
      verifiedDonors,
      realizedAllocations,
      progressPct,
    };
  }, [programs, contributions, allocations]);

  const chartData = useMemo(
    () =>
      programs.map((p) => ({
        name: p.code,
        fullTitle: p.title,
        Terkumpul: p.collectedAmountIdr,
        Tersalurkan: p.disbursedAmountIdr,
        Saldo: Math.max(0, p.collectedAmountIdr - p.disbursedAmountIdr),
      })),
    [programs]
  );

  const filteredContributions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contributions.filter((item) => {
      const matchType = donorTypeFilter === 'ALL' || item.donorType === donorTypeFilter;
      const matchQuery =
        !q ||
        item.donorName.toLowerCase().includes(q) ||
        item.programTitle.toLowerCase().includes(q) ||
        item.certificateNo.toLowerCase().includes(q) ||
        (item.dedicatedTo || '').toLowerCase().includes(q);
      return matchType && matchQuery;
    });
  }, [contributions, donorTypeFilter, searchQuery]);

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allocations.filter((item) => {
      const matchZone =
        zoneFilter === 'ALL' || item.zone.toLowerCase().includes(zoneFilter.toLowerCase());
      const matchQuery =
        !q ||
        item.activity.toLowerCase().includes(q) ||
        item.zone.toLowerCase().includes(q) ||
        item.vendorOrTeam.toLowerCase().includes(q) ||
        item.programTitle.toLowerCase().includes(q);
      return matchZone && matchQuery;
    });
  }, [allocations, zoneFilter, searchQuery]);

  const openContributeForProgram = (programId: string) => {
    setSelectedProgramId(programId);
    setShowContributeModal(true);
  };

  const handleSubmitContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amountIdr <= 0) return;
    setSubmittingContribution(true);
    try {
      await onContribute({
        programId: selectedProgramId,
        donorName: donorName.trim() || 'Wakif Dermawan',
        donorType,
        isAnonymous,
        dedicatedTo: dedicatedTo.trim() || undefined,
        paymentMethod,
        currencyPaid,
        amountIdr,
        donorPhone: donorPhone.trim() || undefined,
      });
      setShowContributeModal(false);
      setDonorName('');
      setDedicatedTo('');
      setDonorPhone('');
      setIsAnonymous(false);
    } finally {
      setSubmittingContribution(false);
    }
  };

  const handleSubmitAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocActivity.trim() || allocAmountIdr <= 0) return;
    setSubmittingAllocation(true);
    try {
      await onAllocate({
        programId: allocProgramId,
        zone: allocZone,
        activity: allocActivity.trim(),
        vendorOrTeam: allocVendor.trim() || 'Tim Lanskap & Perawatan Lahan SIMPI',
        amountIdr: allocAmountIdr,
        status: allocStatus,
      });
      setShowAllocateModal(false);
      setAllocActivity('');
    } finally {
      setSubmittingAllocation(false);
    }
  };

  const handleDownloadCertificate = async (item: WaqfContribution) => {
    setDownloadingCertId(item.id);
    try {
      const matchedProgram = programs.find((p) => p.id === item.programId);
      const { metadata } = await downloadOfficialAiwPdf({
        contribution: item,
        program: matchedProgram,
        currency,
      });

      onAuditExport?.({
        module: 'Akta Ikrar Wakaf Resmi (AIW)',
        format: 'PDF',
        reportId: metadata.reportId,
        recordCount: 1,
        filters: `AIW ${item.certificateNo}`,
      });
    } finally {
      setDownloadingCertId(null);
    }
  };

  const dateStamp = new Date().toISOString().slice(0, 10);
  const activeCount =
    activeTab === 'contributions'
      ? filteredContributions.length
      : filteredAllocations.length;
  const appliedFilters =
    activeTab === 'contributions'
      ? `Tab: Kontribusi Wakif · Jenis: ${donorTypeFilter === 'ALL' ? 'Semua' : donorTypeFilter} · Kurs: ${currency}`
      : `Tab: Penyaluran Pemeliharaan · Zona: ${zoneFilter === 'ALL' ? 'Semua' : zoneFilter} · Kurs: ${currency}`;

  const handleExportCsv = () => {
    const metadata = buildAuditMetadata({
      moduleCode: 'WQF',
      moduleName: 'Wakaf & Donasi Pemakaman',
      reportTitle:
        activeTab === 'contributions'
          ? 'Laporan Kontribusi Wakif & Donatur Pemakaman'
          : 'Laporan Penyaluran Dana Pemeliharaan Makam',
      appliedFilters,
      recordCount: activeCount,
      currency,
    });

    if (activeTab === 'contributions') {
      downloadCsv(
        `simpi-wakaf-kontribusi-${dateStamp}.csv`,
        [
          'ID',
          'No. Sertifikat AIW',
          'Tanggal',
          'Nama Wakif / Donatur',
          'Jenis Kontribusi',
          'Dedikasi / Atas Nama',
          'Program Wakaf',
          'Metode',
          'Mata Uang Bayar',
          `Nominal (${currency})`,
          'Status',
        ],
        filteredContributions.map((c) => [
          c.id,
          c.certificateNo,
          c.date,
          c.donorName,
          c.donorType,
          c.dedicatedTo || '-',
          c.programTitle,
          c.paymentMethod,
          c.currencyPaid,
          formatCurrency(c.amountIdr, currency),
          c.status,
        ]),
        metadata
      );
    } else {
      downloadCsv(
        `simpi-wakaf-penyaluran-${dateStamp}.csv`,
        [
          'ID Penyaluran',
          'Tanggal',
          'Program Sumber',
          'Zona Makam',
          'Aktivitas Pemeliharaan',
          'Pelaksana / Mitra',
          `Nominal (${currency})`,
          'Status',
        ],
        filteredAllocations.map((a) => [
          a.id,
          a.date,
          a.programTitle,
          a.zone,
          a.activity,
          a.vendorOrTeam,
          formatCurrency(a.amountIdr, currency),
          a.status,
        ]),
        metadata
      );
    }

    onAuditExport?.({
      module: 'Wakaf & Donasi',
      format: 'CSV',
      reportId: metadata.reportId,
      recordCount: activeCount,
      filters: appliedFilters,
    });
  };

  const handleExportExcel = () => {
    const metadata = buildAuditMetadata({
      moduleCode: 'WQF',
      moduleName: 'Wakaf & Donasi Pemakaman',
      reportTitle:
        activeTab === 'contributions'
          ? 'Buku Kontribusi Wakif & Donatur'
          : 'Buku Penyaluran Pemeliharaan Makam',
      appliedFilters,
      recordCount: activeCount,
      currency,
    });

    if (activeTab === 'contributions') {
      downloadExcelSheet(
        `simpi-wakaf-kontribusi-${dateStamp}.xlsx`,
        'Kontribusi Wakaf',
        [
          'ID',
          'No. Sertifikat AIW',
          'Tanggal',
          'Nama Wakif / Donatur',
          'Jenis Kontribusi',
          'Dedikasi / Atas Nama',
          'Program Wakaf',
          'Metode',
          'Mata Uang Bayar',
          `Nominal (${currency})`,
          'Status',
        ],
        filteredContributions.map((c) => [
          c.id,
          c.certificateNo,
          c.date,
          c.donorName,
          c.donorType,
          c.dedicatedTo || '-',
          c.programTitle,
          c.paymentMethod,
          c.currencyPaid,
          formatCurrency(c.amountIdr, currency),
          c.status,
        ]),
        metadata
      );
    } else {
      downloadExcelSheet(
        `simpi-wakaf-penyaluran-${dateStamp}.xlsx`,
        'Penyaluran Pemeliharaan',
        [
          'ID Penyaluran',
          'Tanggal',
          'Program Sumber',
          'Zona Makam',
          'Aktivitas Pemeliharaan',
          'Pelaksana / Mitra',
          `Nominal (${currency})`,
          'Status',
        ],
        filteredAllocations.map((a) => [
          a.id,
          a.date,
          a.programTitle,
          a.zone,
          a.activity,
          a.vendorOrTeam,
          formatCurrency(a.amountIdr, currency),
          a.status,
        ]),
        metadata
      );
    }

    onAuditExport?.({
      module: 'Wakaf & Donasi',
      format: 'EXCEL',
      reportId: metadata.reportId,
      recordCount: activeCount,
      filters: appliedFilters,
    });
  };

  const handleExportPdf = () => {
    const metadata = buildAuditMetadata({
      moduleCode: 'WQF',
      moduleName: 'Wakaf & Donasi Pemakaman',
      reportTitle:
        activeTab === 'contributions'
          ? 'Laporan Audit Kontribusi Wakaf & Donasi'
          : 'Laporan Audit Penyaluran Pemeliharaan Makam',
      appliedFilters,
      recordCount: activeCount,
      currency,
    });

    const summaryRows = [
      { label: 'Total Wakaf Terhimpun', value: formatCurrency(summary.collectedTotalIdr, currency) },
      {
        label: 'Saldo Dana Abadi Tersedia',
        value: formatCurrency(summary.availableEndowmentIdr, currency),
      },
      {
        label: 'Total Penyaluran Perawatan',
        value: formatCurrency(summary.disbursedTotalIdr, currency),
      },
    ];

    if (activeTab === 'contributions') {
      downloadPdfReport({
        filename: `simpi-wakaf-kontribusi-${dateStamp}.pdf`,
        title: 'Laporan Transparansi Kontribusi Wakaf & Donasi Pemakaman',
        subtitle: `Rekapitulasi penerimaan wakaf abadi, infaq pemeliharaan, dan akta AIW (${currency})`,
        metadata,
        orientation: 'landscape',
        summaryRows,
        headers: [
          'Sertifikat',
          'Tanggal',
          'Wakif / Donatur',
          'Jenis',
          'Program Wakaf',
          'Dedikasi',
          `Nominal (${currency})`,
          'Status',
        ],
        rows: filteredContributions.map((c) => [
          c.certificateNo,
          c.date,
          c.donorName,
          c.donorType,
          c.programTitle,
          c.dedicatedTo || '-',
          formatCurrency(c.amountIdr, currency),
          c.status,
        ]),
      });
    } else {
      downloadPdfReport({
        filename: `simpi-wakaf-penyaluran-${dateStamp}.pdf`,
        title: 'Laporan Realisasi Penyaluran Dana Pemeliharaan Makam',
        subtitle: `Audit penggunaan dana wakaf untuk pemeliharaan infrastruktur makam jangka panjang (${currency})`,
        metadata,
        orientation: 'landscape',
        summaryRows,
        headers: [
          'ID',
          'Tanggal',
          'Program Sumber',
          'Zona Makam',
          'Aktivitas Pemeliharaan',
          'Pelaksana / Mitra',
          `Nominal (${currency})`,
          'Status',
        ],
        rows: filteredAllocations.map((a) => [
          a.id,
          a.date,
          a.programTitle,
          a.zone,
          a.activity,
          a.vendorOrTeam,
          formatCurrency(a.amountIdr, currency),
          a.status,
        ]),
      });
    }

    onAuditExport?.({
      module: 'Wakaf & Donasi',
      format: 'PDF',
      reportId: metadata.reportId,
      recordCount: activeCount,
      filters: appliedFilters,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Wakaf &amp; Donasi Pemakaman
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pengelolaan dana abadi, infaq pemeliharaan fasilitas makam jangka panjang, dan akta ikrar wakaf transparan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ExportMenuButton
            label="Ekspor Wakaf"
            recordCount={activeCount}
            appliedFilters={appliedFilters}
            onExportPdf={handleExportPdf}
            onExportExcel={handleExportExcel}
            onExportCsv={handleExportCsv}
          />
          <button
            type="button"
            onClick={() => {
              setAllocProgramId(programs[0]?.id || 'WQF-01');
              setShowAllocateModal(true);
            }}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Wrench className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Catat Penyaluran Perawatan</span>
          </button>
          <button
            type="button"
            onClick={() => openContributeForProgram(programs[0]?.id || 'WQF-01')}
            className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Salurkan Wakaf / Donasi</span>
          </button>
        </div>
      </div>

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Dana Terhimpun</span>
            <Landmark className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(summary.collectedTotalIdr, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {summary.progressPct}%
            </span>{' '}
            dari target agregat dana abadi
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Saldo Dana Abadi Aktif</span>
            <Wallet className="h-4 w-4 text-sky-700 dark:text-sky-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatCurrency(summary.availableEndowmentIdr, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cadangan pemeliharaan 10–50 tahun
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Realisasi Pemeliharaan</span>
            <Sprout className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {formatCurrency(summary.disbursedTotalIdr, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{summary.realizedAllocations}</span> kegiatan perawatan terealisasi
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Wakif &amp; Donatur Terverifikasi</span>
            <Users className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {summary.verifiedDonors}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Terbit Akta Ikrar Wakaf digital (AIW)
          </p>
        </div>
      </div>

      {/* Endowment Programs Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
            Program Wakaf &amp; Dana Abadi Pemeliharaan
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {programs.length} program aktif
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {programs.map((program) => {
            const pct = Math.min(
              100,
              Math.round((program.collectedAmountIdr / Math.max(1, program.targetAmountIdr)) * 100)
            );
            const balanceIdr = Math.max(0, program.collectedAmountIdr - program.disbursedAmountIdr);

            return (
              <div
                key={program.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {program.code}
                      </span>
                      {' · '}
                      {program.category}
                      {' · '}
                      Horizon {program.endowmentHorizonYears} Thn
                    </span>
                    <span
                      className={`font-semibold ${
                        program.status === 'Tercapai'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : program.status === 'Prioritas'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-sky-700 dark:text-sky-400'
                      }`}
                    >
                      {program.status}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {program.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {program.description}
                    </p>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Cakupan Manfaat: <span className="font-medium text-slate-700 dark:text-slate-300">{program.beneficiaryScope}</span>
                  </p>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(program.collectedAmountIdr, currency)}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        Target {formatCurrency(program.targetAmountIdr, currency)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          program.status === 'Tercapai'
                            ? 'bg-emerald-600'
                            : program.status === 'Prioritas'
                              ? 'bg-amber-600'
                              : 'bg-emerald-700'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Tersalurkan:{' '}
                        <strong className="font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                          {formatCurrency(program.disbursedAmountIdr, currency)}
                        </strong>
                      </span>
                      <span>
                        Saldo:{' '}
                        <strong className="font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {formatCurrency(balanceIdr, currency)}
                        </strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openContributeForProgram(program.id)}
                      className="h-8 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Salurkan ke Program Ini
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chart + Governance Transparency Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Grafik Penghimpunan vs Penyaluran Dana Wakaf
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Perbandingan dana terhimpun, realisasi perawatan, dan saldo abadi per program ({currency})
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000000)}jt`}
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value), currency)}
                  labelFormatter={(label) => {
                    const found = chartData.find((c) => c.name === label);
                    return found ? `${label} — ${found.fullTitle}` : String(label);
                  }}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Terkumpul" fill="#047857" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Tersalurkan" fill="#d97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Saldo" fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
              <Award className="h-4 w-4" />
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Tata Kelola Wakaf Amanah
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Seluruh dana wakaf dikelola dalam pos rekening terpisah dari operasional komersial untuk menjamin keberlanjutan taman makam, air bersih, penerangan surya, dan subsidi dhuafa hingga 50 tahun ke depan.
            </p>

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-slate-700 dark:text-slate-300">
                  <strong>Akta Ikrar Wakaf Digital (AIW):</strong> Setiap wakif menerima nomor sertifikat terenkripsi &amp; dapat diunduh sebagai PDF resmi.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-slate-700 dark:text-slate-300">
                  <strong>Niat Atas Nama Almarhum:</strong> Mendukung dedikasi infaq &amp; wakaf atas nama keluarga yang telah wafat.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span className="text-slate-700 dark:text-slate-300">
                  <strong>Selaras SDGs 11, 16 &amp; 17:</strong> Menjaga ruang hijau pemakaman tetap bersih, sederhana, dan akuntabel.
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openContributeForProgram(programs[0]?.id || 'WQF-01')}
            className="w-full h-9 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Terbitkan Akta Ikrar Wakaf Baru
          </button>
        </div>
      </div>

      {/* 2-Tab Ledger */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('contributions')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'contributions'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Buku Kontribusi Wakif &amp; Donatur ({filteredContributions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('allocations')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'allocations'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Penyaluran Pemeliharaan Jangka Panjang ({filteredAllocations.length})
            </button>
          </div>

          {activeTab === 'contributions' ? (
            <select
              aria-label="Filter jenis kontribusi"
              value={donorTypeFilter}
              onChange={(e) => setDonorTypeFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="ALL">Semua Jenis Kontribusi</option>
              <option value="Wakaf Abadi (Wakif)">Wakaf Abadi (Wakif)</option>
              <option value="Infaq Pemeliharaan">Infaq Pemeliharaan</option>
              <option value="Sedekah Jariyah">Sedekah Jariyah</option>
            </select>
          ) : (
            <select
              aria-label="Filter zona penyaluran"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 focus:outline-none"
            >
              <option value="ALL">Semua Zona Pemakaman</option>
              <option value="Blok A">Blok A - Raudhah</option>
              <option value="Blok B">Blok B - Al-Firdaus</option>
              <option value="Blok C">Blok C - As-Salam</option>
              <option value="Blok D">Blok D - Wakaf Umat</option>
              <option value="Masjid">Masjid &amp; Jalur Utama</option>
            </select>
          )}
        </div>

        {activeTab === 'contributions' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-semibold">Sertifikat &amp; Tanggal</th>
                  <th className="py-3 px-4 font-semibold">Wakif / Donatur &amp; Dedikasi</th>
                  <th className="py-3 px-4 font-semibold">Program Wakaf</th>
                  <th className="py-3 px-4 font-semibold">Metode</th>
                  <th className="py-3 px-4 font-semibold text-right">Nominal ({currency})</th>
                  <th className="py-3 px-4 font-semibold text-right">Akta AIW</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredContributions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      Tidak ada catatan kontribusi wakaf yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredContributions.map((c) => (
                    <tr
                      key={c.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {c.certificateNo}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {c.date}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {c.donorName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {c.donorType}
                          {c.dedicatedTo ? ` · ${c.dedicatedTo}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-xs">
                        {c.programTitle}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 dark:text-slate-400">
                        {c.paymentMethod} ·{' '}
                        <span className="font-mono">{c.currencyPaid}</span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatCurrency(c.amountIdr, currency)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewContribution(c)}
                            title="Pratinjau & Verifikasi QR Akta AIW"
                            className="h-7 px-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <QrCode className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                            <span className="hidden sm:inline">QR</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingCertId === c.id}
                            onClick={() => handleDownloadCertificate(c)}
                            className="h-7 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <FileCheck2 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                            <span>
                              {downloadingCertId === c.id ? 'Membuat...' : 'Unduh AIW PDF'}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-semibold">ID &amp; Tanggal</th>
                  <th className="py-3 px-4 font-semibold">Zona Pemakaman</th>
                  <th className="py-3 px-4 font-semibold">Aktivitas Pemeliharaan</th>
                  <th className="py-3 px-4 font-semibold">Sumber Program</th>
                  <th className="py-3 px-4 font-semibold">Pelaksana / Mitra</th>
                  <th className="py-3 px-4 font-semibold text-right">Nominal ({currency})</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredAllocations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      Tidak ada catatan penyaluran pemeliharaan pada zona yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredAllocations.map((a) => (
                    <tr
                      key={a.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {a.id}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {a.date}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-900 dark:text-slate-100">
                        {a.zone}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-sm">
                        {a.activity}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-xs">
                        {a.programTitle}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                        {a.vendorOrTeam}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(a.amountIdr, currency)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            a.status === 'Terealisasi'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Salurkan Wakaf / Donasi */}
      {showContributeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Salurkan Wakaf &amp; Donasi Pemeliharaan
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menerbitkan Sertifikat Akta Ikrar Wakaf (AIW) terenkripsi otomatis
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowContributeModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal wakaf"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitContribution} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Program Wakaf Tujuan
                </label>
                <select
                  value={selectedProgramId}
                  onChange={(e) => setSelectedProgramId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Akad / Jenis Kontribusi
                  </label>
                  <select
                    value={donorType}
                    onChange={(e) =>
                      setDonorType(e.target.value as WaqfContribution['donorType'])
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Wakaf Abadi (Wakif)">Wakaf Abadi (Wakif)</option>
                    <option value="Infaq Pemeliharaan">Infaq Pemeliharaan</option>
                    <option value="Sedekah Jariyah">Sedekah Jariyah</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WhatsApp Wakif (Opsional)
                  </label>
                  <input
                    type="text"
                    value={donorPhone}
                    onChange={(e) => setDonorPhone(e.target.value)}
                    placeholder="+62812-xxxx-xxxx"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Wakif / Donatur
                </label>
                <input
                  type="text"
                  value={donorName}
                  onChange={(e) => setDonorName(e.target.value)}
                  disabled={isAnonymous}
                  required={!isAnonymous}
                  placeholder={isAnonymous ? 'Hamba Allah (Wakif Anonim)' : 'Contoh: Keluarga H. Sulaiman Mansur'}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Sembunyikan nama di daftar publik (Hamba Allah / Anonim)</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Niat / Dedikasi Atas Nama Almarhum (Opsional)
                </label>
                <input
                  type="text"
                  value={dedicatedTo}
                  onChange={(e) => setDedicatedTo(e.target.value)}
                  placeholder="Contoh: Atas nama Alm. H. Ahmad Subandi bin H. Mansur (Blok A-01)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Nominal Wakaf / Donasi (IDR)
                  </label>
                  {currency !== 'IDR' && (
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ≈ {formatCurrency(amountIdr, currency)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PRESET_AMOUNTS_IDR.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmountIdr(preset)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-mono font-semibold tabular-nums cursor-pointer transition-colors ${
                        amountIdr === preset
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {preset >= 1000000 ? `Rp ${preset / 1000000} jt` : `Rp ${preset / 1000} rb`}
                    </button>
                  ))}
                </div>

                <input
                  type="number"
                  min={50000}
                  step={50000}
                  required
                  value={amountIdr}
                  onChange={(e) => setAmountIdr(Math.max(0, Number(e.target.value)))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Metode Pembayaran
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) =>
                      setPaymentMethod(
                        e.target.value as FinancialTransaction['paymentMethod']
                      )
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="VA Syariah">VA Syariah</option>
                    <option value="QRIS">QRIS</option>
                    <option value="Transfer Bank">Transfer Bank</option>
                    <option value="Kartu Global">Kartu Global</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Mata Uang Asal
                  </label>
                  <select
                    value={currencyPaid}
                    onChange={(e) => setCurrencyPaid(e.target.value as CurrencyCode)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="IDR">IDR</option>
                    <option value="SGD">SGD</option>
                    <option value="MYR">MYR</option>
                    <option value="SAR">SAR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowContributeModal(false)}
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingContribution || amountIdr <= 0}
                  className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submittingContribution
                    ? 'Memverifikasi Ikrar Wakaf...'
                    : 'Verifikasi & Terbitkan AIW'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Catat Penyaluran Pemeliharaan */}
      {showAllocateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Catat Penyaluran Pemeliharaan Jangka Panjang
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Alokasi dana wakaf untuk perawatan fasilitas, taman, dan infrastruktur makam
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllocateModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Tutup modal penyaluran"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAllocation} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Sumber Program Dana Wakaf
                </label>
                <select
                  value={allocProgramId}
                  onChange={(e) => setAllocProgramId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Zona Pemakaman
                  </label>
                  <select
                    value={allocZone}
                    onChange={(e) => setAllocZone(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {ZONE_OPTIONS.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Status Penyaluran
                  </label>
                  <select
                    value={allocStatus}
                    onChange={(e) =>
                      setAllocStatus(e.target.value as WaqfMaintenanceAllocation['status'])
                    }
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="Terealisasi">Terealisasi</option>
                    <option value="Dijadwalkan">Dijadwalkan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi Aktivitas Pemeliharaan
                </label>
                <textarea
                  rows={2}
                  required
                  value={allocActivity}
                  onChange={(e) => setAllocActivity(e.target.value)}
                  placeholder="Contoh: Perbaikan saluran drainase sisi timur, pemupukan rumput gajah mini, dan pengecatan pagar blok."
                  className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tim Pelaksana / Vendor
                  </label>
                  <input
                    type="text"
                    required
                    value={allocVendor}
                    onChange={(e) => setAllocVendor(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nominal Anggaran (IDR)
                  </label>
                  <input
                    type="number"
                    min={100000}
                    step={100000}
                    required
                    value={allocAmountIdr}
                    onChange={(e) => setAllocAmountIdr(Math.max(0, Number(e.target.value)))}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAllocateModal(false)}
                  className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingAllocation || !allocActivity.trim() || allocAmountIdr <= 0}
                  className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {submittingAllocation ? 'Menyimpan Penyaluran...' : 'Simpan Realisasi Penyaluran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AiwVerificationModal
        open={Boolean(previewContribution)}
        onClose={() => setPreviewContribution(null)}
        contribution={previewContribution}
        program={programs.find((p) => p.id === previewContribution?.programId)}
        currency={currency}
        onDownloaded={onAuditExport}
      />
    </div>
  );
};
