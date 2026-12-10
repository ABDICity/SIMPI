import { useEffect, useState, useCallback } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import {
  CurrencyCode,
  FinancialTransaction,
  FuneralCase,
  KpiTargets,
  Language,
  LayoutDensity,
  NavSection,
  NotificationLog,
  RitualReminder,
  RitualStage,
  SimpiDataSnapshot,
  TakziyahRequest,
  TakziyahSavedDraft,
  ThemeMode,
  WaqfContribution,
  WaqfMaintenanceAllocation,
} from './types/simpi';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DashboardOverview } from './components/DashboardOverview';
import { BurialGisModule } from './components/BurialGisModule';
import { FuneralRitualModule } from './components/FuneralRitualModule';
import { InventoryModule } from './components/InventoryModule';
import { FinanceModule } from './components/FinanceModule';
import { WaqfDonationModule } from './components/WaqfDonationModule';
import { TakziyahAssistantModule } from './components/TakziyahAssistantModule';
import { FamilyDirectoryModule } from './components/FamilyDirectoryModule';
import { SdgsFrameworkModule } from './components/SdgsFrameworkModule';
import { SecurityApiModule } from './components/SecurityApiModule';
import { EmergencyChatWidget } from './components/EmergencyChatWidget';
import { NewRegistrationModal } from './components/NewRegistrationModal';
import { AiwVerificationModal } from './components/AiwVerificationModal';
import { simpiApi } from './services/simpiApi';

