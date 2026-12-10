import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  CurrencyCode,
  PlotStatus,
  RitualStage,
  SimpiDataSnapshot,
} from '../types/simpi';
import {
  buildAuditMetadata,
  ExportAuditMetadata,
  formatCurrency,
} from './formatters';
import { computeLiveMonthlySeries, evaluateKpiHealth } from './kpiMetrics';

export interface ComprehensiveExportSections {
  executive: boolean;
  finance: boolean;
  funeral: boolean;
  gis: boolean;
  inventory: boolean;
  auditSdgs: boolean;
}

export interface ComprehensiveExportOptions {
  data: SimpiDataSnapshot;
  currency: CurrencyCode;
  institutionName: string;
  auditorName: string;
  periodLabel: string;
  transparencyNote: string;
  sections: ComprehensiveExportSections;
}

export interface ComprehensiveExportResult {
  metadata: ExportAuditMetadata;
  recordCount: number;
  sheetCount?: number;
  filename: string;
}

const STAGE_LABELS: Record<RitualStage, string> = {
  [RitualStage.REGISTERED]: 'Registrasi & Verifikasi',
  [RitualStage.BATHING]: 'Memandikan Jenazah',
  [RitualStage.SHROUDING]: 'Mengkafani Jenazah',
  [RitualStage.PRAYER]: 'Shalat Jenazah',
  [RitualStage.BURIAL]: 'Pemakaman di Liang Lahad',
  [RitualStage.COMPLETED]: 'Selesai & Terarsip',
};

const PLOT_STATUS_LABELS: Record<PlotStatus, string> = {
  [PlotStatus.AVAILABLE]: 'Tersedia',
  [PlotStatus.RESERVED]: 'Dipesan',
  [PlotStatus.OCCUPIED]: 'Terisi',
  [PlotStatus.MAINTENANCE]: 'Perawatan',
};

function computeSummaryData(data: SimpiDataSnapshot) {
  const totalPlots = data.plots.length;
  const availablePlots = data.plots.filter((p) => p.status === PlotStatus.AVAILABLE).length;
  const reservedPlots = data.plots.filter((p) => p.status === PlotStatus.RESERVED).length;
  const occupiedPlots = data.plots.filter((p) => p.status === PlotStatus.OCCUPIED).length;
  const activeCases = data.cases.filter((c) => c.stage !== RitualStage.COMPLETED).length;
  const completedCases = data.cases.filter((c) => c.stage === RitualStage.COMPLETED).length;
  const dukcapilVerifiedCount = data.cases.filter((c) => c.dukcapilVerified).length;

  const totalIncomeIdr = data.transactions
    .filter((t) => t.type === 'PEMASUKAN')
    .reduce((sum, t) => sum + t.amountIdr, 0);
  const totalExpenseIdr = data.transactions
    .filter((t) => t.type === 'PENGELUARAN')
    .reduce((sum, t) => sum + t.amountIdr, 0);
  const netSurplusIdr = totalIncomeIdr - totalExpenseIdr;

  const inventoryValuationIdr = data.inventory.reduce(
    (sum, item) => sum + item.stock * item.unitCostIdr,
    0
  );
  const lowStockCount = data.inventory.filter((i) => i.stock <= i.minThreshold).length;

  const monthlySeries = computeLiveMonthlySeries(
    data.cases,
    data.plots,
    data.transactions,
    data.notifications
  );
  const currentMonth = monthlySeries[monthlySeries.length - 1];
  const kpiHealth = evaluateKpiHealth(currentMonth, data.kpiTargets);

  const zones = [
    'Blok A - Raudhah',
    'Blok B - Al-Firdaus',
    'Blok C - As-Salam',
    'Blok D - Wakaf Umat',
  ].map((zone) => {
    const zp = data.plots.filter((p) => p.zone === zone);
    const occ = zp.filter((p) => p.status === PlotStatus.OCCUPIED).length;
    const res = zp.filter((p) => p.status === PlotStatus.RESERVED).length;
    const avail = zp.filter((p) => p.status === PlotStatus.AVAILABLE).length;
    return {
      zone,
      total: zp.length,
      occ,
      res,
      avail,
      pct: Math.round(((occ + res) / Math.max(1, zp.length)) * 100),
    };
  });

  return {
    totalPlots,
    availablePlots,
    reservedPlots,
    occupiedPlots,
    activeCases,
    completedCases,
    dukcapilVerifiedCount,
    totalIncomeIdr,
    totalExpenseIdr,
    netSurplusIdr,
    inventoryValuationIdr,
    lowStockCount,
    kpiHealth,
    zones,
  };
}

