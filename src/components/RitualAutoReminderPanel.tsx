import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  BellRing,
  CheckCircle2,
  Clock,
  MessageCircle,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  FuneralCase,
  RitualReminder,
  RitualStage,
  ServiceProvider,
} from '../types/simpi';

interface RitualAutoReminderPanelProps {
  cases: FuneralCase[];
  providers: ServiceProvider[];
  reminders: RitualReminder[];
  initialCaseId?: string;
  onCreateReminder: (payload: {
    caseId: string;
    targetStage: RitualStage;
    recipientType: RitualReminder['recipientType'];
    recipientName: string;
    recipientPhone: string;
    delayMinutes: number;
    scheduledFor: string;
    message: string;
    autoRepeat: boolean;
  }) => Promise<void>;
  onAutoGenerate: (caseId: string) => Promise<void>;
  onDispatchNow: (reminderId: string) => Promise<void>;
  onCancelReminder: (reminderId: string) => Promise<void>;
}

const TARGET_STAGE_OPTIONS: Array<{ stage: RitualStage; label: string }> = [
  { stage: RitualStage.BATHING, label: 'Memandikan Jenazah (Ghusl)' },
  { stage: RitualStage.SHROUDING, label: 'Mengkafani Jenazah (Takfin)' },
  { stage: RitualStage.PRAYER, label: 'Shalat Jenazah Berjamaah' },
  { stage: RitualStage.BURIAL, label: 'Pengantaran & Pemakaman' },
];

type DelayOption = '1' | '15' | '30' | '60';
type StatusFilter = 'ALL' | RitualReminder['status'];

function buildDefaultMessage(
  targetCase: FuneralCase | undefined,
  stage: RitualStage,
  recipientType: RitualReminder['recipientType'],
  recipientName: string
): string {
  if (!targetCase) return '';
  const stageLabel =
    TARGET_STAGE_OPTIONS.find((s) => s.stage === stage)?.label || stage;

  if (recipientType === 'Staf') {
    return `Pengingat Tugas SIMPI untuk ${recipientName}: Mohon segera mempersiapkan tahap "${stageLabel}" bagi almarhum/ah ${targetCase.deceasedName} (${targetCase.registrationNo}). Jadwal Shalat: ${targetCase.scheduledPrayerTime}${targetCase.plotCode ? ` · Kavling ${targetCase.plotCode}` : ''}.`;
  }

  return `Assalamu’alaikum ${recipientName}. Pengingat otomatis SIMPI: Tahap "${stageLabel}" untuk almarhum/ah ${targetCase.deceasedName} (${targetCase.registrationNo}) akan segera dilaksanakan sesuai jadwal (${targetCase.scheduledPrayerTime})${targetCase.plotCode ? ` di Kavling ${targetCase.plotCode}` : ''}.`;
}

