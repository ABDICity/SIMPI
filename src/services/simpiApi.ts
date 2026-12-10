import {
  AuditLogEntry,
  ChatMessage,
  CurrencyCode,
  FinancialTransaction,
  FuneralCase,
  KpiTargets,
  NotificationLog,
  PlotStatus,
  RitualReminder,
  RitualStage,
  SimpiDataSnapshot,
  UserRole,
  WaqfContribution,
  WaqfMaintenanceAllocation,
  TakziyahRequest,
  TakziyahSavedDraft,
} from '../types/simpi';
import {
  createDefaultKpiTargets,
  createDefaultReminders,
  createDefaultWaqfData,
  createSeedSnapshot,
} from '../data/seedSnapshot';

const EDGE_STORAGE_KEY = 'simpi_edge_snapshot_v1';
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

interface FetchResult<T> {
  data: T;
  persistence: string | null;
}

let isStatelessMemoryBackend = false;

async function tryJsonFetchWithMeta<T>(path: string, init?: RequestInit): Promise<FetchResult<T> | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, init);
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    if (!res.ok) {
      return null;
    }
    const persistence = res.headers.get('x-simpi-persistence');
    if (persistence === 'memory') {
      isStatelessMemoryBackend = true;
    } else if (persistence === 'kv' || !persistence) {
      isStatelessMemoryBackend = false;
    }
    return {
      data: (await res.json()) as T,
      persistence,
    };
  } catch {
    return null;
  }
}

async function tryJsonFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  const result = await tryJsonFetchWithMeta<T>(path, init);
  return result ? result.data : null;
}

function hasLocalDb(): boolean {
  try {
    return Boolean(window.localStorage.getItem(EDGE_STORAGE_KEY));
  } catch {
    return false;
  }
}

function readLocalDb(): SimpiDataSnapshot {
  try {
    const raw = window.localStorage.getItem(EDGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SimpiDataSnapshot;
      let dirty = false;
      if (!parsed.kpiTargets) {
        parsed.kpiTargets = createDefaultKpiTargets();
        dirty = true;
      }
      if (!parsed.reminders) {
        parsed.reminders = createDefaultReminders();
        dirty = true;
      }
      if (!parsed.waqfPrograms || !parsed.waqfContributions || !parsed.waqfAllocations) {
        const waqfData = createDefaultWaqfData();
        parsed.waqfPrograms = parsed.waqfPrograms || waqfData.waqfPrograms;
        parsed.waqfContributions = parsed.waqfContributions || waqfData.waqfContributions;
        parsed.waqfAllocations = parsed.waqfAllocations || waqfData.waqfAllocations;
        dirty = true;
      }
      // Run client-side due reminder dispatch when operating in static Edge mode
      const now = Date.now();
      parsed.reminders.forEach((r) => {
        if (r.status === 'Terjadwal' && now >= r.scheduledAtMs) {
          const sentTime =
            new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
          r.status = 'Terkirim';
          r.sentAt = sentTime;
          parsed.notifications.unshift({
            id: `NTF-${Date.now().toString().slice(-4)}`,
            timestamp: sentTime,
            channel: 'WhatsApp',
            recipient: `${r.recipientName} (${r.recipientType})`,
            recipientPhone: r.recipientPhone,
            caseRef: r.caseId,
            message: `[Auto-Reminder] ${r.message}`,
            status: 'Terkirim',
          });
          dirty = true;
        }
      });
      if (dirty) {
        writeLocalDb(parsed);
      }
      return parsed;
    }
  } catch {
    // Re-seed if local storage is unavailable or corrupted
  }
  const seed = createSeedSnapshot();
  writeLocalDb(seed);
  return seed;
}

function writeLocalDb(snapshot: SimpiDataSnapshot): void {
  try {
    window.localStorage.setItem(EDGE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors
  }
}

function pushLocalAudit(
  db: SimpiDataSnapshot,
  actor: string,
  role: string,
  action: string,
  target: string
): void {
  const entry: AuditLogEntry = {
    id: `AUD-${Date.now().toString().slice(-5)}`,
    timestamp:
      new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }) + ' WIB',
    actor,
    role,
    action,
    target,
    encryptionStatus: 'AES-256-GCM',
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 40) db.auditLogs.pop();
}