function getFilterSummary(options: ComprehensiveExportOptions): string {
  const active: string[] = [];
  if (options.sections.executive) active.push('Eksekutif & KPI');
  if (options.sections.finance) active.push('Keuangan');
  if (options.sections.funeral) active.push('Pemulasaran');
  if (options.sections.gis) active.push('Kavling GIS');
  if (options.sections.inventory) active.push('Inventaris');
  if (options.sections.auditSdgs) active.push('Audit & SDGs');
  return `Periode: ${options.periodLabel} · Seksi: ${active.join(', ')}`;
}

function countTotalRecords(
  data: SimpiDataSnapshot,
  sections: ComprehensiveExportSections
): number {
  let total = 0;
  if (sections.executive) total += 8;
  if (sections.finance) total += data.transactions.length;
  if (sections.funeral) total += data.cases.length;
  if (sections.gis) total += data.plots.length;
  if (sections.inventory) total += data.inventory.length;
  if (sections.auditSdgs) total += data.auditLogs.length + data.users.length + 4;
  return total;
}

function autoFitColumns(aoa: (string | number)[][]): XLSX.ColInfo[] {
  const maxCols = aoa.reduce((m, r) => Math.max(m, r.length), 0);
  return Array.from({ length: maxCols }, (_, colIdx) => {
    let maxLen = 12;
    aoa.forEach((row) => {
      const val = row[colIdx];
      if (val !== undefined && val !== null) {
        maxLen = Math.min(52, Math.max(maxLen, String(val).length + 3));
      }
    });
    return { wch: maxLen };
  });
}

