import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { CemeteryPlot, PlotStatus } from '../types/simpi';
import { buildAuditMetadata, ExportAuditMetadata } from './formatters';

export function buildPlotQrScanUrl(plotCode: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://simpi.islamicity.id';
  return `${origin}/?scan_plot=${encodeURIComponent(plotCode)}`;
}

export async function generatePlotQrDataUrl(plotCode: string): Promise<{
  scanUrl: string;
  qrDataUrl: string;
}> {
  const scanUrl = buildPlotQrScanUrl(plotCode);
  const qrDataUrl = await QRCode.toDataURL(scanUrl, {
    width: 280,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#064e3b',
      light: '#ffffff',
    },
  });
  return { scanUrl, qrDataUrl };
}

function getStatusText(status: PlotStatus): string {
  switch (status) {
    case PlotStatus.AVAILABLE:
      return 'TERSEDIA';
    case PlotStatus.RESERVED:
      return 'DIPESAN';
    case PlotStatus.OCCUPIED:
      return 'TERISI';
    case PlotStatus.MAINTENANCE:
      return 'PERAWATAN';
  }
}

export async function downloadSinglePlotQrLabelPdf(params: {
  plot: CemeteryPlot;
  includeDeceasedName?: boolean;
}): Promise<{ metadata: ExportAuditMetadata; filename: string }> {
  const { plot, includeDeceasedName = true } = params;
  const { scanUrl, qrDataUrl } = await generatePlotQrDataUrl(plot.code);

  const metadata = buildAuditMetadata({
    moduleCode: 'BRG',
    moduleName: 'Label QR Fisik Kavling Makam SIMPI',
    reportTitle: `Plakat QR Code Kavling ${plot.code}`,
    appliedFilters: `Kavling: ${plot.code} (${plot.zone})`,
    recordCount: 1,
  });

  // Compact A5 Landscape plaque layout ready to print & laminate
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a5' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Outer crop guides
  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([4, 4], 0);
  doc.rect(18, 18, w - 36, h - 36);
  doc.setLineDashPattern([], 0);

  // Double institutional border
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(2);
  doc.roundedRect(28, 28, w - 56, h - 56, 8, 8);

  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.75);
  doc.roundedRect(34, 34, w - 68, h - 68, 6, 6);

  // Header strip
  doc.setFillColor(6, 78, 59);
  doc.roundedRect(44, 44, w - 88, 52, 4, 4, 'F');

  doc.setTextColor(253, 230, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('SIMPI · SISTEM INFORMASI PEMAKAMAN ISLAMICITY', 58, 62);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`KAVLING MAKAM ${plot.code}`, 58, 83);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(209, 250, 229);
  doc.text(plot.zone.toUpperCase(), w - 58, 76, { align: 'right' });

  // Left: Scannable QR Code Container
  const qrBoxX = 48;
  const qrBoxY = 112;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(1);
  doc.roundedRect(qrBoxX, qrBoxY, 178, 214, 6, 6, 'FD');

  doc.addImage(qrDataUrl, 'PNG', qrBoxX + 14, qrBoxY + 12, 150, 150);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text('PINDAI QR ZIARAH', qrBoxX + 89, qrBoxY + 178, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text('Info Almarhum & Rute Terpendek', qrBoxX + 89, qrBoxY + 190, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.6);
  doc.text(`ID: ${plot.id}`, qrBoxX + 89, qrBoxY + 204, { align: 'center' });

  // Right: Plot & Deceased Details
  const infoX = 246;
  const infoW = w - infoX - 48;
  let curY = 124;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('STATUS & IDENTITAS KAVLING', infoX, curY);
  curY += 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(15, 23, 42);
  const displayName =
    includeDeceasedName && plot.deceasedName
      ? plot.deceasedName
      : `Kavling ${plot.code} (${getStatusText(plot.status)})`;
  const nameLines = doc.splitTextToSize(displayName, infoW);
  doc.text(nameLines, infoX, curY);
  curY += nameLines.length * 16 + 4;

  if (includeDeceasedName && plot.burialDate) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Tanggal Pemakaman: ${plot.burialDate}`, infoX, curY);
    curY += 18;
  }

  // Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(infoX, curY, infoW, 88, 5, 5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(6, 78, 59);
  doc.text('DATA SPASIAL & KIBLAT TERKALIBRASI', infoX + 12, curY + 18);

  doc.setFont('courier', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Koordinat GPS : ${plot.lat}, ${plot.lng}`, infoX + 12, curY + 36);
  doc.text(`Arah Kiblat   : ${plot.qiblaBearing}° WNW`, infoX + 12, curY + 51);
  doc.text(`Dimensi Lahan : ${plot.sizeMeters} (Baris ${plot.row} · Kolom ${plot.col})`, infoX + 12, curY + 66);
  doc.text(`Status Kavling: ${getStatusText(plot.status)}`, infoX + 12, curY + 80);

  // Prayer / Ziarah guidance footer
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const doaNote =
    'Assalamu’alaikum ahlad-diyar minal mu’minina wal muslimin. Gunakan kamera smartphone untuk membuka peta jalur pejalan kaki terpendek & doa ziarah.';
  doc.text(doc.splitTextToSize(doaNote, infoW), infoX, curY + 108);

  // Bottom bar
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`URL QR: ${scanUrl}`, 46, h - 42);
  doc.text(`Audit: ${metadata.reportId}`, w - 46, h - 42, { align: 'right' });

  const filename = `simpi-plakat-qr-kavling-${plot.code.toLowerCase()}.pdf`;
  doc.save(filename);
  return { metadata, filename };
}