export const RitualAutoReminderPanel: React.FC<RitualAutoReminderPanelProps> = ({
  cases,
  providers,
  reminders,
  initialCaseId,
  onCreateReminder,
  onAutoGenerate,
  onDispatchNow,
  onCancelReminder,
}) => {
  const activeCases = useMemo(
    () => cases.filter((c) => c.stage !== RitualStage.COMPLETED),
    [cases]
  );

  const [caseId, setCaseId] = useState<string>(
    initialCaseId || activeCases[0]?.id || cases[0]?.id || ''
  );
  const [targetStage, setTargetStage] = useState<RitualStage>(RitualStage.PRAYER);
  const [recipientType, setRecipientType] =
    useState<RitualReminder['recipientType']>('Keluarga');
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    providers[0]?.id || ''
  );
  const [delayOption, setDelayOption] = useState<DelayOption>('15');
  const [autoRepeat, setAutoRepeat] = useState(true);
  const [message, setMessage] = useState('');
  const [isMessageEdited, setIsMessageEdited] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);

  const currentCase = cases.find((c) => c.id === caseId) || cases[0];
  const currentStaff =
    providers.find((p) => p.id === selectedStaffId) ||
    providers.find((p) => p.name === currentCase?.assignedOfficialName) ||
    providers[0];

  const resolvedRecipient = useMemo(() => {
    if (!currentCase) {
      return { name: 'Penerima', phone: '+6281200000000' };
    }
    if (recipientType === 'Staf') {
      return {
        name: currentStaff?.name || currentCase.assignedOfficialName || 'Tim Pemulasaran',
        phone: currentStaff?.phone || '+62811-2201-8890',
      };
    }
    if (recipientType === 'Keluarga & Staf') {
      return {
        name: `${currentCase.nextOfKinName} & ${currentStaff?.name || 'Tim Pemulasaran'}`,
        phone: currentCase.nextOfKinPhone,
      };
    }
    return {
      name: currentCase.nextOfKinName,
      phone: currentCase.nextOfKinPhone,
    };
  }, [currentCase, recipientType, currentStaff]);

  useEffect(() => {
    if (!isMessageEdited) {
      setMessage(
        buildDefaultMessage(
          currentCase,
          targetStage,
          recipientType,
          resolvedRecipient.name
        )
      );
    }
  }, [
    currentCase,
    targetStage,
    recipientType,
    resolvedRecipient.name,
    isMessageEdited,
  ]);

  const scheduledCount = reminders.filter((r) => r.status === 'Terjadwal').length;
  const sentCount = reminders.filter((r) => r.status === 'Terkirim').length;

  const filteredReminders = useMemo(() => {
    if (statusFilter === 'ALL') return reminders;
    return reminders.filter((r) => r.status === statusFilter);
  }, [reminders, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCase || !message.trim()) return;
    setSubmitting(true);
    try {
      const mins = Number(delayOption) || 15;
      const targetTime = new Date(Date.now() + mins * 60 * 1000).toLocaleTimeString(
        'id-ID',
        { hour: '2-digit', minute: '2-digit' }
      );
      await onCreateReminder({
        caseId: currentCase.id,
        targetStage,
        recipientType,
        recipientName: resolvedRecipient.name,
        recipientPhone: resolvedRecipient.phone,
        delayMinutes: mins,
        scheduledFor: `${targetTime} WIB (T+${mins} mnt)`,
        message: message.trim(),
        autoRepeat,
      });
      setIsMessageEdited(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAutoGen = async () => {
    if (!currentCase) return;
    setGenerating(true);
    try {
      await onAutoGenerate(currentCase.id);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Overview & Auto-Generate Banner */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Sistem Auto-Reminder WhatsApp Prosesi Jenazah
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Penjadwalan pengingat otomatis kepada staf pemulasaran dan wali keluarga agar setiap tahap syariah berjalan tepat waktu.
            </p>
          </div>

          <button
            type="button"
            disabled={generating || !currentCase || currentCase.stage === RitualStage.COMPLETED}
            onClick={handleAutoGen}
            className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start lg:self-auto cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {generating
                ? 'Menjadwalkan...'
                : 'Generate Pengingat Bertahap Otomatis'}
            </span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
          <div className="p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Pengingat Terjadwal (Antrean)
            </span>
            <p className="font-mono text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
              {scheduledCount}
            </p>
          </div>
          <div className="p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Terkirim via WhatsApp
            </span>
            <p className="font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {sentCount}
            </p>
          </div>
          <div className="p-4">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Kasus Prosesi Aktif
            </span>
            <p className="font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
              {activeCases.length}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Form & Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Schedule New Auto-Reminder Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Jadwalkan Pengingat WhatsApp Baru
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pesan dikirim otomatis oleh penjadwal server sesuai waktu target.
            </p>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Pilih Kasus Jenazah
            </span>
            <select
              value={caseId}
              onChange={(e) => {
                setCaseId(e.target.value);
                setIsMessageEdited(false);
              }}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.deceasedName} ({c.registrationNo})
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Tahap Prosesi Target
              </span>
              <select
                value={targetStage}
                onChange={(e) => {
                  setTargetStage(e.target.value as RitualStage);
                  setIsMessageEdited(false);
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              >
                {TARGET_STAGE_OPTIONS.map((opt) => (
                  <option key={opt.stage} value={opt.stage}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Penerima Pengingat
              </span>
              <select
                value={recipientType}
                onChange={(e) => {
                  setRecipientType(
                    e.target.value as RitualReminder['recipientType']
                  );
                  setIsMessageEdited(false);
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Keluarga">Wali Keluarga Duka</option>
                <option value="Staf">Staf / Ustadz Pembimbing</option>
                <option value="Keluarga & Staf">Keluarga & Staf</option>
              </select>
            </label>
          </div>

          {recipientType !== 'Keluarga' && (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Pilih Petugas / Tim Bertugas
              </span>
              <select
                value={selectedStaffId}
                onChange={(e) => {
                  setSelectedStaffId(e.target.value);
                  setIsMessageEdited(false);
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.role})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400 block">Tujuan WhatsApp</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 block truncate mt-0.5">
                {resolvedRecipient.name}
              </span>
              <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                {resolvedRecipient.phone}
              </span>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Jadwal Pengiriman
              </span>
              <select
                value={delayOption}
                onChange={(e) => setDelayOption(e.target.value as DelayOption)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="1">1 Menit Lagi (Uji Otomatis)</option>
                <option value="15">15 Menit Sebelum Tahap</option>
                <option value="30">30 Menit Sebelum Tahap</option>
                <option value="60">60 Menit Sebelum Tahap</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Template Pesan WhatsApp
              </span>
              {isMessageEdited && (
                <button
                  type="button"
                  onClick={() => setIsMessageEdited(false)}
                  className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Reset Template
                </button>
              )}
            </div>
            <textarea
              rows={4}
              required
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setIsMessageEdited(true);
              }}
              className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 leading-relaxed"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRepeat}
              onChange={(e) => setAutoRepeat(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>Ulangi pengingat otomatis jika tahap belum ditandai selesai</span>
          </label>

          <button
            type="submit"
            disabled={submitting || !currentCase}
            className="w-full h-9 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>
              {submitting ? 'Menjadwalkan...' : 'Jadwalkan Pengingat WhatsApp'}
            </span>
          </button>
        </form>

        {/* Right: Reminder Queue & Delivery Log */}
        <div className="xl:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Antrean & Riwayat Pengingat Terjadwal
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pengingat berstatus Terjadwal dipantau otomatis setiap 15 detik atau dapat dikirim seketika.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto">
              {(
                [
                  { id: 'ALL', label: `Semua (${reminders.length})` },
                  { id: 'Terjadwal', label: `Terjadwal (${scheduledCount})` },
                  { id: 'Terkirim', label: `Terkirim (${sentCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReminders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada pengingat pada status ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredReminders.map((r) => {
                const isScheduled = r.status === 'Terjadwal';
                const isSent = r.status === 'Terkirim';
                const stageName =
                  TARGET_STAGE_OPTIONS.find((s) => s.stage === r.targetStage)?.label ||
                  r.targetStage;

                return (
                  <div key={r.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        {isSent ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Terkirim</span>
                          </span>
                        ) : isScheduled ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span>Terjadwal</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400">
                            <Ban className="h-3.5 w-3.5 shrink-0" />
                            <span>Dibatalkan</span>
                          </span>
                        )}
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {r.recipientType}: {r.recipientName}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {r.recipientPhone}
                        </span>
                      </div>

                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {isSent && r.sentAt
                          ? `Terkirim ${r.sentAt}`
                          : `Jadwal: ${r.scheduledFor}`}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.deceasedName}
                      </span>{' '}
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>{' '}
                      <span>Target Tahap: {stageName}</span>
                      {r.autoRepeat && isScheduled && (
                        <>
                          {' '}
                          <span className="text-slate-400" aria-hidden="true">
                            ·
                          </span>{' '}
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Auto-ulang aktif
                          </span>
                        </>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800">
                      {r.message}
                    </p>

                    {isScheduled && (
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onCancelReminder(r.id)}
                          className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Batalkan
                        </button>
                        <button
                          type="button"
                          onClick={() => onDispatchNow(r.id)}
                          className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="h-3 w-3" />
                          <span>Kirim WhatsApp Sekarang</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