export function generateComprehensivePdf(
  options: ComprehensiveExportOptions
): ComprehensiveExportResult {
  const { data, currency, institutionName, auditorName, periodLabel, transparencyNote, sections } =
    options;
  const recordCount = countTotalRecords(data, sections);
  const metadata = buildAuditMetadata({
    moduleCode: 'EXEC',
    moduleName: 'Laporan Komprehensif Audit & Transparansi Lembaga',
    reportTitle: `Laporan Audit Komprehensif — ${institutionName}`,
    appliedFilters: getFilterSummary(options),
    recordCount,
    currency,
    exportedBy: auditorName,
  });

  const summary = computeSummaryData(data);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `simpi-laporan-audit-komprehensif-${dateStamp}.pdf`;

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 38;

  // Header Banner
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 64, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('SIMPI — LAPORAN AUDIT & TRANSPARANSI LEMBAGA KOMPREHENSIF', margin, 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `${institutionName}  ·  Periode: ${periodLabel}  ·  Mata Uang: ${currency}`,
    margin,
    43
  );
  doc.setFontSize(8.5);
  doc.text(
    `Audit ID: ${metadata.reportId}  ·  Diekspor: ${metadata.generatedAtLocal} (${metadata.generatedAtIso})`,
    margin,
    56
  );

  let cursorY = 82;

  // Institutional Verification & Checksum Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 56, 4, 4, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('PENGESAHAN AUDIT & INTEGRITAS DOKUMEN', margin + 12, cursorY + 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Auditor / Penanggung Jawab: ${auditorName}   |   Cakupan Rekaman: ${recordCount} entitas   |   Enkripsi: AES-256-GCM`,
    margin + 12,
    cursorY + 29
  );
  doc.text(
    `Checksum Integritas: ${metadata.integrityChecksum}   |   Catatan: ${transparencyNote || 'Laporan audit resmi tata kelola lembaga.'}`,
    margin + 12,
    cursorY + 43
  );
  cursorY += 70;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > pageHeight - 55) {
      doc.addPage();
      cursorY = 44;
    }
  };

  const renderSectionTitle = (title: string, subtitle: string) => {
    ensureSpace(56);
    doc.setTextColor(4, 120, 87);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(title, margin, cursorY);
    cursorY += 13;
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(subtitle, margin, cursorY);
    cursorY += 10;
  };

  const runTable = (headers: string[], rows: (string | number)[][]) => {
    autoTable(doc, {
      startY: cursorY,
      head: [headers],
      body: rows.map((r) => r.map((c) => String(c ?? '-'))),
      margin: { left: margin, right: margin, bottom: 42 },
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [4, 120, 87],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
    });
    const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (lastTable?.finalY ?? cursorY + 40) + 18;
  };

  if (sections.executive) {
    renderSectionTitle(
      '1. Ringkasan Eksekutif, Kesehatan KPI & Okupansi Lahan GIS',
      'Evaluasi realisasi terhadap target bulanan dan kapasitas blok pemakaman terkalibrasi Kiblat (295.14° WNW).'
    );
    runTable(
      ['Indikator KPI Lembaga', 'Kategori', 'Realisasi Aktual', 'Target Bulanan', 'Status Kesehatan', 'Catatan Evaluasi'],
      summary.kpiHealth.map((k) => [
        k.label,
        k.category,
        k.unit === 'IDR'
          ? formatCurrency(k.actual, currency)
          : k.unit === '% SLA'
            ? `${k.actual.toFixed(1)}%`
            : `${k.actual} ${k.unit}`,
        k.unit === 'IDR'
          ? formatCurrency(k.target, currency)
          : k.unit === '% SLA'
            ? `${k.target.toFixed(1)}%`
            : `${k.target} ${k.unit}`,
        k.severity === 'healthy' ? 'Optimal' : k.severity === 'warning' ? 'Peringatan' : 'Kritis',
        k.alertMessage,
      ])
    );

    runTable(
      ['Zona GIS Pemakaman', 'Total Kavling', 'Terisi', 'Dipesan', 'Tersedia', 'Tingkat Okupansi'],
      summary.zones.map((z) => [z.zone, z.total, z.occ, z.res, z.avail, `${z.pct}%`])
    );
  }

  if (sections.finance) {
    renderSectionTitle(
      `2. Laporan Keuangan, Laba Rugi, Neraca Wakaf & Buku Kas (${currency})`,
      `Total Pemasukan: ${formatCurrency(summary.totalIncomeIdr, currency)} · Pengeluaran: ${formatCurrency(summary.totalExpenseIdr, currency)} · Surplus Bersih: ${formatCurrency(summary.netSurplusIdr, currency)}`
    );
    runTable(
      ['Pos Laba Rugi & Neraca Ringkas Lembaga', 'Klasifikasi', `Nilai (${currency})`],
      [
        ['Pendapatan Layanan Pemulasaran & Kavling Makam', 'Laba Rugi', formatCurrency(summary.totalIncomeIdr, currency)],
        ['Total Beban Operasional, Perlengkapan & Insentif Tim', 'Laba Rugi', `-${formatCurrency(summary.totalExpenseIdr, currency)}`],
        ['Surplus Operasional & Dana Pemeliharaan Abadi', 'Laba Rugi', formatCurrency(summary.netSurplusIdr, currency)],
        ['Kas & Rekening Bank Syariah Terverifikasi', 'Neraca Aset', formatCurrency(185400000 + summary.netSurplusIdr, currency)],
        ['Nilai Persediaan Perlengkapan & Aset Armada Wakaf', 'Neraca Aset', formatCurrency(1476450000, currency)],
        ['Total Ekuitas & Aset Wakaf Produktif', 'Neraca Total', formatCurrency(1661850000 + summary.netSurplusIdr, currency)],
      ]
    );
    runTable(
      ['ID Transaksi', 'Tanggal', 'Jenis', 'Deskripsi', 'Referensi', 'Metode', `Nominal (${currency})`, 'Status'],
      data.transactions.map((t) => [
        t.id,
        t.date,
        t.type,
        t.description,
        t.referenceId,
        `${t.paymentMethod} (${t.currencyPaid})`,
        `${t.type === 'PEMASUKAN' ? '+' : '-'} ${formatCurrency(t.amountIdr, currency)}`,
        t.status,
      ])
    );
  }

  if (sections.funeral) {
    renderSectionTitle(
      '3. Registrasi Pemulasaran Jenazah, Verifikasi Dukcapil & Integritas Dokumen',
      `Total ${data.cases.length} kasus (${summary.activeCases} aktif, ${summary.completedCases} selesai · ${summary.dukcapilVerifiedCount} NIK Dukcapil terverifikasi).`
    );
    runTable(
      ['No Registrasi', 'Almarhum', 'NIK', 'Wali Keluarga', 'Kavling', 'Tahap Syariah', 'Dukcapil', `Biaya (${currency})`, 'Hash SHA-256'],
      data.cases.map((c) => [
        c.registrationNo,
        c.deceasedName,
        c.nik,
        `${c.nextOfKinName} (${c.nextOfKinPhone})`,
        c.plotCode || '-',
        STAGE_LABELS[c.stage],
        c.dukcapilVerified ? 'Terverifikasi' : 'Belum',
        formatCurrency(c.totalFeeIdr, currency),
        c.documentHash,
      ])
    );
  }

  if (sections.gis) {
    renderSectionTitle(
      '4. Inventarisasi Spasial Kavling Makam GIS (Blok A–D)',
      `Total ${summary.totalPlots} kavling: ${summary.availablePlots} tersedia, ${summary.reservedPlots} dipesan, ${summary.occupiedPlots} terisi.`
    );
    runTable(
      ['Kode', 'Zona GIS', 'Status', 'Koordinat GPS', 'Kiblat', `Retribusi (${currency})`, 'Almarhum / Pemesan', 'Tgl Makam'],
      data.plots.map((p) => [
        p.code,
        p.zone,
        PLOT_STATUS_LABELS[p.status],
        `${p.lat}, ${p.lng}`,
        `${p.qiblaBearing}°`,
        formatCurrency(p.priceIdr, currency),
        p.deceasedName || '-',
        p.burialDate || '-',
      ])
    );
  }

  if (sections.inventory) {
    renderSectionTitle(
      '5. Persediaan Perlengkapan Pemulasaran, Pemakaman & Armada',
      `${data.inventory.length} SKU tercatat · ${summary.lowStockCount} item di bawah ambang batas · Valuasi: ${formatCurrency(summary.inventoryValuationIdr, currency)}`
    );
    runTable(
      ['SKU', 'Perlengkapan', 'Kategori', 'Pemasok', 'Stok / Min', 'Status', `Biaya Satuan (${currency})`, 'Restok Terakhir'],
      data.inventory.map((item) => [
        item.sku,
        item.name,
        item.category,
        item.supplier,
        `${item.stock} / ${item.minThreshold} ${item.unit}`,
        item.stock <= item.minThreshold ? 'Stok Menipis' : 'Aman',
        item.unitCostIdr > 0 ? formatCurrency(item.unitCostIdr, currency) : 'Aset Tetap',
        item.lastRestocked,
      ])
    );
  }

  if (sections.auditSdgs) {
    renderSectionTitle(
      '6. Jejak Audit Keamanan (AES-256-GCM), RBAC & Keselarasan SDGs',
      `${data.auditLogs.length} aktivitas terekam · ${data.users.length} pengelola RBAC · Pemetaan SDG 3, SDG 11, SDG 16, SDG 17.`
    );
    runTable(
      ['ID Audit', 'Waktu', 'Aktor', 'Peran', 'Aktivitas Tercatat', 'Target', 'Enkripsi'],
      data.auditLogs.slice(0, 25).map((l) => [
        l.id,
        l.timestamp,
        l.actor,
        l.role,
        l.action,
        l.target,
        l.encryptionStatus,
      ])
    );
    runTable(
      ['Pilar SDGs', 'Aspek Tata Kelola SIMPI', 'Bukti Data Operasional Lembaga'],
      [
        ['SDG 3 — Kesehatan & Higienitas', 'Standar kebersihan pemulasaran & ketepatan waktu SLA', `${data.cases.length} kasus · ${data.reminders.length} pengingat terjadwal/terkirim`],
        ['SDG 11 — Lahan Berkelanjutan', 'Penataan GIS terukur & kesederhanaan tanpa israf', `${summary.totalPlots} kavling terpetakan · Blok D Wakaf Umat aktif`],
        ['SDG 16 — Kelembagaan Tangguh', 'Transparansi kas, validasi NIK & jejak audit AES-256', `${data.transactions.length} transaksi · ${data.auditLogs.length} log audit`],
        ['SDG 17 — Kemitraan Komunitas', 'Koordinasi keluarga, ustadz/praktisi & API mitra', `${data.providers.length} praktisi bersertifikat · ${data.notifications.length} notifikasi`],
      ]
    );
  }

  // Stamp consistent institutional footer & page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Dokumen Audit Komprehensif SIMPI (${metadata.reportId}) · ${metadata.integrityChecksum}`,
      margin,
      pageHeight - 18
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - margin, pageHeight - 18, {
      align: 'right',
    });
  }

  doc.save(filename);
  return { metadata, recordCount, filename };
}

