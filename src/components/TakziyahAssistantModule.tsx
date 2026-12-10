import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  MessageSquare,
  Send,
  Sparkles,
  AlertTriangle,
  History,
  UserCheck,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  FuneralCase,
  Language,
  NotificationLog,
  TakziyahDocumentType,
  TakziyahRequest,
  TakziyahSavedDraft,
  TakziyahTone,
} from '../types/simpi';
import { buildAuditMetadata } from '../utils/formatters';

interface TakziyahAssistantModuleProps {
  cases: FuneralCase[];
  drafts: TakziyahSavedDraft[];
  language: Language;
  onGenerateDraft: (payload: TakziyahRequest) => Promise<TakziyahSavedDraft>;
  onSendWhatsApp: (payload: Partial<NotificationLog>) => Promise<void>;
  onAuditExport?: (payload: {
    module: string;
    format: 'PDF' | 'CSV' | 'EXCEL';
    reportId: string;
    recordCount: number;
    filters: string;
  }) => void;
}

const DOC_TYPES: TakziyahDocumentType[] = [
  'Teks Takziah Resmi',
  'Khotbah & Sambutan Pelepasan',
  'Panduan Taushiyah Keluarga',
  'Pesan Siaran WhatsApp Duka',
];

const TONES: TakziyahTone[] = [
  'Khidmat & Klasik',
  'Hangat & Menenangkan',
  'Singkat & Padat',
];