export default function App() {
  const [data, setData] = useState<SimpiDataSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [language, setLanguage] = useState<Language>('id');
  const [currency, setCurrency] = useState<CurrencyCode>('IDR');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [density, setDensity] = useState<LayoutDensity>('comfortable');
  const [searchQuery, setSearchQuery] = useState('');

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [newCaseModalOpen, setNewCaseModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [qrVerifyParams, setQrVerifyParams] = useState<{
    certNo: string;
    sig: string | null;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const sp = new URLSearchParams(window.location.search);
    const certNo = sp.get('verify_aiw');
    if (!certNo) return null;
    return { certNo, sig: sp.get('sig') };
  });
  const [scannedPlotCode, setScannedPlotCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('scan_plot');
  });

  useEffect(() => {
    if (qrVerifyParams) {
      setActiveSection('waqf');
    } else if (scannedPlotCode) {
      setActiveSection('gis');
    }
  }, [qrVerifyParams, scannedPlotCode]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
  }, [language]);

  const fetchSnapshot = useCallback(async () => {
    try {
      const snapshot = await simpiApi.getSnapshot();
      setData(snapshot);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan jaringan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSnapshot();
  }, [fetchSnapshot]);

  const hasScheduledReminders = Boolean(
    data?.reminders?.some((r) => r.status === 'Terjadwal')
  );

  useEffect(() => {
    if (!hasScheduledReminders) return;
    const timer = setInterval(() => {
      fetchSnapshot();
    }, 15000);
    return () => clearInterval(timer);
  }, [hasScheduledReminders, fetchSnapshot]);

  const handleReservePlot = async (
    plotId: string,
    payload: { familyContact: string; deceasedName: string; paymentMethod: FinancialTransaction['paymentMethod'] }
  ) => {
    await simpiApi.reservePlot(plotId, payload);
    await fetchSnapshot();
    showToast('Kavling makam GIS berhasil dipesan & notifikasi WhatsApp terkirim.');
  };

  const handleCreateCase = async (
    payload: Partial<FuneralCase> & {
      paymentMethod?: FinancialTransaction['paymentMethod'];
      currencyPaid?: CurrencyCode;
    }
  ) => {
    await simpiApi.createCase(payload);
    await fetchSnapshot();
    showToast('Registrasi jenazah tersimpan & notifikasi keluarga otomatis terkirim.');
  };

  const handleAdvanceStage = async (
    caseId: string,
    nextStage: RitualStage,
    notifyChannel: NotificationLog['channel'] = 'WhatsApp'
  ) => {
    await simpiApi.advanceStage(caseId, nextStage, notifyChannel);
    await fetchSnapshot();
    showToast(`Tahap prosesi diperbarui & notifikasi ${notifyChannel} terkirim ke wali keluarga.`);
  };

  const handleRestock = async (itemId: string, quantity: number) => {
    await simpiApi.restockInventory(itemId, quantity);
    await fetchSnapshot();
    showToast(`Pengadaan +${quantity} unit berhasil dicatat di inventaris & buku kas.`);
  };

  const handleCreateTransaction = async (payload: Partial<FinancialTransaction>) => {
    await simpiApi.createTransaction(payload);
    await fetchSnapshot();
    showToast('Pembayaran digital terverifikasi & tercatat di laporan keuangan.');
  };

  const handleSendNotification = async (payload: Partial<NotificationLog>) => {
    await simpiApi.sendNotification(payload);
    await fetchSnapshot();
    showToast(`Notifikasi ${payload.channel || 'WhatsApp'} berhasil dikirim.`);
  };

  const handleToggleUserSecurity = async (
    userId: string,
    patch: { twoFactorEnabled?: boolean; biometricEnrolled?: boolean }
  ) => {
    await simpiApi.toggleUserSecurity(userId, patch);
    await fetchSnapshot();
    showToast('Konfigurasi keamanan akun staf diperbarui.');
  };

  const handleCreateApiKey = async (name: string, scope: string) => {
    await simpiApi.createApiKey(name, scope);
    await fetchSnapshot();
    showToast('Kunci API interoperabilitas baru berhasil diterbitkan.');
  };

  const handleSendChat = async (text: string, urgent?: boolean) => {
    await simpiApi.sendChat(text, urgent);
    await fetchSnapshot();
  };

  const handleUpdateKpiTargets = async (next: Omit<KpiTargets, 'updatedAt'>) => {
    await simpiApi.updateKpiTargets(next);
    await fetchSnapshot();
    showToast('Target KPI bulanan berhasil disimpan & grafik perbandingan diperbarui.');
  };

  const handleCreateReminder = async (payload: {
    caseId: string;
    targetStage: RitualStage;
    recipientType: RitualReminder['recipientType'];
    recipientName: string;
    recipientPhone: string;
    delayMinutes: number;
    scheduledFor: string;
    message: string;
    autoRepeat: boolean;
  }) => {
    await simpiApi.createReminder(payload);
    await fetchSnapshot();
    showToast('Auto-Reminder WhatsApp berhasil dijadwalkan.');
  };

  const handleAutoGenerateReminders = async (caseId: string) => {
    await simpiApi.autoGenerateReminders(caseId);
    await fetchSnapshot();
    showToast('Rangkaian pengingat WhatsApp otomatis untuk tahap tersisa telah dibuat.');
  };

  const handleDispatchReminder = async (reminderId: string) => {
    await simpiApi.dispatchReminder(reminderId);
    await fetchSnapshot();
    showToast('Pengingat WhatsApp berhasil dikirim ke penerima & tercatat di log.');
  };

  const handleCancelReminder = async (reminderId: string) => {
    await simpiApi.cancelReminder(reminderId);
    await fetchSnapshot();
    showToast('Jadwal pengingat WhatsApp dibatalkan.');
  };

  const handleContributeWaqf = async (payload: {
    programId: string;
    donorName: string;
    donorType: WaqfContribution['donorType'];
    isAnonymous: boolean;
    dedicatedTo?: string;
    paymentMethod: FinancialTransaction['paymentMethod'];
    currencyPaid: CurrencyCode;
    amountIdr: number;
    donorPhone?: string;
  }) => {
    await simpiApi.contributeWaqf(payload);
    await fetchSnapshot();
    showToast('Kontribusi wakaf terverifikasi, Akta AIW diterbitkan & masuk buku kas.');
  };

  const handleAllocateWaqf = async (payload: {
    programId: string;
    zone: string;
    activity: string;
    vendorOrTeam: string;
    amountIdr: number;
    status: WaqfMaintenanceAllocation['status'];
  }) => {
    await simpiApi.allocateWaqfMaintenance(payload);
    await fetchSnapshot();
    showToast('Penyaluran pemeliharaan jangka panjang tercatat & saldo dana abadi diperbarui.');
  };

  const handleGenerateTakziyah = async (
    payload: TakziyahRequest
  ): Promise<TakziyahSavedDraft> => {
    const draft = await simpiApi.generateTakziyahDraft(payload);
    await fetchSnapshot();
    showToast(`Naskah "${draft.docType}" untuk ${draft.deceasedName} berhasil disusun & disimpan.`);
    return draft;
  };

  const handleAuditExport = async (payload: {
    module: string;
    format: 'PDF' | 'CSV' | 'EXCEL';
    reportId: string;
    recordCount: number;
    filters: string;
  }) => {
    showToast(`Laporan ${payload.format} (${payload.module}) berhasil diunduh · Audit ID ${payload.reportId}`);
    try {
      await simpiApi.recordAuditExport(payload);
      await fetchSnapshot();
    } catch {
      // Non-blocking audit telemetry
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-48 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="h-32 w-full bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
            Gagal Memuat Platform SIMPI
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <button
            type="button"
            onClick={fetchSnapshot}
            className="h-9 px-4 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
          >
            Muat Ulang Data
          </button>
        </div>
      </div>
    );
  }

  const lowStockCount = data.inventory.filter((i) => i.stock <= i.minThreshold).length;
  const activeCasesCount = data.cases.filter((c) => c.stage !== RitualStage.COMPLETED).length;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        language={language}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        lowStockCount={lowStockCount}
        activeCasesCount={activeCasesCount}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar
          activeSection={activeSection}
          language={language}
          onChangeLanguage={setLanguage}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          currency={currency}
          onChangeCurrency={setCurrency}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          unreadNotifications={data.notifications.length}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenNewCase={() => setNewCaseModalOpen(true)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main className={`flex-1 ${density === 'compact' ? 'p-4 lg:p-5' : 'p-5 lg:p-8'} max-w-[1440px] w-full mx-auto`}>
          {activeSection === 'dashboard' && (
            <DashboardOverview
              data={data}
              language={language}
              currency={currency}
              searchQuery={searchQuery}
              onNavigate={setActiveSection}
              onAdvanceStage={(id, stage) => handleAdvanceStage(id, stage)}
              onUpdateKpiTargets={handleUpdateKpiTargets}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'gis' && (
            <BurialGisModule
              plots={data.plots}
              currency={currency}
              searchQuery={searchQuery}
              scannedPlotCode={scannedPlotCode}
              onClearScannedPlot={() => {
                setScannedPlotCode(null);
                if (typeof window !== 'undefined' && window.location.search.includes('scan_plot')) {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('scan_plot');
                  window.history.replaceState({}, '', url.pathname + url.search);
                }
              }}
              onReservePlot={handleReservePlot}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'funeral' && (
            <FuneralRitualModule
              cases={data.cases}
              providers={data.providers}
              reminders={data.reminders || []}
              currency={currency}
              onAdvanceStage={handleAdvanceStage}
              onCreateReminder={handleCreateReminder}
              onAutoGenerateReminders={handleAutoGenerateReminders}
              onDispatchReminder={handleDispatchReminder}
              onCancelReminder={handleCancelReminder}
            />
          )}

          {activeSection === 'inventory' && (
            <InventoryModule
              inventory={data.inventory}
              currency={currency}
              searchQuery={searchQuery}
              onRestock={handleRestock}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'finance' && (
            <FinanceModule
              transactions={data.transactions}
              cases={data.cases}
              currency={currency}
              onChangeCurrency={setCurrency}
              onCreateTransaction={handleCreateTransaction}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'waqf' && (
            <WaqfDonationModule
              programs={data.waqfPrograms || []}
              contributions={data.waqfContributions || []}
              allocations={data.waqfAllocations || []}
              currency={currency}
              searchQuery={searchQuery}
              onContribute={handleContributeWaqf}
              onAllocate={handleAllocateWaqf}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'takziyah' && (
            <TakziyahAssistantModule
              cases={data.cases}
              drafts={data.takziyahDrafts || []}
              language={language}
              onGenerateDraft={handleGenerateTakziyah}
              onSendWhatsApp={handleSendNotification}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'directory' && (
            <FamilyDirectoryModule
              cases={data.cases}
              providers={data.providers}
              notifications={data.notifications}
              onSendNotification={handleSendNotification}
            />
          )}

          {activeSection === 'sdgs' && (
            <SdgsFrameworkModule
              data={data}
              currency={currency}
              onNavigate={setActiveSection}
              onAuditExport={handleAuditExport}
            />
          )}

          {activeSection === 'security' && (
            <SecurityApiModule
              data={data}
              currency={currency}
              users={data.users}
              auditLogs={data.auditLogs}
              apiKeys={data.apiKeys}
              cases={data.cases}
              theme={theme}
              onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              language={language}
              onChangeLanguage={setLanguage}
              density={density}
              onChangeDensity={setDensity}
              onToggleUserSecurity={handleToggleUserSecurity}
              onCreateApiKey={handleCreateApiKey}
              onAuditExport={handleAuditExport}
            />
          )}
        </main>
      </div>

      {/* Notifications Slide-Over Drawer */}
      {notificationsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs no-print">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Pusat Notifikasi Real-Time
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  WhatsApp · SMS · Email · Push Terkirim
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close notifications"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {data.notifications.map((n) => (
                <div key={n.id} className="p-4 space-y-1 text-xs">
                  <div className="flex items-center justify-between font-medium text-slate-900 dark:text-slate-100">
                    <span>{n.channel} · {n.recipient}</span>
                    <span className="font-mono text-slate-400">{n.timestamp}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-5 left-5 z-50 max-w-sm px-4 py-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium shadow-xl flex items-center gap-2 no-print">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <NewRegistrationModal
        open={newCaseModalOpen}
        onClose={() => setNewCaseModalOpen(false)}
        availablePlots={data.plots}
        currency={currency}
        onSubmitCase={handleCreateCase}
      />

      <EmergencyChatWidget
        messages={data.chatMessages}
        onSendMessage={handleSendChat}
      />

      <AiwVerificationModal
        open={Boolean(qrVerifyParams)}
        onClose={() => {
          setQrVerifyParams(null);
          if (typeof window !== 'undefined' && window.location.search.includes('verify_aiw')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('verify_aiw');
            url.searchParams.delete('sig');
            window.history.replaceState({}, '', url.pathname + url.search);
          }
        }}
        contribution={
          qrVerifyParams
            ? (data.waqfContributions || []).find(
                (c) => c.certificateNo.toLowerCase() === qrVerifyParams.certNo.toLowerCase()
              ) || null
            : null
        }
        program={
          qrVerifyParams
            ? (data.waqfPrograms || []).find(
                (p) =>
                  p.id ===
                  (data.waqfContributions || []).find(
                    (c) => c.certificateNo.toLowerCase() === qrVerifyParams.certNo.toLowerCase()
                  )?.programId
              )
            : undefined
        }
        currency={currency}
        scannedCertNo={qrVerifyParams?.certNo || null}
        scannedSignature={qrVerifyParams?.sig || null}
        onDownloaded={handleAuditExport}
      />
    </div>
  );
}
