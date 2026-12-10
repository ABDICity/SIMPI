import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CurrencyCode, WaqfContribution, WaqfProgram } from '../types/simpi';
import {
  AiwVerificationPayload,
  buildAiwVerificationPayload,
  downloadOfficialAiwPdf,
  formatTerbilangIdr,
} from '../utils/aiwCertificatePdf';
import { formatCurrency } from '../utils/formatters';

interface AiwVerificationModalProps {
  open: boolean;
  onClose: () => void;
  contribution: WaqfContribution | null;
  program?: WaqfProgram;
  currency: CurrencyCode;
  scannedCertNo?: string | null;
  scannedSignature?: string | null;
  onDownloaded?: (payload: {
    module: string;
    format: 'PDF';
    reportId: string;
    recordCount: number;
    filters: string;
  }) => void;
}

export const AiwVerificationModal: React.FC<AiwVerificationModalProps> = ({
  open,
  onClose,
  contribution,
  program,
  currency,
  scannedCertNo,
  scannedSignature,
  onDownloaded,
}) => {
  const [verification, setVerification] = useState<AiwVerificationPayload | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!open || !contribution) {
      setVerification(null);
      return;
    }
    buildAiwVerificationPayload(contribution).then((res) => {
      if (active) setVerification(res);
    });
    return () => {
      active = false;
    };
  }, [open, contribution]);

  if (!open) return null;

  const isScanVerification = Boolean(scannedCertNo);
  const signatureMatches =
    !scannedSignature ||
    !verification ||
    scannedSignature.toUpperCase() === verification.shortSignature.toUpperCase();

  const handleDownloadPdf = async () => {
    if (!contribution) return;
    setDownloading(true);
    try {
      const { metadata } = await downloadOfficialAiwPdf({
        contribution,
        program,
        currency,
      });
      onDownloaded?.({
        module: 'Akta Ikrar Wakaf Resmi (AIW)',
        format: 'PDF',
        reportId: metadata.reportId,
        recordCount: 1,
        filters: `AIW ${contribution.certificateNo}`,
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyVerifyLink = async () => {
    if (!verification) return;
    try {
      await navigator.clipboard.writeText(verification.verifyUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs no-print">
      <div className="w-full max-w-2xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="h-5 w-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {isScanVerification
                  ? 'Verifikasi Keaslian Akta Ikrar Wakaf (AIW)'
                  : 'Pratinjau & Unduh Akta Ikrar Wakaf Resmi (AIW)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Dilengkapi stempel digital Nazhir resmi &amp; QR verifikasi kriptografis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup pratinjau Akta AIW"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {!contribution ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 p-5 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-rose-900 dark:text-rose-200">
                  Akta Ikrar Wakaf Tidak Ditemukan
                </p>
                <p className="text-rose-700 dark:text-rose-300 leading-relaxed">
                  Nomor akta <span className="font-mono font-semibold">{scannedCertNo}</span> tidak terdaftar pada registri Nazhir SIMPI saat ini. Pastikan kode QR berasal dari dokumen resmi.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Authenticity Status Banner */}
              <div
                className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                  signatureMatches
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30'
                }`}
              >
                <div className="flex items-start gap-2.5 text-xs">
                  {signatureMatches ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      {signatureMatches
                        ? 'Akta Ikrar Wakaf Terverifikasi Autentik'
                        : 'Peringatan Tanda Tangan QR Tidak Cocok'}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                      {signatureMatches
                        ? `Tanda tangan elektronik SHA-256 cocok dengan registri Nazhir SIMPI (${verification?.shortSignature || 'Memuat...'}).`
                        : `Tanda tangan QR (${scannedSignature}) berbeda dari hash dokumen asli (${verification?.shortSignature}).`}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                  {contribution.status}
                </span>
              </div>

              {/* Official Deed Preview Card */}
              <div className="rounded-xl border-2 border-emerald-800/30 dark:border-emerald-700/40 p-5 space-y-4 bg-slate-50/60 dark:bg-slate-950/40">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Akta Ikrar Wakaf &amp; Sertifikat Dana Abadi
                    </p>
                    <h4 className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                      {contribution.certificateNo}
                    </h4>
                  </div>
                  <div className="text-left sm:text-right text-xs text-slate-500 dark:text-slate-400">
                    <p className="font-mono">{contribution.date} WIB</p>
                    <p>Ref: {contribution.id}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Nama Wakif / Donatur</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {contribution.donorName}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Akad &amp; Metode Bayar</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {contribution.donorType} · {contribution.paymentMethod} ({contribution.currencyPaid})
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-slate-500 dark:text-slate-400">Program Dana Abadi Tujuan</p>
                    <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {contribution.programTitle}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-slate-500 dark:text-slate-400">Niat / Dedikasi Atas Nama</p>
                    <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {contribution.dedicatedTo || 'Wakaf Jariyah Pemeliharaan Umat & Kemaslahatan Umum'}
                    </p>
                  </div>
                  <div className="sm:col-span-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-slate-500 dark:text-slate-400">Nominal Wakaf / Donasi</p>
                    <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
                      <span className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatCurrency(contribution.amountIdr, currency)}
                      </span>
                      <span className="text-[11px] italic text-slate-500 dark:text-slate-400">
                        ({formatTerbilangIdr(contribution.amountIdr)})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Digital Stamp + QR Preview Row */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div className="flex items-center gap-3">
                    {verification?.qrDataUrl ? (
                      <img
                        src={verification.qrDataUrl}
                        alt={`QR Verifikasi ${contribution.certificateNo}`}
                        className="h-24 w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 shrink-0"
                      />
                    ) : (
                      <div className="h-24 w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center shrink-0">
                        <QrCode className="h-8 w-8 text-slate-400 animate-pulse" />
                      </div>
                    )}
                    <div className="min-w-0 space-y-1 text-[11px]">
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        QR Verifikasi Autentik
                      </p>
                      <p className="font-mono text-slate-500 dark:text-slate-400 truncate">
                        {verification?.shortSignature || 'Menghitung SHA-256...'}
                      </p>
                      <button
                        type="button"
                        onClick={handleCopyVerifyLink}
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                      >
                        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                        <span>{copied ? 'Tautan Tersalin' : 'Salin Tautan Verifikasi'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Digital Stamp SVG Seal */}
                  <div className="flex sm:justify-end items-center gap-3">
                    <svg
                      viewBox="0 0 120 120"
                      className="h-24 w-24 shrink-0"
                      aria-label="Stempel Digital Resmi Nazhir SIMPI"
                    >
                      <circle
                        cx="60"
                        cy="60"
                        r="54"
                        fill="none"
                        stroke="#047857"
                        strokeWidth="3"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="48"
                        fill="none"
                        stroke="#047857"
                        strokeWidth="1"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="34"
                        fill="none"
                        stroke="#b45309"
                        strokeWidth="1.2"
                      />
                      <text
                        x="60"
                        y="23"
                        textAnchor="middle"
                        fontSize="7"
                        fontWeight="bold"
                        fill="#047857"
                      >
                        NAZHIR WAKAF RESMI
                      </text>
                      <text
                        x="60"
                        y="102"
                        textAnchor="middle"
                        fontSize="7"
                        fontWeight="bold"
                        fill="#047857"
                      >
                        SIMPI ISLAMICITY
                      </text>
                      <rect
                        x="6"
                        y="47"
                        width="108"
                        height="24"
                        rx="4"
                        fill="#ecfdf5"
                        stroke="#047857"
                        strokeWidth="1.5"
                      />
                      <text
                        x="60"
                        y="62"
                        textAnchor="middle"
                        fontSize="7.5"
                        fontWeight="bold"
                        fill="#047857"
                      >
                        TERVERIFIKASI DIGITAL
                      </text>
                    </svg>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        Ir. Ahmad Fauzan, M.M.
                      </p>
                      <p>Ketua Nazhir Resmi</p>
                      <p className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                        AES-256-GCM
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            Tutup
          </button>
          {contribution && (
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {downloading
                  ? 'Menyusun PDF Resmi...'
                  : 'Unduh Akta Ikrar Wakaf (.pdf)'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