export async function downloadBatchPlotQrLabelsPdf(params: {
  plots: CemeteryPlot[];
  scopeLabel: string;
  includeDeceasedName?: boolean;
}): Promise<{ metadata: ExportAuditMetadata; filename: string }> {
  const { plots, scopeLabel, includeDeceasedName = true } = params;
  const targetPlots = plots.slice(0, 48);

  const metadata = buildAuditMetadata({
    moduleCode: 'BRG',
    moduleName: 'Cetak Massal Label QR Fisik Kavling',
    reportTitle: `Lembar Cetak Label QR Kavling (${scopeLabel})`,
    appliedFilters: `${scopeLabel} · ${targetPlots.length} kavling`,
    recordCount: targetPlots.length,
  });

  // Pre-generate all QR codes cleanly
  const qrPairs = await Promise.all(
    targetPlots.map(async (plot) => ({
      plot,
      ...(await generatePlotQrDataUrl(plot.code)),
    }))
  );

  // A4 Portrait: 2 columns x 3 rows = 6 physical labels per page
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 28;
  const topY = 58;
  const colGap = 16;
  const rowGap = 14;
  const cardW = (pageW - marginX * 2 - colGap) / 2;
  const cardH = (pageH - topY - 36 - rowGap * 2) / 3;

  const drawPageHeader = (pageNum: number, totalPages: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(6, 78, 59);
    doc.text(
      `SIMPI · LEMBAR CETAK LABEL QR FISIK KAVLING MAKAM (${scopeLabel})`,
      marginX,
      30
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Gunting sepanjang garis putus-putus · Dilaminasi untuk penanda nisan/kavling · Audit ${metadata.reportId}`,
      marginX,
      43
    );
    doc.text(`Hal. ${pageNum}/${totalPages}`, pageW - marginX, 30, { align: 'right' });
  };

  const totalPages = Math.max(1, Math.ceil(qrPairs.length / 6));

  qrPairs.forEach(({ plot, qrDataUrl }, index) => {
    const pageIndex = Math.floor(index / 6);
    const slot = index % 6;
    if (index > 0 && slot === 0) {
      doc.addPage();
    }
    if (slot === 0) {
      drawPageHeader(pageIndex + 1, totalPages);
    }

    const col = slot % 2;
    const row = Math.floor(slot / 2);
    const x = marginX + col * (cardW + colGap);
    const y = topY + row * (cardH + rowGap);

    // Cut guide dashed border
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.6);
    doc.setLineDashPattern([3, 3], 0);
    doc.rect(x, y, cardW, cardH);
    doc.setLineDashPattern([], 0);

    // Inner label card frame
    doc.setDrawColor(4, 120, 87);
    doc.setLineWidth(1.2);
    doc.roundedRect(x + 5, y + 5, cardW - 10, cardH - 10, 4, 4);

    // Header band
    doc.setFillColor(6, 78, 59);
    doc.roundedRect(x + 10, y + 10, cardW - 20, 30, 3, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`KAVLING ${plot.code}`, x + 18, y + 29);

    doc.setFontSize(7.5);
    doc.setTextColor(209, 250, 229);
    doc.text(plot.zone, x + cardW - 18, y + 28.5, { align: 'right' });

    // QR Code left
    const qrSize = 96;
    doc.addImage(qrDataUrl, 'PNG', x + 14, y + 50, qrSize, qrSize);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(6, 78, 59);
    doc.text('PINDAI QR PEZIARAH', x + 14 + qrSize / 2, y + 158, { align: 'center' });

    // Right info column
    const rx = x + 120;
    const rw = cardW - 134;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(getStatusText(plot.status), rx, y + 58);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const labelTitle =
      includeDeceasedName && plot.deceasedName
        ? plot.deceasedName
        : `Kavling Siap Pakai (${plot.sizeMeters})`;
    const titleLines = doc.splitTextToSize(labelTitle, rw).slice(0, 3);
    doc.text(titleLines, rx, y + 73);

    let infoY = y + 73 + titleLines.length * 11 + 6;
    if (includeDeceasedName && plot.burialDate) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Makam: ${plot.burialDate}`, rx, infoY);
      infoY += 12;
    }

    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    doc.text(`GPS: ${plot.lat}, ${plot.lng}`, rx, Math.min(infoY + 4, y + 145));
    doc.text(`Kiblat: ${plot.qiblaBearing}° WNW`, rx, Math.min(infoY + 15, y + 157));

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Pindai QR untuk info almarhum & rute pejalan kaki terpendek',
      x + 14,
      y + cardH - 16
    );
  });

  const filename = `simpi-label-qr-kavling-batch-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return { metadata, filename };
}