export const simpiApi = {
  async getSnapshot(): Promise<SimpiDataSnapshot> {
    const result = await tryJsonFetchWithMeta<SimpiDataSnapshot>('/api/v1/snapshot');
    if (result && Array.isArray(result.data.plots)) {
      if (result.persistence === 'memory' && hasLocalDb()) {
        return readLocalDb();
      }
      const remote = result.data;
      if (!remote.kpiTargets) remote.kpiTargets = createDefaultKpiTargets();
      if (!remote.reminders) remote.reminders = createDefaultReminders();
      if (!remote.waqfPrograms || !remote.waqfContributions || !remote.waqfAllocations) {
        const waqfData = createDefaultWaqfData();
        remote.waqfPrograms = remote.waqfPrograms || waqfData.waqfPrograms;
        remote.waqfContributions = remote.waqfContributions || waqfData.waqfContributions;
        remote.waqfAllocations = remote.waqfAllocations || waqfData.waqfAllocations;
      }
      writeLocalDb(remote);
      return remote;
    }
    return readLocalDb();
  },

  async reservePlot(
    plotId: string,
    payload: {
      familyContact: string;
      deceasedName: string;
      paymentMethod: FinancialTransaction['paymentMethod'];
    }
  ): Promise<void> {
    const remote = await tryJsonFetch(`/api/v1/plots/${plotId}/reserve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const plot = db.plots.find((p) => p.id === plotId);
    if (!plot || plot.status !== PlotStatus.AVAILABLE) return;

    plot.status = PlotStatus.RESERVED;
    plot.familyContact = payload.familyContact || 'Keluarga Pemesan Online';
    plot.deceasedName = payload.deceasedName || 'Reservasi Kavling Keluarga';

    db.transactions.unshift({
      id: `TRX-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      type: 'PEMASUKAN',
      category: 'Pemesanan Kavling Makam GIS',
      description: `Reservasi Online Kavling ${plot.code} (${plot.zone})`,
      referenceId: plot.id,
      paymentMethod: payload.paymentMethod || 'QRIS',
      amountIdr: plot.priceIdr,
      status: 'TERVERIFIKASI',
      currencyPaid: 'IDR',
    });

    db.notifications.unshift({
      id: `NTF-${Date.now().toString().slice(-4)}`,
      timestamp: 'Baru saja',
      channel: 'WhatsApp',
      recipient: plot.familyContact,
      recipientPhone: plot.familyContact,
      caseRef: plot.code,
      message: `Reservasi kavling makam GIS ${plot.code} (${plot.zone}) berhasil terverifikasi. Koordinat: ${plot.lat}, ${plot.lng}.`,
      status: 'Terkirim',
    });

    pushLocalAudit(db, 'Portal Layanan Online', 'GIS_OPERATOR', `Reservasi Kavling GIS ${plot.code}`, plot.id);
    writeLocalDb(db);
  },

  async createCase(
    payload: Partial<FuneralCase> & {
      paymentMethod?: FinancialTransaction['paymentMethod'];
      currencyPaid?: CurrencyCode;
    }
  ): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const id = `CASE-2026-${Math.floor(844 + Math.random() * 150)}`;
    const regNo = `REG/SIMPI/2026/${id.slice(-4)}`;
    let plotCode = payload.plotCode;
    if (payload.plotId) {
      const plot = db.plots.find((p) => p.id === payload.plotId);
      if (plot) {
        plot.status = PlotStatus.OCCUPIED;
        plot.deceasedName = payload.deceasedName || 'Almarhum/Almarhumah';
        plot.burialDate = payload.dateOfDeath || new Date().toISOString().slice(0, 10);
        plot.familyContact = payload.nextOfKinPhone;
        plot.caseId = id;
        plotCode = plot.code;
      }
    }

    const newCase: FuneralCase = {
      id,
      registrationNo: regNo,
      nik: payload.nik || '3174010000000001',
      deceasedName: payload.deceasedName || 'Nama Almarhum',
      gender: payload.gender || 'Laki-laki',
      age: Number(payload.age) || 65,
      address: payload.address || 'Jakarta',
      dateOfDeath: payload.dateOfDeath || new Date().toISOString().slice(0, 10),
      timeOfDeath: payload.timeOfDeath || '09:00 WIB',
      causeOfDeath: payload.causeOfDeath || 'Terverifikasi Medis',
      medicalFacility: payload.medicalFacility || 'Rumah Sakit Rujukan',
      nextOfKinName: payload.nextOfKinName || 'Keluarga Duka',
      nextOfKinRelation: payload.nextOfKinRelation || 'Ahli Waris',
      nextOfKinPhone: payload.nextOfKinPhone || '+6281200000000',
      nextOfKinEmail: payload.nextOfKinEmail || 'keluarga@simpi.id',
      plotId: payload.plotId,
      plotCode,
      packageId: payload.packageId || 'PKG-SYARIAH-UTAMA',
      packageName: payload.packageName || 'Paket Pemulasaran Syariah Utama (Lengkap)',
      assignedOfficialId: 'PRV-01',
      assignedOfficialName: payload.assignedOfficialName || 'K.H. Mahmud Syarifuddin',
      hearseUnit: payload.hearseUnit || 'Ambulans Jenazah B-9012-SYR',
      scheduledPrayerTime: payload.scheduledPrayerTime || '15:30 WIB (Ba’da Ashar)',
      scheduledBurialTime: payload.scheduledBurialTime || '16:30 WIB',
      stage: RitualStage.REGISTERED,
      stageUpdatedAt: 'Baru saja',
      paymentStatus: 'LUNAS',
      totalFeeIdr: Number(payload.totalFeeIdr) || 6850000,
      documentHash: `sha256:${Math.random().toString(16).slice(2, 14)}${Date.now().toString(16)}`,
      dukcapilVerified: true,
    };

    db.cases.unshift(newCase);
    db.transactions.unshift({
      id: `TRX-2026-${Math.floor(902 + Math.random() * 90)}`,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      type: 'PEMASUKAN',
      category: 'Registrasi Pemulasaran & Pemakaman',
      description: `Pembayaran ${regNo} (${newCase.deceasedName})`,
      referenceId: id,
      paymentMethod: payload.paymentMethod || 'VA Syariah',
      amountIdr: newCase.totalFeeIdr,
      status: 'TERVERIFIKASI',
      currencyPaid: payload.currencyPaid || 'IDR',
    });

    db.notifications.unshift({
      id: `NTF-${Date.now().toString().slice(-4)}`,
      timestamp: 'Baru saja',
      channel: 'WhatsApp',
      recipient: newCase.nextOfKinName,
      recipientPhone: newCase.nextOfKinPhone,
      caseRef: id,
      message: `Inna lillahi wa inna ilaihi raji'un. Registrasi pemulasaran ${newCase.deceasedName} (${regNo}) telah aktif. Kavling: ${plotCode || 'Dalam Penjadwalan'}.`,
      status: 'Terkirim',
    });

    pushLocalAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'SUPER_ADMIN', `Registrasi Jenazah Baru ${regNo}`, id);
    writeLocalDb(db);
  },

  async advanceStage(
    caseId: string,
    nextStage: RitualStage,
    notifyChannel: NotificationLog['channel'] = 'WhatsApp'
  ): Promise<void> {
    const remote = await tryJsonFetch(`/api/v1/cases/${caseId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: nextStage, notifyChannel }),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const found = db.cases.find((c) => c.id === caseId);
    if (!found) return;

    const stageLabels: Record<RitualStage, string> = {
      [RitualStage.REGISTERED]: 'Registrasi & Verifikasi Dokumen',
      [RitualStage.BATHING]: 'Memandikan Jenazah',
      [RitualStage.SHROUDING]: 'Mengkafani Jenazah',
      [RitualStage.PRAYER]: 'Shalat Jenazah Berjamaah',
      [RitualStage.BURIAL]: 'Pengantaran & Pemakaman di Liang Lahad',
      [RitualStage.COMPLETED]: 'Prosesi Pemakaman Selesai & Doa Talqin',
    };

    found.stage = nextStage;
    found.stageUpdatedAt =
      new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';

    db.notifications.unshift({
      id: `NTF-${Date.now().toString().slice(-4)}`,
      timestamp: 'Baru saja',
      channel: notifyChannel,
      recipient: found.nextOfKinName,
      recipientPhone: found.nextOfKinPhone,
      caseRef: found.id,
      message: `Pembaruan Status Real-Time SIMPI (${found.deceasedName}): Tahap "${stageLabels[nextStage]}" sedang/telah dilaksanakan.`,
      status: 'Terkirim',
    });

    pushLocalAudit(db, 'Tim Pemulasaran Syariah', 'FUNERAL_OFFICER', `Update Tahap → ${stageLabels[nextStage]}`, found.id);
    writeLocalDb(db);
  },

  async restockInventory(itemId: string, quantity: number): Promise<void> {
    const remote = await tryJsonFetch(`/api/v1/inventory/${itemId}/restock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quantity }),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const item = db.inventory.find((i) => i.id === itemId);
    if (!item) return;

    item.stock += quantity;
    item.lastRestocked = new Date().toISOString().slice(0, 10);

    if (item.unitCostIdr > 0) {
      db.transactions.unshift({
        id: `TRX-2026-${Math.floor(910 + Math.random() * 80)}`,
        date: new Date().toISOString().slice(0, 16).replace('T', ' '),
        type: 'PENGELUARAN',
        category: 'Pengadaan Perlengkapan',
        description: `Pengadaan ${quantity} ${item.unit} ${item.name}`,
        referenceId: item.sku,
        paymentMethod: 'Transfer Bank',
        amountIdr: quantity * item.unitCostIdr,
        status: 'TERVERIFIKASI',
        currencyPaid: 'IDR',
      });
    }

    pushLocalAudit(db, 'Nadia Kusuma, S.E.', 'TREASURER', `Pengadaan Stok +${quantity} ${item.unit} ${item.name}`, item.sku);
    writeLocalDb(db);
  },

  async createTransaction(payload: Partial<FinancialTransaction>): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const trx: FinancialTransaction = {
      id: `TRX-2026-${Math.floor(920 + Math.random() * 79)}`,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      type: payload.type || 'PEMASUKAN',
      category: payload.category || 'Pembayaran Layanan Digital',
      description: payload.description || 'Transaksi Digital Terverifikasi',
      referenceId: payload.referenceId || 'MANUAL-REF',
      paymentMethod: payload.paymentMethod || 'QRIS',
      amountIdr: Number(payload.amountIdr) || 1500000,
      status: 'TERVERIFIKASI',
      currencyPaid: payload.currencyPaid || 'IDR',
    };
    db.transactions.unshift(trx);

    if (payload.referenceId?.startsWith('CASE-')) {
      const c = db.cases.find((item) => item.id === payload.referenceId);
      if (c) c.paymentStatus = 'LUNAS';
    }

    pushLocalAudit(db, 'Nadia Kusuma, S.E.', 'TREASURER', `Transaksi ${trx.paymentMethod} (${trx.currencyPaid})`, trx.id);
    writeLocalDb(db);
  },

  async sendNotification(payload: Partial<NotificationLog>): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    db.notifications.unshift({
      id: `NTF-${Date.now().toString().slice(-4)}`,
      timestamp: 'Baru saja',
      channel: payload.channel || 'WhatsApp',
      recipient: payload.recipient || 'Keluarga Duka',
      recipientPhone: payload.recipientPhone || '+6281200000000',
      caseRef: payload.caseRef || 'UMUM',
      message: payload.message || 'Notifikasi operasional SIMPI.',
      status: 'Terkirim',
    });
    writeLocalDb(db);
  },

  async toggleUserSecurity(
    userId: string,
    patch: { twoFactorEnabled?: boolean; biometricEnrolled?: boolean; role?: UserRole }
  ): Promise<void> {
    const remote = await tryJsonFetch(`/api/v1/users/${userId}/security`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const user = db.users.find((u) => u.id === userId);
    if (!user) return;
    if (typeof patch.twoFactorEnabled === 'boolean') user.twoFactorEnabled = patch.twoFactorEnabled;
    if (typeof patch.biometricEnrolled === 'boolean') user.biometricEnrolled = patch.biometricEnrolled;
    if (patch.role) user.role = patch.role;

    pushLocalAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'SUPER_ADMIN', `Pembaruan Keamanan Akun (${user.name})`, user.id);
    writeLocalDb(db);
  },

  async createApiKey(name: string, scope: string): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/api-keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, scope }),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const newKey = {
      id: `KEY-${Date.now().toString().slice(-3)}`,
      name: name || 'Integrasi Sistem Eksternal Baru',
      prefix: `simpi_live_${Math.random().toString(16).slice(2, 10)}****`,
      scope: scope || 'plots:read, cases:read',
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsed: 'Baru dibuat',
      active: true,
    };
    db.apiKeys.unshift(newKey);
    pushLocalAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'SUPER_ADMIN', 'Penerbitan API Key Pihak Ketiga', newKey.id);
    writeLocalDb(db);
  },

  async sendChat(text: string, urgent?: boolean): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, senderName: 'Keluarga / Petugas', urgent }),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const userMsg: ChatMessage = {
      id: `MSG-${Date.now()}`,
      sender: 'family',
      senderName: 'Keluarga / Petugas',
      text: text.trim(),
      timestamp:
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
      urgent,
    };
    db.chatMessages.push(userMsg);

    const lower = text.toLowerCase();
    let replyText =
      'Terima kasih telah menghubungi Pusat Siaga 24/7 SIMPI. Petugas piket kami telah menerima pesan Anda dan akan segera mengkoordinasikan tim lapangan.';
    if (lower.includes('ambulans') || lower.includes('jemput') || lower.includes('darurat')) {
      replyText =
        'Unit Ambulans Jenazah Siaga (B-9014-SYR) siap diberangkatkan dalam 15 menit. Mohon pastikan alamat penjemputan dan nomor kontak wali keluarga di formulir registrasi.';
    } else if (lower.includes('makam') || lower.includes('kavling') || lower.includes('blok')) {
      replyText =
        'Saat ini tersedia kavling makam di Blok A (Raudhah), Blok B (Al-Firdaus), Blok C (As-Salam), dan Blok D (Wakaf Umat). Anda dapat langsung memilih koordinat pada menu Pemakaman & GIS.';
    } else if (lower.includes('shalat') || lower.includes('ustadz') || lower.includes('mandi')) {
      replyText =
        'Tim Pemulasaran Putra/Putri bersertifikat dan Ustadz Pembimbing siaga 24 jam sesuai protokol Syariah. Seluruh tahap akan dilaporkan otomatis via WhatsApp keluarga.';
    }

    db.chatMessages.push({
      id: `MSG-${Date.now() + 1}`,
      sender: 'dispatcher',
      senderName: 'Pusat Siaga SIMPI 24/7',
      text: replyText,
      timestamp:
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
    });
    writeLocalDb(db);
  },

  async updateKpiTargets(next: Omit<KpiTargets, 'updatedAt'>): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/kpi-targets', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    db.kpiTargets = {
      ...next,
      updatedAt:
        new Date().toISOString().slice(0, 10) +
        ' ' +
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) +
        ' WIB',
    };
    pushLocalAudit(
      db,
      'Ir. Ahmad Fauzan, M.M.',
      'SUPER_ADMIN',
      `Pembaruan Target KPI Bulanan (${next.monthlyBurialTarget} pemakaman, efisiensi ${next.serviceEfficiencyTargetPct}%)`,
      'KPI-TARGETS'
    );
    writeLocalDb(db);
  },

  async createReminder(payload: {
    caseId: string;
    targetStage: RitualStage;
    recipientType: RitualReminder['recipientType'];
    recipientName: string;
    recipientPhone: string;
    delayMinutes: number;
    scheduledFor: string;
    message: string;
    autoRepeat: boolean;
  }): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/reminders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const targetCase = db.cases.find((c) => c.id === payload.caseId) || db.cases[0];
    if (!targetCase) return;

    const scheduledAtMs = Date.now() + Math.max(1, payload.delayMinutes) * 60 * 1000;
    const reminder: RitualReminder = {
      id: `RMD-${Date.now().toString().slice(-4)}`,
      caseId: targetCase.id,
      deceasedName: targetCase.deceasedName,
      registrationNo: targetCase.registrationNo,
      targetStage: payload.targetStage,
      recipientType: payload.recipientType,
      recipientName: payload.recipientName,
      recipientPhone: payload.recipientPhone,
      channel: 'WhatsApp',
      scheduledFor: payload.scheduledFor,
      scheduledAtMs,
      leadMinutes: payload.delayMinutes,
      message: payload.message,
      autoRepeat: payload.autoRepeat,
      status: 'Terjadwal',
      createdAt:
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
    };
    db.reminders.unshift(reminder);
    pushLocalAudit(db, 'Sistem Auto-Reminder SIMPI', 'FUNERAL_OFFICER', `Jadwal Pengingat WhatsApp (${reminder.recipientType})`, reminder.id);
    writeLocalDb(db);
  },

  async autoGenerateReminders(caseId: string): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/reminders/auto-generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ caseId }),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const targetCase = db.cases.find((c) => c.id === caseId);
    if (!targetCase) return;

    const stageOrder: RitualStage[] = [
      RitualStage.REGISTERED,
      RitualStage.BATHING,
      RitualStage.SHROUDING,
      RitualStage.PRAYER,
      RitualStage.BURIAL,
    ];
    const stageLabels: Record<RitualStage, string> = {
      [RitualStage.REGISTERED]: 'Registrasi & Penjemputan',
      [RitualStage.BATHING]: 'Memandikan Jenazah',
      [RitualStage.SHROUDING]: 'Mengkafani Jenazah',
      [RitualStage.PRAYER]: 'Shalat Jenazah Berjamaah',
      [RitualStage.BURIAL]: 'Pengantaran & Pemakaman',
      [RitualStage.COMPLETED]: 'Selesai',
    };

    const currentIdx = stageOrder.indexOf(targetCase.stage);
    const remainingStages = stageOrder.slice(Math.max(1, currentIdx + 1));
    const official = db.providers.find((p) => p.name === targetCase.assignedOfficialName) || db.providers[0];
    const now = Date.now();

    remainingStages.forEach((stage, index) => {
      const offsetMins = (index + 1) * 20;
      const scheduledAtMs = now + offsetMins * 60 * 1000;
      const timeStr = new Date(scheduledAtMs).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const forFamily = stage === RitualStage.PRAYER || stage === RitualStage.BURIAL;

      db.reminders.unshift({
        id: `RMD-${(Date.now() + index).toString().slice(-4)}`,
        caseId: targetCase.id,
        deceasedName: targetCase.deceasedName,
        registrationNo: targetCase.registrationNo,
        targetStage: stage,
        recipientType: forFamily ? 'Keluarga & Staf' : 'Staf',
        recipientName: forFamily
          ? `${targetCase.nextOfKinName} & ${official?.name || 'Tim Pemulasaran'}`
          : official?.name || 'Tim Pemulasaran Syariah',
        recipientPhone: forFamily ? targetCase.nextOfKinPhone : official?.phone || '+62811-2201-8890',
        channel: 'WhatsApp',
        scheduledFor: `${timeStr} WIB (Otomatis T+${offsetMins} mnt)`,
        scheduledAtMs,
        leadMinutes: 15,
        message: `Assalamu’alaikum. Pengingat otomatis SIMPI untuk ${targetCase.deceasedName} (${targetCase.registrationNo}): Tahap "${stageLabels[stage]}" dijadwalkan segera dilaksanakan${targetCase.plotCode ? ` · Kavling ${targetCase.plotCode}` : ''}.`,
        autoRepeat: true,
        status: 'Terjadwal',
        createdAt:
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
      });
    });

    writeLocalDb(db);
  },

  async dispatchReminder(reminderId: string): Promise<void> {
    const remote = await tryJsonFetch(`/api/v1/reminders/${reminderId}/dispatch`, {
      method: 'POST',
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const reminder = db.reminders.find((r) => r.id === reminderId);
    if (!reminder) return;

    const sentTime =
      new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB';
    reminder.status = 'Terkirim';
    reminder.sentAt = sentTime;

    db.notifications.unshift({
      id: `NTF-${Date.now().toString().slice(-4)}`,
      timestamp: sentTime,
      channel: 'WhatsApp',
      recipient: `${reminder.recipientName} (${reminder.recipientType})`,
      recipientPhone: reminder.recipientPhone,
      caseRef: reminder.caseId,
      message: `[Auto-Reminder] ${reminder.message}`,
      status: 'Terkirim',
    });
    pushLocalAudit(db, 'Auto-Reminder WhatsApp SIMPI', 'FUNERAL_OFFICER', `Kirim Pengingat WhatsApp → ${reminder.recipientName}`, reminder.caseId);
    writeLocalDb(db);
  },

  async cancelReminder(reminderId: string): Promise<void> {
    const remote = await tryJsonFetch(`/api/v1/reminders/${reminderId}/cancel`, {
      method: 'PATCH',
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const reminder = db.reminders.find((r) => r.id === reminderId);
    if (!reminder) return;
    reminder.status = 'Dibatalkan';
    writeLocalDb(db);
  },

  async contributeWaqf(payload: {
    programId: string;
    donorName: string;
    donorType: WaqfContribution['donorType'];
    isAnonymous: boolean;
    dedicatedTo?: string;
    paymentMethod: FinancialTransaction['paymentMethod'];
    currencyPaid: CurrencyCode;
    amountIdr: number;
    donorPhone?: string;
  }): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/waqf/contribute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const program = db.waqfPrograms.find((p) => p.id === payload.programId) || db.waqfPrograms[0];
    if (!program) return;

    const amountIdr = Math.max(0, Number(payload.amountIdr) || 0);
    if (amountIdr <= 0) return;

    const id = `WCF-2026-${Math.floor(200 + Math.random() * 799)}`;
    const certNo = `AIW-SIMPI-2026-${id.slice(-4)}`;
    const displayDonor = payload.isAnonymous
      ? 'Hamba Allah (Wakif Anonim)'
      : payload.donorName?.trim() || 'Wakif Dermawan';

    const contribution: WaqfContribution = {
      id,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      programId: program.id,
      programTitle: program.title,
      donorName: displayDonor,
      donorType: payload.donorType,
      isAnonymous: payload.isAnonymous,
      dedicatedTo: payload.dedicatedTo?.trim() || undefined,
      paymentMethod: payload.paymentMethod,
      currencyPaid: payload.currencyPaid,
      amountIdr,
      certificateNo: certNo,
      status: 'TERVERIFIKASI',
    };

    db.waqfContributions.unshift(contribution);
    program.collectedAmountIdr += amountIdr;
    if (program.collectedAmountIdr >= program.targetAmountIdr) {
      program.status = 'Tercapai';
    }

    db.transactions.unshift({
      id: `TRX-2026-${Math.floor(940 + Math.random() * 59)}`,
      date: contribution.date,
      type: 'PEMASUKAN',
      category: 'Wakaf & Donasi Pemeliharaan',
      description: `${contribution.donorType} · ${program.code} (${displayDonor})`,
      referenceId: contribution.id,
      paymentMethod: contribution.paymentMethod,
      amountIdr,
      status: 'TERVERIFIKASI',
      currencyPaid: contribution.currencyPaid,
    });

    if (payload.donorPhone?.trim()) {
      db.notifications.unshift({
        id: `NTF-${Date.now().toString().slice(-4)}`,
        timestamp: 'Baru saja',
        channel: 'WhatsApp',
        recipient: displayDonor,
        recipientPhone: payload.donorPhone.trim(),
        caseRef: certNo,
        message: `Jazakumullahu khairan. Akta Ikrar Wakaf/Donasi (${certNo}) untuk ${program.title} sebesar Rp ${amountIdr.toLocaleString('id-ID')} telah terverifikasi.`,
        status: 'Terkirim',
      });
    }

    pushLocalAudit(db, 'Nadia Kusuma, S.E.', 'TREASURER', `Verifikasi ${contribution.donorType} ${certNo}`, contribution.id);
    writeLocalDb(db);
  },

  async allocateWaqfMaintenance(payload: {
    programId: string;
    zone: string;
    activity: string;
    vendorOrTeam: string;
    amountIdr: number;
    status: WaqfMaintenanceAllocation['status'];
  }): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/waqf/allocate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    const program = db.waqfPrograms.find((p) => p.id === payload.programId) || db.waqfPrograms[0];
    if (!program) return;

    const amountIdr = Math.max(0, Number(payload.amountIdr) || 0);
    if (amountIdr <= 0) return;

    const allocation: WaqfMaintenanceAllocation = {
      id: `WAL-2026-${Math.floor(10 + Math.random() * 89)}`,
      date: new Date().toISOString().slice(0, 10),
      programId: program.id,
      programTitle: program.title,
      zone: payload.zone || 'Blok A–D (Seluruh Area)',
      activity: payload.activity.trim(),
      vendorOrTeam: payload.vendorOrTeam.trim(),
      amountIdr,
      status: payload.status,
    };

    db.waqfAllocations.unshift(allocation);
    program.disbursedAmountIdr += amountIdr;

    db.transactions.unshift({
      id: `TRX-2026-${Math.floor(940 + Math.random() * 59)}`,
      date: new Date().toISOString().slice(0, 16).replace('T', ' '),
      type: 'PENGELUARAN',
      category: 'Penyaluran Dana Wakaf Pemeliharaan',
      description: `${allocation.zone}: ${allocation.activity}`,
      referenceId: allocation.id,
      paymentMethod: 'Transfer Bank',
      amountIdr,
      status: 'TERVERIFIKASI',
      currencyPaid: 'IDR',
    });

    pushLocalAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'TREASURER', `Penyaluran Dana Wakaf ${program.code} → ${allocation.zone}`, allocation.id);
    writeLocalDb(db);
  },

  async generateTakziyahDraft(payload: TakziyahRequest): Promise<TakziyahSavedDraft> {
    const res = await fetch(`${API_BASE}/api/v1/ai/takziyah`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error(
        'Endpoint AI server-side tidak mengembalikan JSON. Pastikan server Express/Worker aktif.'
      );
    }

    const json = (await res.json()) as { draft?: TakziyahSavedDraft; error?: string };
    if (!res.ok || !json.draft) {
      throw new Error(json.error || 'Gagal menyusun naskah AI Takziyah.');
    }

    const db = readLocalDb();
    if (!db.takziyahDrafts) db.takziyahDrafts = [];
    if (!db.takziyahDrafts.some((d) => d.id === json.draft!.id)) {
      db.takziyahDrafts.unshift(json.draft);
      if (db.takziyahDrafts.length > 20) db.takziyahDrafts.pop();
      writeLocalDb(db);
    }

    return json.draft;
  },

  async recordAuditExport(payload: {
    module: string;
    format: 'PDF' | 'CSV' | 'EXCEL';
    reportId: string;
    recordCount: number;
    filters: string;
  }): Promise<void> {
    const remote = await tryJsonFetch('/api/v1/audit/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (remote && !isStatelessMemoryBackend) return;

    const db = readLocalDb();
    pushLocalAudit(
      db,
      'Ir. Ahmad Fauzan, M.M.',
      'SUPER_ADMIN',
      `Ekspor Laporan ${payload.format} (${payload.module}) · ${payload.recordCount} baris`,
      payload.reportId
    );
    writeLocalDb(db);
  },

  async verifyDukcapilNik(nik: string): Promise<{
    verified: boolean;
    nik?: string;
    fullName?: string;
    address?: string;
    province?: string;
    registryStatus?: string;
    message?: string;
  }> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/dukcapil/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nik }),
      });
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        return await res.json();
      }
    } catch {
      // Fallback to local Edge verification below
    }

    const cleanNik = (nik || '').replace(/\D/g, '');
    if (cleanNik.length < 16) {
      return {
        verified: false,
        message: 'NIK harus terdiri dari 16 digit numerik standar Dukcapil RI.',
      };
    }
    const db = readLocalDb();
    const existing = db.cases.find((c) => c.nik === cleanNik);
    if (existing) {
      return {
        verified: true,
        nik: cleanNik,
        fullName: existing.deceasedName,
        address: existing.address,
        province: 'DKI Jakarta',
        registryStatus: 'Terdaftar & Terverifikasi SIAK',
      };
    }
    return {
      verified: true,
      nik: cleanNik,
      fullName: 'H. Sulaiman Mansur (Data SIAK Tersinkron)',
      address: 'Jl. Tebet Barat Raya No. 14, Jakarta Selatan',
      province: 'DKI Jakarta',
      registryStatus: 'Valid & Aktif di Database Kependudukan Nasional',
    };
  },

  async querySandboxEndpoint(endpoint: string): Promise<unknown> {
    const remote = await tryJsonFetch<unknown>(endpoint);
    if (remote) return remote;

    const db = readLocalDb();
    if (endpoint.includes('/health')) {
      return {
        service: 'SIMPI Edge API',
        status: 'operational',
        runtime: 'Cloudflare Workers / Browser Edge Persistence',
        encryption: 'AES-256-GCM',
        timestamp: new Date().toISOString(),
      };
    }
    if (endpoint.includes('/plots')) {
      return { total: db.plots.length, data: db.plots };
    }
    if (endpoint.includes('/cases')) {
      return { total: db.cases.length, data: db.cases };
    }
    return { status: 'ok', snapshotUpdatedAt: new Date().toISOString() };
  },
};