export const TakziyahAssistantModule: React.FC<TakziyahAssistantModuleProps> = ({
  cases,
  drafts,
  language,
  onGenerateDraft,
  onSendWhatsApp,
  onAuditExport,
}) => {
  const defaultCase = cases[0];

  const [selectedCaseId, setSelectedCaseId] = useState<string>(defaultCase?.id || '');
  const [docType, setDocType] = useState<TakziyahDocumentType>('Teks Takziah Resmi');
  const [deceasedName, setDeceasedName] = useState<string>(
    defaultCase?.deceasedName || 'Alm. H. Muhammad Ridwan'
  );
  const [gender, setGender] = useState<'Laki-laki' | 'Perempuan'>(
    defaultCase?.gender || 'Laki-laki'
  );
  const [age, setAge] = useState<string>(defaultCase ? String(defaultCase.age) : '68');
  const [nextOfKinName, setNextOfKinName] = useState<string>(
    defaultCase?.nextOfKinName || 'Keluarga Duka'
  );
  const [nextOfKinRelation, setNextOfKinRelation] = useState<string>(
    defaultCase?.nextOfKinRelation || 'Putra/Putri Almarhum'
  );
  const [mosqueOrLocation, setMosqueOrLocation] = useState<string>(
    'Masjid Raya Al-Ikhlas & TPU Syariah Global Islamicity'
  );
  const [burialSchedule, setBurialSchedule] = useState<string>(
    defaultCase?.scheduledBurialTime || 'Ba’da Dzuhur · Hari Ini'
  );
  const [plotCode, setPlotCode] = useState<string>(defaultCase?.plotCode || '');
  const [tone, setTone] = useState<TakziyahTone>('Khidmat & Klasik');
  const [outputLanguage, setOutputLanguage] = useState<Language>(language);
  const [customContext, setCustomContext] = useState<string>('');

  const [recipientPhone, setRecipientPhone] = useState<string>(
    defaultCase?.nextOfKinPhone || '+62812-8800-1122'
  );

  const [activeDraft, setActiveDraft] = useState<TakziyahSavedDraft | null>(drafts[0] || null);
  const [generating, setGenerating] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'full' | 'wa' | null>(null);

  useEffect(() => {
    if (!activeDraft && drafts.length > 0) {
      setActiveDraft(drafts[0]);
    }
  }, [drafts, activeDraft]);

  const handleSelectCase = (caseId: string) => {
    setSelectedCaseId(caseId);
    if (!caseId) return;
    const found = cases.find((c) => c.id === caseId);
    if (!found) return;
    setDeceasedName(found.deceasedName);
    setGender(found.gender);
    setAge(String(found.age));
    setNextOfKinName(found.nextOfKinName);
    setNextOfKinRelation(found.nextOfKinRelation);
    setBurialSchedule(
      `Shalat ${found.scheduledPrayerTime} · Pemakaman ${found.scheduledBurialTime}`
    );
    setPlotCode(found.plotCode || '');
    setRecipientPhone(found.nextOfKinPhone || '+62812-8800-1122');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deceasedName.trim() || !nextOfKinName.trim()) {
      setErrorMessage('Nama almarhum/almarhumah dan nama wali keluarga wajib diisi.');
      return;
    }
    setErrorMessage(null);
    setGenerating(true);
    try {
      const created = await onGenerateDraft({
        caseId: selectedCaseId || undefined,
        docType,
        deceasedName: deceasedName.trim(),
        gender,
        age: age ? Number(age) : undefined,
        nextOfKinName: nextOfKinName.trim(),
        nextOfKinRelation: nextOfKinRelation.trim() || undefined,
        mosqueOrLocation: mosqueOrLocation.trim(),
        burialSchedule: burialSchedule.trim(),
        plotCode: plotCode.trim() || undefined,
        tone,
        language: outputLanguage,
        customContext: customContext.trim() || undefined,
      });
      setActiveDraft(created);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal menyusun naskah AI. Periksa konfigurasi GEMINI_API_KEY di server.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const copyText = async (text: string, key: 'full' | 'wa') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      // Fallback ignored if clipboard permissions are restricted
    }
  };

  const buildFullPlainText = (draft: TakziyahSavedDraft): string => {
    const refs = draft.quranAndHadithRefs
      .map((r) => `- ${r.source}: "${r.quote}" (${r.relevance})`)
      .join('\n');
    const points = draft.familyGuidancePoints
      .map((p, idx) => `${idx + 1}. ${p}`)
      .join('\n');
    return [
      draft.title.toUpperCase(),
      `Jenis: ${draft.docType} | Almarhum: ${draft.deceasedName} | Keluarga: ${draft.nextOfKinName}`,
      '',
      draft.openingSalam,
      '',
      draft.mainBody,
      '',
      'LANDASAN AL-QUR’AN & SUNNAH:',
      refs,
      '',
      'PANDUAN TAUSHIYAH & PENDAMPINGAN KELUARGA:',
      points,
      '',
      'DOA KHUSUS JENAZAH:',
      draft.closingPrayer,
    ].join('\n');
  };

  const handleExportPdf = (draft: TakziyahSavedDraft) => {
    const metadata = buildAuditMetadata({
      moduleCode: 'TAK',
      moduleName: 'AI Asisten Takziyah & Khotbah Masjid',
      reportTitle: draft.title,
      appliedFilters: `${draft.docType} · ${draft.tone} · ${draft.deceasedName}`,
      recordCount: 1,
    });

    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 44;
    const maxLineWidth = pageWidth - margin * 2;

    doc.setFillColor(4, 120, 87);
    doc.rect(0, 0, pageWidth, 58, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('SIMPI ISLAMICITY — NASKAH TAKZIYAH & KHOTBAH RESMI', margin, 26);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      `Audit ID: ${metadata.reportId} · Disusun: ${draft.createdAt} · ${draft.docType}`,
      margin,
      43
    );

    let y = 84;
    const ensureSpace = (needed: number) => {
      if (y + needed > pageHeight - 54) {
        doc.addPage();
        y = 48;
      }
    };

    const writeWrapped = (
      text: string,
      fontSize: number,
      style: 'normal' | 'bold' | 'italic',
      color: [number, number, number],
      gapAfter = 8
    ) => {
      doc.setFont('helvetica', style);
      doc.setFontSize(fontSize);
      doc.setTextColor(color[0], color[1], color[2]);
      const lines = doc.splitTextToSize(text, maxLineWidth) as string[];
      lines.forEach((line) => {
        ensureSpace(fontSize + 6);
        doc.text(line, margin, y);
        y += fontSize * 1.42;
      });
      y += gapAfter;
    };

    writeWrapped(draft.title, 15, 'bold', [15, 23, 42], 4);
    writeWrapped(
      `Almarhum/ah: ${draft.deceasedName}  |  Wali Keluarga: ${draft.nextOfKinName}  |  Nada: ${draft.tone}`,
      9,
      'normal',
      [100, 116, 139],
      14
    );

    writeWrapped(draft.openingSalam, 10.5, 'italic', [4, 120, 87], 10);

    draft.mainBody
      .split(/\n+/)
      .filter(Boolean)
      .forEach((para) => {
        writeWrapped(para.trim(), 10, 'normal', [30, 41, 59], 8);
      });

    y += 4;
    writeWrapped('LANDASAN AL-QUR’AN & HADITS', 10.5, 'bold', [4, 120, 87], 6);
    draft.quranAndHadithRefs.forEach((ref) => {
      writeWrapped(`${ref.source}: "${ref.quote}"`, 9.5, 'bold', [15, 23, 42], 2);
      writeWrapped(ref.relevance, 9, 'normal', [71, 85, 105], 8);
    });

    y += 4;
    writeWrapped('PANDUAN TAUSHIYAH & PENDAMPINGAN KELUARGA DUKA', 10.5, 'bold', [4, 120, 87], 6);
    draft.familyGuidancePoints.forEach((pt, idx) => {
      writeWrapped(`${idx + 1}. ${pt}`, 9.5, 'normal', [30, 41, 59], 4);
    });

    y += 6;
    writeWrapped('DOA KHUSUS JENAZAH', 10.5, 'bold', [4, 120, 87], 6);
    writeWrapped(draft.closingPrayer, 10, 'italic', [15, 23, 42], 10);

    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Naskah Takziyah SIMPI (${metadata.reportId}) · ${metadata.integrityChecksum}`,
        margin,
        pageHeight - 20
      );
      doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - margin, pageHeight - 20, {
        align: 'right',
      });
    }

    const safeSlug = draft.deceasedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    doc.save(`naskah-takziyah-${safeSlug || 'simpi'}.pdf`);

    onAuditExport?.({
      module: 'AI Takziyah & Khotbah',
      format: 'PDF',
      reportId: metadata.reportId,
      recordCount: 1,
      filters: `${draft.docType} · ${draft.deceasedName}`,
    });
  };

  const handleDispatchWhatsApp = async () => {
    if (!activeDraft || !recipientPhone.trim()) return;
    setSendingWa(true);
    try {
      await onSendWhatsApp({
        channel: 'WhatsApp',
        recipient: activeDraft.nextOfKinName,
        recipientPhone: recipientPhone.trim(),
        caseRef: activeDraft.caseId || activeDraft.id,
        message: activeDraft.whatsappSummary,
      });
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Asisten Takziyah & Khotbah Masjid
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Menyusun teks takziah resmi, sambutan pelepasan jenazah, dalil Al-Qur’an & Sunnah, dan panduan taushiyah keluarga duka.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
          {drafts.length} naskah tersimpan · Server-Side AI Terenkripsi
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Composer Card */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
            <Sparkles className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                Parameter Naskah & Data Almarhum
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Isi otomatis dari kasus pemulasaran aktif atau masukkan secara manual.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Tautkan Kasus Pemulasaran (Opsional)
            </label>
            <select
              value={selectedCaseId}
              onChange={(e) => handleSelectCase(e.target.value)}
              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            >
              <option value="">Input Manual (Tanpa Tautan Kasus)</option>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.registrationNo} — {c.deceasedName} ({c.plotCode || 'Tanpa Kavling'})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jenis Naskah
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as TakziyahDocumentType)}
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nada & Gaya Bahasa
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as TakziyahTone)}
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              >
                {TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Nama Almarhum / Almarhumah
            </label>
            <input
              type="text"
              required
              value={deceasedName}
              onChange={(e) => setDeceasedName(e.target.value)}
              placeholder="Contoh: Alm. H. Muhammad Ridwan"
              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jenis Kelamin
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Laki-laki' | 'Perempuan')}
                className="w-full h-9 px-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              >
                <option value="Laki-laki">Laki-laki</option>
                <option value="Perempuan">Perempuan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Usia (Thn)
              </label>
              <input
                type="number"
                min={0}
                max={125}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Bahasa
              </label>
              <select
                value={outputLanguage}
                onChange={(e) => setOutputLanguage(e.target.value as Language)}
                className="w-full h-9 px-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              >
                <option value="id">Indonesia</option>
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Wali / Keluarga Duka
              </label>
              <input
                type="text"
                required
                value={nextOfKinName}
                onChange={(e) => setNextOfKinName(e.target.value)}
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Hubungan Keluarga
              </label>
              <input
                type="text"
                value={nextOfKinRelation}
                onChange={(e) => setNextOfKinRelation(e.target.value)}
                placeholder="Putra Sulung / Istri"
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Masjid / Lokasi Penyelenggaraan
            </label>
            <input
              type="text"
              required
              value={mosqueOrLocation}
              onChange={(e) => setMosqueOrLocation(e.target.value)}
              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Jadwal Shalat & Pemakaman
              </label>
              <input
                type="text"
                required
                value={burialSchedule}
                onChange={(e) => setBurialSchedule(e.target.value)}
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Kode Kavling (Opsional)
              </label>
              <input
                type="text"
                value={plotCode}
                onChange={(e) => setPlotCode(e.target.value)}
                placeholder="Contoh: A-04"
                className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Catatan Khusus / Kiprah Amal Almarhum (Opsional)
            </label>
            <textarea
              rows={3}
              value={customContext}
              onChange={(e) => setCustomContext(e.target.value)}
              placeholder="Misalnya: aktif membina majelis taklim, marbot senior, berpulang setelah sakit panjang, atau pesan penguatan untuk anak yatim."
              className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </div>

          {errorMessage && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={generating}
            className="w-full h-10 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Menyusun Naskah Takziah...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Susun Naskah dengan AI</span>
              </>
            )}
          </button>
        </form>

        {/* Reader & Guidance Column */}
        <div className="xl:col-span-7 space-y-6">
          {!activeDraft ? (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-10 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <BookOpen className="h-6 w-6" />
              </div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Belum Ada Naskah Takziyah Dipilih
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Pilih kasus jenazah aktif di panel sebelah kiri atau isi data almarhum secara manual, lalu klik <strong>Susun Naskah dengan AI</strong> untuk menghasilkan teks khotbah, dalil, doa jenazah, dan panduan pendampingan keluarga.
              </p>
            </div>
          ) : (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-6">
              {/* Header & Actions */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                    {activeDraft.docType} · {activeDraft.tone} · {activeDraft.createdAt}
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
                    {activeDraft.title}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Almarhum/ah: <span className="font-medium text-slate-700 dark:text-slate-200">{activeDraft.deceasedName}</span> · Wali: <span className="font-medium text-slate-700 dark:text-slate-200">{activeDraft.nextOfKinName}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => copyText(buildFullPlainText(activeDraft), 'full')}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === 'full' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Naskah</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportPdf(activeDraft)}
                    className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-700 dark:hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh PDF</span>
                  </button>
                </div>
              </div>

              {/* Opening Salam */}
              <div className="p-4 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60">
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-1">
                  Pembukaan Islami
                </p>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                  {activeDraft.openingSalam}
                </p>
              </div>

              {/* Main Body */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Naskah Utama Takziah & Khotbah</span>
                </div>
                <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {activeDraft.mainBody
                    .split(/\n+/)
                    .filter(Boolean)
                    .map((paragraph, idx) => (
                      <p key={idx}>{paragraph.trim()}</p>
                    ))}
                </div>
              </div>

              {/* Quran & Hadith References */}
              {activeDraft.quranAndHadithRefs.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Landasan Al-Qur’an & Sunnah
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeDraft.quranAndHadithRefs.map((ref, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5"
                      >
                        <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          {ref.source}
                        </p>
                        <p className="text-xs italic text-slate-800 dark:text-slate-100 leading-relaxed">
                          “{ref.quote}”
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                          {ref.relevance}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Family Guidance Points */}
              {activeDraft.familyGuidancePoints.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Panduan Taushiyah & Pendampingan Keluarga Duka</span>
                  </div>
                  <ol className="space-y-2">
                    {activeDraft.familyGuidancePoints.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-200"
                      >
                        <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="leading-relaxed">{point}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Closing Prayer */}
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Doa Khusus Jenazah & Penutup
                </p>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                  {activeDraft.closingPrayer}
                </p>
              </div>

              {/* WhatsApp Dispatch Strip */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Siaran WhatsApp Keluarga & Jamaah</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(activeDraft.whatsappSummary, 'wa')}
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === 'wa' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Pesan WA Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Pesan WA</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed p-3 rounded-lg bg-slate-50 dark:bg-slate-800/80">
                  {activeDraft.whatsappSummary}
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    placeholder="Nomor WhatsApp wali (+628...)"
                    aria-label="Nomor WhatsApp tujuan"
                    className="flex-1 h-9 px-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/40"
                  />
                  <button
                    type="button"
                    disabled={sendingWa || !recipientPhone.trim()}
                    onClick={handleDispatchWhatsApp}
                    className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {sendingWa ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>Kirim ke WhatsApp Keluarga</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Saved Drafts Archive */}
          {drafts.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Riwayat Naskah Tersimpan
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  {drafts.length} dokumen
                </span>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {drafts.map((item) => {
                  const isSelected = activeDraft?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveDraft(item)}
                      className={`w-full text-left py-2.5 px-3 rounded-lg transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 dark:bg-emerald-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {item.docType} · {item.deceasedName} · Wali: {item.nextOfKinName}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {item.createdAt}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
