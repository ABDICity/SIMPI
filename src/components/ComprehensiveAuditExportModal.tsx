import React, { useMemo, useState } from 'react';
import { CheckSquare, FileSpreadsheet, FileText, ShieldCheck, Square, X } from 'lucide-react';
import { CurrencyCode, SimpiDataSnapshot } from '../types/simpi';
import {
  ComprehensiveExportSections,
  generateComprehensiveExcel,
  generateComprehensivePdf,
} from '../utils/comprehensiveExport';

interface ComprehensiveAuditExportModalProps {
  open: boolean;
  onClose: () => void;
  data: SimpiDataSnapshot;
  currency: CurrencyCode;
  onAuditExport?: (payload: {
    module: string;
    format: 'PDF' | 'CSV' | 'EXCEL';
    reportId: string;
    recordCount: number;
    filters: string;
  }) => void;
}

const SECTION_META: Array<{
  key: keyof ComprehensiveExportSections;
  title: string;
  detail: string;
}> = [
  {
    key: 'executive',
    title: 'Ringkasan Eksekutif & Kesehatan KPI',
    detail: 'Evaluasi target KPI bulanan & okupansi blok makam GIS',
  },
  {
    key: 'finance',
    title: 'Laporan Keuangan, Laba Rugi & Neraca Wakaf',
    detail: 'Buku kas transaksi terverifikasi, surplus & aset wakaf',
  },
  {
    key: 'funeral',
    title: 'Pemulasaran Jenazah & Verifikasi Dukcapil',
    detail: 'Kasus aktif/arsip, tahapan syariah, NIK & hash SHA-256',
  },
  {
    key: 'gis',
    title: 'Inventarisasi Spasial Kavling Makam GIS',
    detail: 'Koordinat GPS, orientasi Kiblat 295.14° & status Blok A–D',
  },
  {
    key: 'inventory',
    title: 'Persediaan Perlengkapan & Valuasi Stok',
    detail: 'SKU perlengkapan higienis, ambang batas & nilai persediaan',
  },
  {
    key: 'auditSdgs',
    title: 'Jejak Audit Keamanan, RBAC & Kepatuhan SDGs',
    detail: 'Log aktivitas AES-256-GCM, 2FA/Passkey & indikator SDGs',
  },
];

export const ComprehensiveAuditExportModal: React.FC<ComprehensiveAuditExportModalProps> = ({
  open,
  onClose,
  data,
  currency,
  onAuditExport,
}) => {
  const [institutionName, setInstitutionName] = useState(
    'Yayasan Pengelola SIMPI — Global Islamicity'
  );
  const [auditorName, setAuditorName] = useState(
    'Ir. Ahmad Fauzan, M.M. (ahmad.fauzan@simpi.id)'
  );
  const [periodLabel, setPeriodLabel] = useState('Tahun Operasional 2026 (Periode Berjalan)');
  const [transparencyNote, setTransparencyNote] = useState(
    'Disusun untuk keperluan audit internal, akuntabilitas wakaf, dan keterbukaan publik lembaga.'
  );
  const [sections, setSections] = useState<ComprehensiveExportSections>({
    executive: true,
    finance: true,
    funeral: true,
    gis: true,
    inventory: true,
    auditSdgs: true,
  });

  const selectedCount = Object.values(sections).filter(Boolean).length;

  const estimatedCounts = useMemo(() => {
    let rows = 0;
    if (sections.executive) rows += 8;
    if (sections.finance) rows += data.transactions.length;
    if (sections.funeral) rows += data.cases.length;
    if (sections.gis) rows += data.plots.length;
    if (sections.inventory) rows += data.inventory.length;
    if (sections.auditSdgs) rows += data.auditLogs.length + data.users.length + 4;
    const sheets = 1 + (sections.finance ? 1 : 0) + (sections.funeral ? 1 : 0) + (sections.gis ? 1 : 0) + (sections.inventory ? 1 : 0) + (sections.auditSdgs ? 1 : 0);
    return { rows, sheets };
  }, [data, sections]);

  if (!open) return null;

  const toggleSection = (key: keyof ComprehensiveExportSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDownloadPdf = () => {
    if (selectedCount === 0) return;
    const result = generateComprehensivePdf({
      data,
      currency,
      institutionName: institutionName.trim() || 'SIMPI Global Islamicity',
      auditorName: auditorName.trim() || 'Auditor Internal SIMPI',
      periodLabel: periodLabel.trim() || 'Periode Berjalan',
      transparencyNote: transparencyNote.trim(),
      sections,
    });
    onAuditExport?.({
      module: 'Laporan Komprehensif Lembaga',
      format: 'PDF',
      reportId: result.metadata.reportId,
      recordCount: result.recordCount,
      filters: result.metadata.appliedFilters,
    });
    onClose();
  };

  const handleDownloadExcel = () => {
    if (selectedCount === 0) return;
    const result = generateComprehensiveExcel({
      data,
      currency,
      institutionName: institutionName.trim() || 'SIMPI Global Islamicity',
      auditorName: auditorName.trim() || 'Auditor Internal SIMPI',
      periodLabel: periodLabel.trim() || 'Periode Berjalan',
      transparencyNote: transparencyNote.trim(),
      sections,
    });
    onAuditExport?.({
      module: `Workbook Audit Komprehensif (${result.sheetCount} Sheet)`,
      format: 'EXCEL',
      reportId: result.metadata.reportId,
      recordCount: result.recordCount,
      filters: result.metadata.appliedFilters,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs no-print">
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
              <ShieldCheck className="h-4 w-4" />
              <span>Pusat Audit & Transparansi Lembaga SIMPI</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
              Ekspor Laporan Komprehensif (PDF & Excel)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup dialog ekspor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Lembaga / Unit Pengelola
              </label>
              <input
                type="text"
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Auditor / Penanggung Jawab
              </label>
              <input
                type="text"
                value={auditorName}
                onChange={(e) => setAuditorName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Periode Pelaporan
              </label>
              <input
                type="text"
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Catatan Pengesahan Transparansi
              </label>
              <input
                type="text"
                value={transparencyNote}
                onChange={(e) => setTransparencyNote(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Pilih Cakupan Modul Laporan ({selectedCount}/6 Seksi)
              </span>
              <button
                type="button"
                onClick={() => {
                  const allSelected = selectedCount === 6;
                  setSections({
                    executive: !allSelected,
                    finance: !allSelected,
                    funeral: !allSelected,
                    gis: !allSelected,
                    inventory: !allSelected,
                    auditSdgs: !allSelected,
                  });
                }}
                className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline cursor-pointer"
              >
                {selectedCount === 6 ? 'Kosongkan Semua' : 'Pilih Semua Seksi'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SECTION_META.map((sec) => {
                const checked = sections[sec.key];
                return (
                  <button
                    key={sec.key}
                    type="button"
                    onClick={() => toggleSection(sec.key)}
                    className={`p-3 rounded-lg border text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-600/50 dark:border-emerald-500/60'
                        : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-75'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {sec.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {sec.detail}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
            <span>
              Total Cakupan: <strong className="font-mono tabular-nums">{estimatedCounts.rows}</strong> rekaman ·{' '}
              <strong className="font-mono tabular-nums">{estimatedCounts.sheets}</strong> lembar kerja Excel (.xlsx)
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Checksum & Audit Trail tercatat otomatis
            </span>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={handleDownloadExcel}
            className="h-9 px-4 rounded-lg border border-emerald-700/40 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Unduh Workbook Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={handleDownloadPdf}
            className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Unduh Laporan PDF (.pdf)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