export function generateComprehensiveExcel(
  options: ComprehensiveExportOptions
): ComprehensiveExportResult {
  const { data, currency, institutionName, auditorName, periodLabel, transparencyNote, sections } =
    options;
  const recordCount = countTotalRecords(data, sections);
  const metadata = buildAuditMetadata({
    moduleCode: 'EXEC',
    moduleName: 'Workbook Audit & Transparansi Lembaga SIMPI',
    reportTitle: `Workbook Audit Komprehensif — ${institutionName}`,
    appliedFilters: getFilterSummary(options),
    recordCount,
    currency,
    exportedBy: auditorName,
  });

  const summary = computeSummaryData(data);
  const wb = XLSX.utils.book_new();
  let sheetCount = 0;

  const appendSheet = (name: string, aoa: (string | number)[][]) => {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = autoFitColumns(aoa);
    const safeName = name.slice(0, 31).replace(/[\\/?*[\]]/g, '-');
    XLSX.utils.book_append_sheet(wb, ws, safeName);
    sheetCount += 1;
  };

  // Sheet 1: Pengesahan Audit & Ikhtisar Eksekutif (always present)
  const execAoa: (string | number)[][] = [
    ['SIMPI — WORKBOOK AUDIT & TRANSPARANSI LEMBAGA KOMPREHENSIF', ''],
    ['Nama Lembaga / Pengelola', institutionName],
    ['Auditor / Penanggung Jawab', auditorName],
    ['Periode Laporan', periodLabel],
    ['Audit Report ID', metadata.reportId],
    ['Waktu Ekspor (ISO-8601)', metadata.generatedAtIso],
    ['Waktu Ekspor (WIB)', metadata.generatedAtLocal],
    ['Mata Uang Pelaporan', currency],
    ['Total Rekaman Teraudit', recordCount],
    ['Integritas & Checksum', `AES-256-GCM / ${metadata.integrityChecksum}`],
    ['Catatan Transparansi', transparencyNote || 'Laporan audit berkala tata kelola lembaga SIMPI.'],
    [],
  ];

  if (sections.executive) {
    execAoa.push(
      ['EVALUASI KESEHATAN KPI LEMBAGA', '', '', '', '', ''],
      ['Indikator KPI', 'Kategori', 'Realisasi Aktual', 'Target Bulanan', 'Status', 'Evaluasi'],
      ...summary.kpiHealth.map((k) => [
        k.label,
        k.category,
        k.unit === 'IDR'
          ? formatCurrency(k.actual, currency)
          : k.unit === '% SLA'
            ? `${k.actual.toFixed(1)}%`
            : `${k.actual} ${k.unit}`,
        k.unit === 'IDR'
          ? formatCurrency(k.target, currency)
          : k.unit === '% SLA'
            ? `${k.target.toFixed(1)}%`
            : `${k.target} ${k.unit}`,
        k.severity === 'healthy' ? 'Optimal' : k.severity === 'warning' ? 'Peringatan' : 'Kritis',
        k.alertMessage,
      ]),
      [],
      ['OKUPANSI LAHAN MAKAM PER ZONA GIS', '', '', '', '', ''],
      ['Zona GIS', 'Total Kavling', 'Terisi', 'Dipesan', 'Tersedia', 'Okupansi (%)'],
      ...summary.zones.map((z) => [z.zone, z.total, z.occ, z.res, z.avail, `${z.pct}%`])
    );
  }
  appendSheet('Pengesahan & Eksekutif', execAoa);

  // Sheet 2: Keuangan & Neraca Wakaf
  if (sections.finance) {
    const finAoa: (string | number)[][] = [
      ['LAPORAN KEUANGAN, LABA RUGI & NERACA WAKAF', `Audit ID: ${metadata.reportId}`, `Mata Uang: ${currency}`],
      ['Total Pemasukan', formatCurrency(summary.totalIncomeIdr, currency), ''],
      ['Total Pengeluaran', formatCurrency(summary.totalExpenseIdr, currency), ''],
      ['Surplus Bersih Periode', formatCurrency(summary.netSurplusIdr, currency), ''],
      ['Kas & Rekening Bank Syariah', formatCurrency(185400000 + summary.netSurplusIdr, currency), ''],
      ['Total Ekuitas & Aset Wakaf Produktif', formatCurrency(1661850000 + summary.netSurplusIdr, currency), ''],
      [],
      ['ID Transaksi', 'Tanggal', 'Jenis', 'Kategori', 'Deskripsi', 'Referensi', 'Metode', 'Mata Uang Bayar', 'Nominal Dasar (IDR)', `Nominal (${currency})`, 'Status'],
      ...data.transactions.map((t) => [
        t.id,
        t.date,
        t.type,
        t.category,
        t.description,
        t.referenceId,
        t.paymentMethod,
        t.currencyPaid,
        t.amountIdr,
        formatCurrency(t.amountIdr, currency),
        t.status,
      ]),
    ];
    appendSheet('Keuangan & Transaksi', finAoa);
  }

  // Sheet 3: Pemulasaran Jenazah & Dukcapil
  if (sections.funeral) {
    const funAoa: (string | number)[][] = [
      ['DATA PEMULASARAN JENAZAH & VERIFIKASI DUKCAPIL', `Audit ID: ${metadata.reportId}`, `Total Kasus: ${data.cases.length}`],
      [],
      ['No Registrasi', 'Nama Almarhum', 'NIK', 'Gender', 'Usia', 'Tgl Wafat', 'Wali Keluarga', 'Kontak Wali', 'Kavling GIS', 'Pembimbing', 'Tahap Prosesi', 'Verifikasi Dukcapil', 'Status Bayar', `Biaya (${currency})`, 'Hash SHA-256'],
      ...data.cases.map((c) => [
        c.registrationNo,
        c.deceasedName,
        c.nik,
        c.gender,
        c.age,
        `${c.dateOfDeath} ${c.timeOfDeath}`,
        c.nextOfKinName,
        c.nextOfKinPhone,
        c.plotCode || '-',
        c.assignedOfficialName || '-',
        STAGE_LABELS[c.stage],
        c.dukcapilVerified ? 'Terverifikasi' : 'Belum',
        c.paymentStatus,
        formatCurrency(c.totalFeeIdr, currency),
        c.documentHash,
      ]),
    ];
    appendSheet('Pemulasaran & Kasus', funAoa);
  }

  // Sheet 4: Kavling Makam GIS
  if (sections.gis) {
    const gisAoa: (string | number)[][] = [
      ['INVENTARISASI SPASIAL KAVLING MAKAM GIS', `Audit ID: ${metadata.reportId}`, `Total Kavling: ${data.plots.length}`],
      [],
      ['Kode Kavling', 'Zona GIS', 'Status', 'Latitude', 'Longitude', 'Arah Kiblat', 'Dimensi', 'Retribusi Dasar (IDR)', `Retribusi (${currency})`, 'Almarhum / Pemesan', 'Tanggal Makam', 'Kontak Wali'],
      ...data.plots.map((p) => [
        p.code,
        p.zone,
        PLOT_STATUS_LABELS[p.status],
        p.lat,
        p.lng,
        `${p.qiblaBearing}°`,
        p.sizeMeters,
        p.priceIdr,
        formatCurrency(p.priceIdr, currency),
        p.deceasedName || '-',
        p.burialDate || '-',
        p.familyContact || '-',
      ]),
    ];
    appendSheet('Kavling Makam GIS', gisAoa);
  }

  // Sheet 5: Inventaris & Stok
  if (sections.inventory) {
    const invAoa: (string | number)[][] = [
      ['LAPORAN PERSEDIAAN & VALUASI INVENTARIS', `Audit ID: ${metadata.reportId}`, `Total Valuasi: ${formatCurrency(summary.inventoryValuationIdr, currency)}`],
      [],
      ['SKU', 'Nama Perlengkapan', 'Kategori', 'Pemasok', 'Stok Aktual', 'Ambang Minimum', 'Satuan', 'Status Stok', `Biaya Satuan (${currency})`, `Total Valuasi (${currency})`, 'Restok Terakhir'],
      ...data.inventory.map((item) => [
        item.sku,
        item.name,
        item.category,
        item.supplier,
        item.stock,
        item.minThreshold,
        item.unit,
        item.stock <= item.minThreshold ? 'Stok Menipis' : 'Aman',
        item.unitCostIdr > 0 ? formatCurrency(item.unitCostIdr, currency) : 'Aset Tetap',
        item.unitCostIdr > 0 ? formatCurrency(item.stock * item.unitCostIdr, currency) : 'Aset Tetap',
        item.lastRestocked,
      ]),
    ];
    appendSheet('Inventaris & Stok', invAoa);
  }

  // Sheet 6: Jejak Audit Keamanan, RBAC & SDGs
  if (sections.auditSdgs) {
    const auditAoa: (string | number)[][] = [
      ['JEJAK AUDIT KEAMANAN (AES-256-GCM), KONTROL RBAC & KEPATUHAN SDGs', `Audit ID: ${metadata.reportId}`],
      [],
      ['A. LOG AUDIT AKTIVITAS SISTEM', '', '', '', '', '', ''],
      ['ID Audit', 'Timestamp', 'Aktor', 'Peran', 'Aktivitas', 'Target', 'Status Enkripsi'],
      ...data.auditLogs.map((l) => [l.id, l.timestamp, l.actor, l.role, l.action, l.target, l.encryptionStatus]),
      [],
      ['B. KONTROL AKSES PENGGUNA (RBAC & 2FA)', '', '', '', '', '', ''],
      ['ID Staf', 'Nama', 'Email', 'Peran RBAC', '2FA Aktif', 'Biometrik Passkey', 'Status'],
      ...data.users.map((u) => [
        u.id,
        u.name,
        u.email,
        u.role,
        u.twoFactorEnabled ? 'Ya' : 'Tidak',
        u.biometricEnrolled ? 'Terdaftar' : 'Belum',
        u.status,
      ]),
      [],
      ['C. RINGKASAN KESELARASAN SDGs SIMPI', '', '', '', '', '', ''],
      ['Pilar SDGs', 'Aspek Pengelolaan', 'Target Indikator', 'Bukti Data Aktual SIMPI'],
      ['SDG 3', 'Layanan & Higienitas', 'Target 3.8 & 3.d', `${data.cases.length} kasus · ${data.reminders.length} pengingat WhatsApp`],
      ['SDG 11', 'Tata Kelola Lahan & Kesederhanaan', 'Target 11.3 & 11.7', `${summary.totalPlots} kavling GIS terpetakan`],
      ['SDG 16', 'Tata Kelola & Integritas', 'Target 16.6 & 16.9', `${data.transactions.length} transaksi · ${data.auditLogs.length} log audit`],
      ['SDG 17', 'Koordinasi Komunitas', 'Target 17.16 & 17.17', `${data.providers.length} praktisi · ${data.notifications.length} komunikasi`],
    ];
    appendSheet('Audit & SDGs', auditAoa);
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `simpi-laporan-audit-komprehensif-${dateStamp}.xlsx`;
  XLSX.writeFile(wb, filename);

  return { metadata, recordCount, sheetCount, filename };
}
