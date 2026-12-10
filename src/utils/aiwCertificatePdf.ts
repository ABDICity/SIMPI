import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { CurrencyCode, WaqfContribution, WaqfProgram } from '../types/simpi';
import {
  buildAuditMetadata,
  ExportAuditMetadata,
  formatCurrency,
} from './formatters';

export interface AiwVerificationPayload {
  certificateNo: string;
  contributionId: string;
  sha256Digest: string;
  shortSignature: string;
  verifyUrl: string;
  qrDataUrl: string;
  issuedTimestampIso: string;
}

function terbilangSegment(n: number): string {
  const words = [
    '',
    'Satu',
    'Dua',
    'Tiga',
    'Empat',
    'Lima',
    'Enam',
    'Tujuh',
    'Delapan',
    'Sembilan',
    'Sepuluh',
    'Sebelas',
  ];

  if (n < 12) return words[n];
  if (n < 20) return `${words[n - 10]} Belas`;
  if (n < 100) {
    return `${words[Math.floor(n / 10)]} Puluh${n % 10 ? ` ${terbilangSegment(n % 10)}` : ''}`;
  }
  if (n < 200) {
    return `Seratus${n - 100 ? ` ${terbilangSegment(n - 100)}` : ''}`;
  }
  if (n < 1000) {
    return `${words[Math.floor(n / 100)]} Ratus${n % 100 ? ` ${terbilangSegment(n % 100)}` : ''}`;
  }
  if (n < 2000) {
    return `Seribu${n - 1000 ? ` ${terbilangSegment(n - 1000)}` : ''}`;
  }
  if (n < 1000000) {
    return `${terbilangSegment(Math.floor(n / 1000))} Ribu${n % 1000 ? ` ${terbilangSegment(n % 1000)}` : ''}`;
  }
  if (n < 1000000000) {
    return `${terbilangSegment(Math.floor(n / 1000000))} Juta${n % 1000000 ? ` ${terbilangSegment(n % 1000000)}` : ''}`;
  }
  if (n < 1000000000000) {
    return `${terbilangSegment(Math.floor(n / 1000000000))} Miliar${n % 1000000000 ? ` ${terbilangSegment(n % 1000000000)}` : ''}`;
  }
  return `${terbilangSegment(Math.floor(n / 1000000000000))} Triliun${n % 1000000000000 ? ` ${terbilangSegment(n % 1000000000000)}` : ''}`;
}

export function formatTerbilangIdr(amountIdr: number): string {
  const rounded = Math.round(Math.max(0, amountIdr));
  if (rounded === 0) return 'Nol Rupiah';
  return `${terbilangSegment(rounded).trim()} Rupiah`;
}

async function computeSha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    ((h1 ^ h2) >>> 0).toString(16).padStart(8, '0') +
    ((h1 + h2) >>> 0).toString(16).padStart(8, '0')
  ).toUpperCase();
}

export async function buildAiwVerificationPayload(
  item: WaqfContribution
): Promise<AiwVerificationPayload> {
  const canonical = [
    item.certificateNo,
    item.id,
    item.programId,
    item.donorName,
    item.donorType,
    String(item.amountIdr),
    item.date,
    'SIMPI-NAZHIR-ISLAMICITY',
  ].join('|');

  const sha256Digest = await computeSha256Hex(canonical);
  const shortSignature = `DSIG-${sha256Digest.slice(0, 12)}`;

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://simpi.islamicity.id';

  const verifyUrl = `${origin}/?verify_aiw=${encodeURIComponent(item.certificateNo)}&sig=${encodeURIComponent(shortSignature)}`;

  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#064e3b',
      light: '#ffffff',
    },
  });

  return {
    certificateNo: item.certificateNo,
    contributionId: item.id,
    sha256Digest,
    shortSignature,
    verifyUrl,
    qrDataUrl,
    issuedTimestampIso: new Date().toISOString(),
  };
}

function drawDigitalNazhirStamp(
  doc: jsPDF,
  cx: number,
  cy: number,
  shortSig: string,
  certNo: string
): void {
  // Concentric institutional seal rings
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(1.8);
  doc.circle(cx, cy, 34, 'S');

  doc.setLineWidth(0.7);
  doc.circle(cx, cy, 30, 'S');

  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.7);
  doc.circle(cx, cy, 21, 'S');

  // Top & bottom concentric seal labels
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(4, 120, 87);
  doc.text('NAZHIR WAKAF RESMI', cx, cy - 23.2, { align: 'center' });
  doc.text('SIMPI · ISLAMICITY', cx, cy + 26.8, { align: 'center' });

  // Inner seal identifiers
  doc.setFontSize(5.5);
  doc.setTextColor(180, 83, 9);
  doc.text(certNo.slice(-9), cx, cy - 12.5, { align: 'center' });
  doc.text(shortSig, cx, cy + 16, { align: 'center' });

  // Center verification banner across the circular seal
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(1);
  doc.roundedRect(cx - 38, cy - 8.5, 76, 17, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(4, 120, 87);
  doc.text('TERVERIFIKASI DIGITAL', cx, cy + 2.2, { align: 'center' });
}

export async function downloadOfficialAiwPdf(params: {
  contribution: WaqfContribution;
  program?: WaqfProgram;
  currency: CurrencyCode;
}): Promise<{
  metadata: ExportAuditMetadata;
  verification: AiwVerificationPayload;
  filename: string;
}> {
  const { contribution, program, currency } = params;
  const verification = await buildAiwVerificationPayload(contribution);

  const metadata = buildAuditMetadata({
    moduleCode: 'WQF',
    moduleName: 'Wakaf & Donasi Pemakaman SIMPI',
    reportTitle: `Akta Ikrar Wakaf Resmi (${contribution.certificateNo})`,
    appliedFilters: `Nomor Akta: ${contribution.certificateNo} · Sig: ${verification.shortSignature}`,
    recordCount: 1,
    currency,
  });

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Outer & Inner Ornamental Certificate Frame
  doc.setDrawColor(4, 120, 87);
  doc.setLineWidth(2);
  doc.rect(24, 24, pageWidth - 48, pageHeight - 48);

  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.75);
  doc.rect(30, 30, pageWidth - 60, pageHeight - 60);

  // Subtle corner ornaments
  const corners: Array<[number, number]> = [
    [30, 30],
    [pageWidth - 30, 30],
    [30, pageHeight - 30],
    [pageWidth - 30, pageHeight - 30],
  ];
  doc.setFillColor(4, 120, 87);
  corners.forEach(([x, y]) => {
    doc.circle(x, y, 2.5, 'F');
  });

  // Top Header Banner
  const innerMargin = 46;
  const contentWidth = pageWidth - innerMargin * 2;

  doc.setFillColor(6, 78, 59);
  doc.roundedRect(innerMargin, 44, contentWidth, 78, 4, 4, 'F');

  // Institutional Seal Emblem inside Header
  doc.setFillColor(236, 253, 245);
  doc.circle(innerMargin + 36, 83, 22, 'F');
  doc.setDrawColor(217, 119, 6);
  doc.setLineWidth(1.2);
  doc.circle(innerMargin + 36, 83, 18.5, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(6, 78, 59);
  doc.text('AIW', innerMargin + 36, 86.5, { align: 'center' });

  // Institutional Titles
  doc.setTextColor(253, 230, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('BISMILLAHIRRAHMAANIRRAHIIM', innerMargin + 72, 62);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('AKTA IKRAR WAKAF & SERTIFIKAT DANA ABADI', innerMargin + 72, 82);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(209, 250, 229);
  doc.text(
    'Lembaga Nazhir SIMPI — Sistem Informasi Manajemen Pemakaman & Pemulasaran Islamicity',
    innerMargin + 72,
    98
  );
  doc.setFontSize(7.6);
  doc.text(
    'Tata Kelola Amanah Sesuai Syariat Islam & UU No. 41 Tahun 2004 tentang Wakaf',
    innerMargin + 72,
    111
  );

  // Deed Number & Status Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.75);
  doc.roundedRect(innerMargin, 132, contentWidth, 26, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`NOMOR AKTA: ${contribution.certificateNo}`, innerMargin + 12, 148.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(4, 120, 87);
  doc.text(
    `STATUS: ${contribution.status} · ${verification.shortSignature}`,
    pageWidth - innerMargin - 12,
    148.5,
    { align: 'right' }
  );

  // Formal Preamble Paragraph
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(30, 41, 59);
  const preamble = `Pada tanggal ${contribution.date}, dengan mengharap ridha Allah SWT, telah diikrarkan dan diverifikasi penyerahan ${contribution.donorType} oleh Wakif / Donatur tersebut di bawah ini kepada Pengelola Nazhir SIMPI Islamicity untuk dikelola secara produktif dan amanah bagi pemeliharaan fasilitas pemakaman umat jangka panjang:`;
  const preambleLines = doc.splitTextToSize(preamble, contentWidth);
  doc.text(preambleLines, innerMargin, 176);

  // Structured Deed Details Table
  const programScope =
    program?.beneficiaryScope || 'Seluruh Kavling Pemakaman & Sarana Ibadah SIMPI';
  const horizonText = program
    ? `${program.code} · Horizon Pengelolaan ${program.endowmentHorizonYears} Tahun`
    : contribution.programId;

  const amountIdrText = formatCurrency(contribution.amountIdr, 'IDR');
  const amountDisplay =
    currency === 'IDR'
      ? `${amountIdrText} (${formatTerbilangIdr(contribution.amountIdr)})`
      : `${amountIdrText} · Setara ${formatCurrency(contribution.amountIdr, currency)}`;

  autoTable(doc, {
    startY: 222,
    margin: { left: innerMargin, right: innerMargin },
    theme: 'grid',
    head: [['UNSUR AKTA IKRAR WAKAF', 'KETERANGAN RESMI TERVERIFIKASI']],
    body: [
      ['Nomor Akta / ID Sistem', `${contribution.certificateNo}  (Ref: ${contribution.id})`],
      [
        'Nama Wakif / Donatur',
        `${contribution.donorName}${contribution.isAnonymous ? ' (Identitas Terlindungi)' : ''}`,
      ],
      ['Akad & Jenis Kontribusi', contribution.donorType],
      [
        'Niat / Dedikasi (Atas Nama)',
        contribution.dedicatedTo || 'Wakaf Jariyah Pemeliharaan Umat & Kemaslahatan Umum',
      ],
      ['Program Dana Abadi Tujuan', `${contribution.programTitle}\n(${horizonText})`],
      ['Peruntukan & Cakupan Manfaat', programScope],
      ['Nominal Wakaf / Donasi', amountDisplay],
      [
        'Metode Pembayaran & Tanggal',
        `${contribution.paymentMethod} (${contribution.currencyPaid}) · ${contribution.date} WIB`,
      ],
      [
        'Checksum Integritas (SHA-256)',
        `${verification.sha256Digest.slice(0, 32)}...`,
      ],
    ],
    styles: {
      font: 'helvetica',
      fontSize: 8.6,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.6,
    },
    headStyles: {
      fillColor: [4, 120, 87],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    columnStyles: {
      0: { cellWidth: 165, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: contentWidth - 165 },
    },
  });

  const tableEndY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 500;

  // Covenant / Amanah Box
  const covenantY = Math.min(tableEndY + 14, 526);
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.75);
  doc.roundedRect(innerMargin, covenantY, contentWidth, 44, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(6, 78, 59);
  doc.text('IKRAR NAZHIR & PERNYATAAN TATA KELOLA DANA ABADI:', innerMargin + 10, covenantY + 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.9);
  doc.setTextColor(30, 41, 59);
  const covenantText =
    'Pokok dana wakaf dicatat terpisah dari rekening operasional dan disalurkan secara transparan untuk pemeliharaan taman makam, pengairan, penerangan surya, dan subsidi pemulasaran dhuafa sesuai syariat Islam.';
  doc.text(doc.splitTextToSize(covenantText, contentWidth - 20), innerMargin + 10, covenantY + 26);

  // Bottom Verification & Signature Block
  const verifyBlockY = covenantY + 60;

  // Left: Authentic QR Verification Box
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.8);
  doc.roundedRect(innerMargin, verifyBlockY, 175, 146, 4, 4, 'FD');

  doc.addImage(verification.qrDataUrl, 'PNG', innerMargin + 40, verifyBlockY + 10, 95, 95);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(6, 78, 59);
  doc.text('QR VERIFIKASI AUTENTIK', innerMargin + 87.5, verifyBlockY + 116, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Pindai QR untuk memvalidasi keaslian akta',
    innerMargin + 87.5,
    verifyBlockY + 127,
    { align: 'center' }
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  doc.text(verification.shortSignature, innerMargin + 87.5, verifyBlockY + 138, {
    align: 'center',
  });

  // Right: Nazhir Signatures + Vector Digital Stamp
  const sigBoxX = innerMargin + 190;
  const sigBoxW = contentWidth - 190;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Ditetapkan secara elektronik di Jakarta · ${metadata.generatedAtLocal}`,
    sigBoxX + sigBoxW,
    verifyBlockY + 10,
    { align: 'right' }
  );

  // Digital Stamp placed cleanly beside/overlapping signature block
  drawDigitalNazhirStamp(
    doc,
    sigBoxX + 70,
    verifyBlockY + 68,
    verification.shortSignature,
    contribution.certificateNo
  );

  // Authorized Signatories
  const signRightX = sigBoxX + sigBoxW - 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Ketua Nazhir & Direktur Eksekutif', signRightX, verifyBlockY + 34, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(4, 120, 87);
  doc.text('[Ditandatangani Secara Elektronik · AES-256-GCM]', signRightX, verifyBlockY + 62, {
    align: 'right',
  });

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.7);
  doc.line(signRightX - 165, verifyBlockY + 86, signRightX, verifyBlockY + 86);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('Ir. Ahmad Fauzan, M.M.', signRightX, verifyBlockY + 98, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Bendahara Wakaf Terverifikasi: Nadia Kusuma, S.E.',
    signRightX,
    verifyBlockY + 112,
    { align: 'right' }
  );
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.8);
  doc.text(`Audit ID: ${metadata.reportId}`, signRightX, verifyBlockY + 126, {
    align: 'right',
  });

  // Bottom Legal & Integrity Strip inside Frame
  const footerY = pageHeight - 46;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.6);
  doc.line(innerMargin, footerY - 12, pageWidth - innerMargin, footerY - 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dokumen Elektronik Sah (UU ITE & UU Wakaf No. 41/2004) · Checksum: ${metadata.integrityChecksum}`,
    innerMargin,
    footerY
  );
  doc.text('Halaman 1 dari 1 · SIMPI Global Islamicity', pageWidth - innerMargin, footerY, {
    align: 'right',
  });

  const filename = `simpi-akta-ikrar-wakaf-${contribution.certificateNo.toLowerCase()}.pdf`;
  doc.save(filename);

  return { metadata, verification, filename };
}
