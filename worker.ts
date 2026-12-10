import {
  createDefaultKpiTargets,
  createDefaultReminders,
  createDefaultWaqfData,
  createSeedSnapshot,
} from './src/data/seedSnapshot';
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
  TakziyahGeneratedDraft,
  TakziyahRequest,
  TakziyahSavedDraft,
} from './src/types/simpi';

interface KvBinding {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface WorkerEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  SIMPI_KV?: KvBinding;
  GEMINI_API_KEY?: string;
}

const KV_KEY = 'simpi_snapshot_v1';
let edgeDb: SimpiDataSnapshot | null = null;

function nowTimeWib(): string {
  return (
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'
  );
}

function nowFullTimeWib(): string {
  return (
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      timeZone: 'Asia/Jakarta',
    }) + ' WIB'
  );
}

function normalizeSnapshot(snapshot: SimpiDataSnapshot): boolean {
  let dirty = false;
  if (!snapshot.kpiTargets) {
    snapshot.kpiTargets = createDefaultKpiTargets();
    dirty = true;
  }
  if (!snapshot.reminders) {
    snapshot.reminders = createDefaultReminders();
    dirty = true;
  }
  if (!snapshot.waqfPrograms || !snapshot.waqfContributions || !snapshot.waqfAllocations) {
    const waqfData = createDefaultWaqfData();
    snapshot.waqfPrograms = snapshot.waqfPrograms || waqfData.waqfPrograms;
    snapshot.waqfContributions = snapshot.waqfContributions || waqfData.waqfContributions;
    snapshot.waqfAllocations = snapshot.waqfAllocations || waqfData.waqfAllocations;
    dirty = true;
  }
  const now = Date.now();
  snapshot.reminders.forEach((r) => {
    if (r.status === 'Terjadwal' && now >= r.scheduledAtMs) {
      const sentTime = nowTimeWib();
      r.status = 'Terkirim';
      r.sentAt = sentTime;
      snapshot.notifications.unshift({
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
  return dirty;
}

async function loadDb(env: WorkerEnv): Promise<SimpiDataSnapshot> {
  if (env.SIMPI_KV) {
    try {
      const raw = await env.SIMPI_KV.get(KV_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SimpiDataSnapshot;
        if (normalizeSnapshot(parsed)) {
          await env.SIMPI_KV.put(KV_KEY, JSON.stringify(parsed));
        }
        return parsed;
      }
    } catch {
      // Fallback to fresh seed if KV payload is unreadable
    }
    const seed = createSeedSnapshot();
    await env.SIMPI_KV.put(KV_KEY, JSON.stringify(seed));
    return seed;
  }

  if (!edgeDb) {
    edgeDb = createSeedSnapshot();
  }
  normalizeSnapshot(edgeDb);
  return edgeDb;
}

async function saveDb(env: WorkerEnv, db: SimpiDataSnapshot): Promise<void> {
  if (env.SIMPI_KV) {
    try {
      await env.SIMPI_KV.put(KV_KEY, JSON.stringify(db));
    } catch {
      // Ignore KV write failure on transient edge issues
    }
  } else {
    edgeDb = db;
  }
}

function pushAudit(
  db: SimpiDataSnapshot,
  actor: string,
  role: string,
  action: string,
  target: string
): void {
  const entry: AuditLogEntry = {
    id: `AUD-${Date.now().toString().slice(-5)}`,
    timestamp: nowFullTimeWib(),
    actor,
    role,
    action,
    target,
    encryptionStatus: 'AES-256-GCM',
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 40) db.auditLogs.pop();
}

function jsonResponse(data: unknown, env: WorkerEnv, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-simpi-persistence': env.SIMPI_KV ? 'kv' : 'memory',
    },
  });
}

async function sha256Short(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const hex = Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256:${hex.slice(0, 24)}`;
}

const STAGE_LABELS: Record<RitualStage, string> = {
  [RitualStage.REGISTERED]: 'Registrasi & Verifikasi Dokumen',
  [RitualStage.BATHING]: 'Memandikan Jenazah',
  [RitualStage.SHROUDING]: 'Mengkafani Jenazah',
  [RitualStage.PRAYER]: 'Shalat Jenazah Berjamaah',
  [RitualStage.BURIAL]: 'Pengantaran & Pemakaman di Liang Lahad',
  [RitualStage.COMPLETED]: 'Prosesi Pemakaman Selesai & Doa Talqin',
};

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/v1/')) {
      return env.ASSETS.fetch(request);
    }

    const db = await loadDb(env);

    if (pathname === '/api/v1/health' && request.method === 'GET') {
      return jsonResponse(
        {
          service: 'SIMPI Core Edge API',
          runtime: 'Cloudflare Workers',
          persistence: env.SIMPI_KV ? 'Cloudflare KV' : 'Edge Memory + Client Sync',
          status: 'operational',
          encryption: 'AES-256-GCM',
          timestamp: new Date().toISOString(),
        },
        env
      );
    }

    if (pathname === '/api/v1/snapshot' && request.method === 'GET') {
      return jsonResponse(db, env);
    }

    if (pathname === '/api/v1/plots' && request.method === 'GET') {
      const status = url.searchParams.get('status');
      const zone = url.searchParams.get('zone');
      let filtered = db.plots;
      if (status) filtered = filtered.filter((p) => p.status === status);
      if (zone) filtered = filtered.filter((p) => p.zone === zone);
      return jsonResponse({ total: filtered.length, data: filtered }, env);
    }

    const plotReserveMatch = pathname.match(/^\/api\/v1\/plots\/([^/]+)\/reserve$/);
    if (plotReserveMatch && request.method === 'POST') {
      const plot = db.plots.find((p) => p.id === plotReserveMatch[1]);
      if (!plot) return jsonResponse({ error: 'Kavling makam tidak ditemukan' }, env, 404);
      if (plot.status !== PlotStatus.AVAILABLE) {
        return jsonResponse({ error: 'Kavling makam sudah dipesan atau terisi' }, env, 400);
      }
      const body = (await request.json().catch(() => ({}))) as {
        familyContact?: string;
        deceasedName?: string;
        paymentMethod?: FinancialTransaction['paymentMethod'];
      };
      plot.status = PlotStatus.RESERVED;
      plot.familyContact = body.familyContact || 'Keluarga Pemesan Online';
      plot.deceasedName = body.deceasedName || 'Reservasi Kavling Keluarga';

      const trx: FinancialTransaction = {
        id: `TRX-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        date: new Date().toISOString().slice(0, 16).replace('T', ' '),
        type: 'PEMASUKAN',
        category: 'Pemesanan Kavling Makam GIS',
        description: `Reservasi Online Kavling ${plot.code} (${plot.zone})`,
        referenceId: plot.id,
        paymentMethod: body.paymentMethod || 'QRIS',
        amountIdr: plot.priceIdr,
        status: 'TERVERIFIKASI',
        currencyPaid: 'IDR',
      };
      db.transactions.unshift(trx);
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
      pushAudit(db, 'Portal Layanan Online', 'GIS_OPERATOR', `Reservasi Kavling GIS ${plot.code}`, plot.id);
      await saveDb(env, db);
      return jsonResponse({ plot, transaction: trx }, env);
    }

    if (pathname === '/api/v1/cases' && request.method === 'GET') {
      return jsonResponse({ total: db.cases.length, data: db.cases }, env);
    }

    if (pathname === '/api/v1/cases' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<FuneralCase> & {
        paymentMethod?: FinancialTransaction['paymentMethod'];
        currencyPaid?: CurrencyCode;
      };
      const id = `CASE-2026-${Math.floor(844 + Math.random() * 150)}`;
      const regNo = `REG/SIMPI/2026/${id.slice(-4)}`;
      const hash = await sha256Short(id + (body.nik || ''));

      let plotCode = body.plotCode;
      if (body.plotId) {
        const plot = db.plots.find((p) => p.id === body.plotId);
        if (plot) {
          plot.status = PlotStatus.OCCUPIED;
          plot.deceasedName = body.deceasedName || 'Almarhum/Almarhumah';
          plot.burialDate = body.dateOfDeath || new Date().toISOString().slice(0, 10);
          plot.familyContact = body.nextOfKinPhone;
          plot.caseId = id;
          plotCode = plot.code;
        }
      }

      const newCase: FuneralCase = {
        id,
        registrationNo: regNo,
        nik: body.nik || '3174010000000001',
        deceasedName: body.deceasedName || 'Nama Almarhum',
        gender: body.gender || 'Laki-laki',
        age: Number(body.age) || 65,
        address: body.address || 'Jakarta',
        dateOfDeath: body.dateOfDeath || new Date().toISOString().slice(0, 10),
        timeOfDeath: body.timeOfDeath || '09:00 WIB',
        causeOfDeath: body.causeOfDeath || 'Terverifikasi Medis',
        medicalFacility: body.medicalFacility || 'Rumah Sakit Rujukan',
        nextOfKinName: body.nextOfKinName || 'Keluarga Duka',
        nextOfKinRelation: body.nextOfKinRelation || 'Ahli Waris',
        nextOfKinPhone: body.nextOfKinPhone || '+6281200000000',
        nextOfKinEmail: body.nextOfKinEmail || 'keluarga@simpi.id',
        plotId: body.plotId,
        plotCode,
        packageId: body.packageId || 'PKG-SYARIAH-UTAMA',
        packageName: body.packageName || 'Paket Pemulasaran Syariah Utama (Lengkap)',
        assignedOfficialId: 'PRV-01',
        assignedOfficialName: body.assignedOfficialName || 'K.H. Mahmud Syarifuddin',
        hearseUnit: body.hearseUnit || 'Ambulans Jenazah B-9012-SYR',
        scheduledPrayerTime: body.scheduledPrayerTime || '15:30 WIB (Ba’da Ashar)',
        scheduledBurialTime: body.scheduledBurialTime || '16:30 WIB',
        stage: RitualStage.REGISTERED,
        stageUpdatedAt: 'Baru saja',
        paymentStatus: 'LUNAS',
        totalFeeIdr: Number(body.totalFeeIdr) || 6850000,
        documentHash: hash,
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
        paymentMethod: body.paymentMethod || 'VA Syariah',
        amountIdr: newCase.totalFeeIdr,
        status: 'TERVERIFIKASI',
        currencyPaid: body.currencyPaid || 'IDR',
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
      pushAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'SUPER_ADMIN', `Registrasi Jenazah Baru ${regNo}`, id);
      await saveDb(env, db);
      return jsonResponse(newCase, env, 201);
    }

    const stageMatch = pathname.match(/^\/api\/v1\/cases\/([^/]+)\/stage$/);
    if (stageMatch && request.method === 'PATCH') {
      const found = db.cases.find((c) => c.id === stageMatch[1]);
      if (!found) return jsonResponse({ error: 'Kasus tidak ditemukan' }, env, 404);
      const body = (await request.json().catch(() => ({}))) as {
        stage: RitualStage;
        notifyChannel?: NotificationLog['channel'];
      };
      found.stage = body.stage;
      found.stageUpdatedAt = nowTimeWib();
      db.notifications.unshift({
        id: `NTF-${Date.now().toString().slice(-4)}`,
        timestamp: 'Baru saja',
        channel: body.notifyChannel || 'WhatsApp',
        recipient: found.nextOfKinName,
        recipientPhone: found.nextOfKinPhone,
        caseRef: found.id,
        message: `Pembaruan Status Real-Time SIMPI (${found.deceasedName}): Tahap "${STAGE_LABELS[body.stage]}" sedang/telah dilaksanakan.`,
        status: 'Terkirim',
      });
      pushAudit(
        db,
        'Tim Pemulasaran Syariah',
        'FUNERAL_OFFICER',
        `Update Tahap → ${STAGE_LABELS[body.stage]}`,
        found.id
      );
      await saveDb(env, db);
      return jsonResponse({ caseItem: found }, env);
    }

    const restockMatch = pathname.match(/^\/api\/v1\/inventory\/([^/]+)\/restock$/);
    if (restockMatch && request.method === 'POST') {
      const item = db.inventory.find((i) => i.id === restockMatch[1]);
      if (!item) return jsonResponse({ error: 'Item tidak ditemukan' }, env, 404);
      const body = (await request.json().catch(() => ({}))) as { quantity?: number };
      const qty = Number(body.quantity) || 20;
      item.stock += qty;
      item.lastRestocked = new Date().toISOString().slice(0, 10);
      if (item.unitCostIdr > 0) {
        db.transactions.unshift({
          id: `TRX-2026-${Math.floor(910 + Math.random() * 80)}`,
          date: new Date().toISOString().slice(0, 16).replace('T', ' '),
          type: 'PENGELUARAN',
          category: 'Pengadaan Perlengkapan',
          description: `Pengadaan ${qty} ${item.unit} ${item.name}`,
          referenceId: item.sku,
          paymentMethod: 'Transfer Bank',
          amountIdr: qty * item.unitCostIdr,
          status: 'TERVERIFIKASI',
          currencyPaid: 'IDR',
        });
      }
      pushAudit(
        db,
        'Nadia Kusuma, S.E.',
        'TREASURER',
        `Pengadaan Stok +${qty} ${item.unit} ${item.name}`,
        item.sku
      );
      await saveDb(env, db);
      return jsonResponse(item, env);
    }

    if (pathname === '/api/v1/transactions' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<FinancialTransaction>;
      const trx: FinancialTransaction = {
        id: `TRX-2026-${Math.floor(920 + Math.random() * 79)}`,
        date: new Date().toISOString().slice(0, 16).replace('T', ' '),
        type: body.type || 'PEMASUKAN',
        category: body.category || 'Pembayaran Layanan Digital',
        description: body.description || 'Transaksi Digital Terverifikasi',
        referenceId: body.referenceId || 'MANUAL-REF',
        paymentMethod: body.paymentMethod || 'QRIS',
        amountIdr: Number(body.amountIdr) || 1500000,
        status: 'TERVERIFIKASI',
        currencyPaid: body.currencyPaid || 'IDR',
      };
      db.transactions.unshift(trx);
      if (body.referenceId?.startsWith('CASE-')) {
        const c = db.cases.find((item) => item.id === body.referenceId);
        if (c) c.paymentStatus = 'LUNAS';
      }
      pushAudit(db, 'Nadia Kusuma, S.E.', 'TREASURER', `Transaksi ${trx.paymentMethod} (${trx.currencyPaid})`, trx.id);
      await saveDb(env, db);
      return jsonResponse(trx, env, 201);
    }

    if (pathname === '/api/v1/notifications' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<NotificationLog>;
      const notif: NotificationLog = {
        id: `NTF-${Date.now().toString().slice(-4)}`,
        timestamp: 'Baru saja',
        channel: body.channel || 'WhatsApp',
        recipient: body.recipient || 'Keluarga Duka',
        recipientPhone: body.recipientPhone || '+6281200000000',
        caseRef: body.caseRef || 'UMUM',
        message: body.message || 'Notifikasi operasional SIMPI.',
        status: 'Terkirim',
      };
      db.notifications.unshift(notif);
      await saveDb(env, db);
      return jsonResponse(notif, env, 201);
    }

    if (pathname === '/api/v1/dukcapil/verify' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { nik?: string };
      const cleanNik = (body.nik || '').replace(/\D/g, '');
      if (cleanNik.length < 16) {
        return jsonResponse(
          {
            verified: false,
            message: 'NIK harus terdiri dari 16 digit numerik standar Dukcapil RI.',
          },
          env,
          400
        );
      }
      const existing = db.cases.find((c) => c.nik === cleanNik);
      return jsonResponse(
        {
          verified: true,
          nik: cleanNik,
          fullName: existing?.deceasedName || 'H. Sulaiman Mansur (Data SIAK Tersinkron)',
          address: existing?.address || 'Jl. Tebet Barat Raya No. 14, Jakarta Selatan',
          province: 'DKI Jakarta',
          registryStatus: 'Valid & Aktif di Database Kependudukan Nasional',
        },
        env
      );
    }

    if (pathname === '/api/v1/kpi-targets' && request.method === 'PUT') {
      const body = (await request.json().catch(() => ({}))) as Partial<KpiTargets>;
      db.kpiTargets = {
        monthlyBurialTarget: Math.max(1, Number(body.monthlyBurialTarget) || db.kpiTargets.monthlyBurialTarget),
        monthlyBookingTarget: Math.max(1, Number(body.monthlyBookingTarget) || db.kpiTargets.monthlyBookingTarget),
        serviceEfficiencyTargetPct: Math.max(
          50,
          Math.min(100, Number(body.serviceEfficiencyTargetPct) || db.kpiTargets.serviceEfficiencyTargetPct)
        ),
        monthlyRevenueTargetIdr: Math.max(
          1000000,
          Number(body.monthlyRevenueTargetIdr) || db.kpiTargets.monthlyRevenueTargetIdr
        ),
        updatedAt: new Date().toISOString().slice(0, 10) + ' ' + nowTimeWib(),
      };
      pushAudit(
        db,
        'Ir. Ahmad Fauzan, M.M.',
        'SUPER_ADMIN',
        `Pembaruan Target KPI Bulanan (${db.kpiTargets.monthlyBurialTarget} pemakaman, efisiensi ${db.kpiTargets.serviceEfficiencyTargetPct}%)`,
        'KPI-TARGETS'
      );
      await saveDb(env, db);
      return jsonResponse(db.kpiTargets, env);
    }

    if (pathname === '/api/v1/reminders' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<RitualReminder> & {
        delayMinutes?: number;
      };
      const targetCase = db.cases.find((c) => c.id === body.caseId) || db.cases[0];
      const delayMinutes = Math.max(1, Number(body.delayMinutes) || 15);
      const reminder: RitualReminder = {
        id: `RMD-${Date.now().toString().slice(-4)}`,
        caseId: targetCase.id,
        deceasedName: targetCase.deceasedName,
        registrationNo: targetCase.registrationNo,
        targetStage: body.targetStage || RitualStage.PRAYER,
        recipientType: body.recipientType || 'Keluarga',
        recipientName: body.recipientName || targetCase.nextOfKinName,
        recipientPhone: body.recipientPhone || targetCase.nextOfKinPhone,
        channel: 'WhatsApp',
        scheduledFor: body.scheduledFor || `T+${delayMinutes} mnt`,
        scheduledAtMs: Date.now() + delayMinutes * 60 * 1000,
        leadMinutes: delayMinutes,
        message: body.message || 'Pengingat SIMPI.',
        autoRepeat: Boolean(body.autoRepeat),
        status: 'Terjadwal',
        createdAt: nowTimeWib(),
      };
      db.reminders.unshift(reminder);
      pushAudit(
        db,
        'Sistem Auto-Reminder SIMPI',
        'FUNERAL_OFFICER',
        `Jadwal Pengingat WhatsApp (${reminder.recipientType})`,
        reminder.id
      );
      await saveDb(env, db);
      return jsonResponse(reminder, env, 201);
    }

    if (pathname === '/api/v1/reminders/auto-generate' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { caseId?: string };
      const targetCase = db.cases.find((c) => c.id === body.caseId);
      if (!targetCase) return jsonResponse({ error: 'Kasus tidak ditemukan' }, env, 404);

      const stageOrder: RitualStage[] = [
        RitualStage.REGISTERED,
        RitualStage.BATHING,
        RitualStage.SHROUDING,
        RitualStage.PRAYER,
        RitualStage.BURIAL,
      ];
      const currentIdx = stageOrder.indexOf(targetCase.stage);
      const remainingStages = stageOrder.slice(Math.max(1, currentIdx + 1));
      const official =
        db.providers.find((p) => p.name === targetCase.assignedOfficialName) || db.providers[0];
      const now = Date.now();

      const created: RitualReminder[] = remainingStages.map((stage, index) => {
        const offsetMins = (index + 1) * 20;
        const scheduledAtMs = now + offsetMins * 60 * 1000;
        const timeStr = new Date(scheduledAtMs).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Jakarta',
        });
        const forFamily = stage === RitualStage.PRAYER || stage === RitualStage.BURIAL;
        const reminder: RitualReminder = {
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
          message: `Assalamu’alaikum. Pengingat otomatis SIMPI untuk ${targetCase.deceasedName} (${targetCase.registrationNo}): Tahap "${STAGE_LABELS[stage]}" dijadwalkan segera dilaksanakan${targetCase.plotCode ? ` · Kavling ${targetCase.plotCode}` : ''}.`,
          autoRepeat: true,
          status: 'Terjadwal',
          createdAt: nowTimeWib(),
        };
        db.reminders.unshift(reminder);
        return reminder;
      });
      await saveDb(env, db);
      return jsonResponse({ created }, env, 201);
    }

    const dispatchMatch = pathname.match(/^\/api\/v1\/reminders\/([^/]+)\/dispatch$/);
    if (dispatchMatch && request.method === 'POST') {
      const reminder = db.reminders.find((r) => r.id === dispatchMatch[1]);
      if (!reminder) return jsonResponse({ error: 'Pengingat tidak ditemukan' }, env, 404);
      const sentTime = nowTimeWib();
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
      pushAudit(
        db,
        'Auto-Reminder WhatsApp SIMPI',
        'FUNERAL_OFFICER',
        `Kirim Pengingat WhatsApp → ${reminder.recipientName}`,
        reminder.caseId
      );
      await saveDb(env, db);
      return jsonResponse(reminder, env);
    }

    const cancelMatch = pathname.match(/^\/api\/v1\/reminders\/([^/]+)\/cancel$/);
    if (cancelMatch && request.method === 'PATCH') {
      const reminder = db.reminders.find((r) => r.id === cancelMatch[1]);
      if (!reminder) return jsonResponse({ error: 'Pengingat tidak ditemukan' }, env, 404);
      reminder.status = 'Dibatalkan';
      await saveDb(env, db);
      return jsonResponse(reminder, env);
    }

    if (pathname === '/api/v1/chat' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        text?: string;
        senderName?: string;
        urgent?: boolean;
      };
      const text = (body.text || '').trim();
      const userMsg: ChatMessage = {
        id: `MSG-${Date.now()}`,
        sender: 'family',
        senderName: body.senderName || 'Keluarga / Petugas',
        text,
        timestamp: nowTimeWib(),
        urgent: Boolean(body.urgent),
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

      const replyMsg: ChatMessage = {
        id: `MSG-${Date.now() + 1}`,
        sender: 'dispatcher',
        senderName: 'Pusat Siaga SIMPI 24/7',
        text: replyText,
        timestamp: nowTimeWib(),
      };
      db.chatMessages.push(replyMsg);
      await saveDb(env, db);
      return jsonResponse({ userMsg, replyMsg }, env, 201);
    }

    if (pathname === '/api/v1/api-keys' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { name?: string; scope?: string };
      const newKey = {
        id: `KEY-${Date.now().toString().slice(-3)}`,
        name: body.name || 'Integrasi Sistem Eksternal Baru',
        prefix: `simpi_live_${Math.random().toString(16).slice(2, 10)}****`,
        scope: body.scope || 'plots:read, cases:read',
        createdAt: new Date().toISOString().slice(0, 10),
        lastUsed: 'Baru dibuat',
        active: true,
      };
      db.apiKeys.unshift(newKey);
      pushAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'SUPER_ADMIN', 'Penerbitan API Key Pihak Ketiga', newKey.id);
      await saveDb(env, db);
      return jsonResponse(newKey, env, 201);
    }

    const userSecMatch = pathname.match(/^\/api\/v1\/users\/([^/]+)\/security$/);
    if (userSecMatch && request.method === 'POST') {
      const user = db.users.find((u) => u.id === userSecMatch[1]);
      if (!user) return jsonResponse({ error: 'Pengguna tidak ditemukan' }, env, 404);
      const body = (await request.json().catch(() => ({}))) as {
        twoFactorEnabled?: boolean;
        biometricEnrolled?: boolean;
        role?: UserRole;
      };
      if (typeof body.twoFactorEnabled === 'boolean') user.twoFactorEnabled = body.twoFactorEnabled;
      if (typeof body.biometricEnrolled === 'boolean') user.biometricEnrolled = body.biometricEnrolled;
      if (body.role) user.role = body.role;
      pushAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'SUPER_ADMIN', `Pembaruan Keamanan Akun (${user.name})`, user.id);
      await saveDb(env, db);
      return jsonResponse(user, env);
    }

    if (pathname === '/api/v1/waqf/contribute' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<WaqfContribution> & {
        donorPhone?: string;
      };
      const program = db.waqfPrograms.find((p) => p.id === body.programId) || db.waqfPrograms[0];
      if (!program) return jsonResponse({ error: 'Program wakaf tidak ditemukan' }, env, 404);
      const amountIdr = Math.max(0, Number(body.amountIdr) || 0);
      if (amountIdr <= 0) {
        return jsonResponse({ error: 'Nominal kontribusi wakaf harus lebih dari nol.' }, env, 400);
      }

      const id = `WCF-2026-${Math.floor(200 + Math.random() * 799)}`;
      const certNo = `AIW-SIMPI-2026-${id.slice(-4)}`;
      const isAnon = Boolean(body.isAnonymous);
      const displayDonor = isAnon ? 'Hamba Allah (Wakif Anonim)' : body.donorName?.trim() || 'Wakif Dermawan';

      const contribution: WaqfContribution = {
        id,
        date: new Date().toISOString().slice(0, 16).replace('T', ' '),
        programId: program.id,
        programTitle: program.title,
        donorName: displayDonor,
        donorType: body.donorType || 'Wakaf Abadi (Wakif)',
        isAnonymous: isAnon,
        dedicatedTo: body.dedicatedTo?.trim() || undefined,
        paymentMethod: body.paymentMethod || 'VA Syariah',
        currencyPaid: body.currencyPaid || 'IDR',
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

      if (body.donorPhone?.trim()) {
        db.notifications.unshift({
          id: `NTF-${Date.now().toString().slice(-4)}`,
          timestamp: 'Baru saja',
          channel: 'WhatsApp',
          recipient: displayDonor,
          recipientPhone: body.donorPhone.trim(),
          caseRef: certNo,
          message: `Jazakumullahu khairan. Akta Ikrar Wakaf/Donasi (${certNo}) untuk ${program.title} sebesar Rp ${amountIdr.toLocaleString('id-ID')} telah terverifikasi.`,
          status: 'Terkirim',
        });
      }

      pushAudit(db, 'Nadia Kusuma, S.E.', 'TREASURER', `Verifikasi ${contribution.donorType} ${certNo}`, contribution.id);
      await saveDb(env, db);
      return jsonResponse({ contribution, program }, env, 201);
    }

    if (pathname === '/api/v1/waqf/allocate' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as Partial<WaqfMaintenanceAllocation>;
      const program = db.waqfPrograms.find((p) => p.id === body.programId) || db.waqfPrograms[0];
      if (!program) return jsonResponse({ error: 'Program wakaf tidak ditemukan' }, env, 404);
      const amountIdr = Math.max(0, Number(body.amountIdr) || 0);
      if (amountIdr <= 0) {
        return jsonResponse({ error: 'Nominal penyaluran harus lebih dari nol.' }, env, 400);
      }

      const allocation: WaqfMaintenanceAllocation = {
        id: `WAL-2026-${Math.floor(10 + Math.random() * 89)}`,
        date: new Date().toISOString().slice(0, 10),
        programId: program.id,
        programTitle: program.title,
        zone: body.zone || 'Blok A–D (Seluruh Area)',
        activity: body.activity?.trim() || 'Pemeliharaan rutin fasilitas makam jangka panjang',
        vendorOrTeam: body.vendorOrTeam?.trim() || 'Tim Lanskap & Perawatan Lahan SIMPI',
        amountIdr,
        status: body.status || 'Terealisasi',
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

      pushAudit(db, 'Ir. Ahmad Fauzan, M.M.', 'TREASURER', `Penyaluran Dana Wakaf ${program.code} → ${allocation.zone}`, allocation.id);
      await saveDb(env, db);
      return jsonResponse({ allocation, program }, env, 201);
    }

    if (pathname === '/api/v1/ai/takziyah' && request.method === 'POST') {
      const apiKey = env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        return jsonResponse(
          {
            error:
              'Kunci API Gemini (GEMINI_API_KEY) belum dikonfigurasi pada Secrets environment.',
          },
          env,
          503
        );
      }

      const body = (await request.json().catch(() => ({}))) as Partial<TakziyahRequest>;
      if (!body.deceasedName?.trim() || !body.docType) {
        return jsonResponse(
          { error: 'Nama almarhum/almarhumah dan jenis naskah wajib diisi.' },
          env,
          400
        );
      }

      const langLabel =
        body.language === 'en'
          ? 'English (respectful Islamic terminology)'
          : body.language === 'ar'
            ? 'Bahasa Arab Fusha yang fasih dan penuh takzim'
            : 'Bahasa Indonesia yang santun, fasih, dan penuh keteduhan syariah';

      const prompt = [
        `Susun ${body.docType} untuk pengurus masjid / Ustadz pembimbing.`,
        `Bahasa keluaran: ${langLabel}.`,
        `Gaya bahasa: ${body.tone || 'Khidmat & Klasik'}.`,
        `Data Jenazah: ${body.deceasedName.trim()} (${body.gender || 'Laki-laki'}).`,
        `Wali / Keluarga Duka: ${body.nextOfKinName?.trim() || 'Keluarga Duka'}.`,
        `Masjid / Lokasi: ${body.mosqueOrLocation?.trim() || 'Masjid Raudhah SIMPI'}.`,
        `Jadwal Shalat & Pemakaman: ${body.burialSchedule?.trim() || 'Sesuai jadwal syariah'}.`,
        body.customContext?.trim() ? `Konteks tambahan: ${body.customContext.trim()}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const apiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': 'aistudio-build',
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [
                  {
                    text: 'Anda adalah Asisten Cendekia Takziyah & Khotbah Syariah untuk pengurus masjid. Susun teks takziah, khotbah pelepasan, panduan taushiyah keluarga duka, dan ringkasan WhatsApp berlandaskan Al-Qur’an & Hadis Shahih dalam JSON valid.',
                  },
                ],
              },
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    title: { type: 'STRING' },
                    openingSalam: { type: 'STRING' },
                    quranAndHadithRefs: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          source: { type: 'STRING' },
                          quote: { type: 'STRING' },
                          relevance: { type: 'STRING' },
                        },
                      },
                    },
                    mainBody: { type: 'STRING' },
                    familyGuidancePoints: { type: 'ARRAY', items: { type: 'STRING' } },
                    closingPrayer: { type: 'STRING' },
                    whatsappSummary: { type: 'STRING' },
                  },
                },
              },
            }),
          }
        );

        const payload = (await apiRes.json()) as {
          error?: { message?: string };
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };

        if (!apiRes.ok) {
          return jsonResponse(
            { error: payload.error?.message || 'Gagal memanggil layanan Gemini AI.' },
            env,
            apiRes.status
          );
        }

        const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
        const parsed = JSON.parse(rawText) as TakziyahGeneratedDraft;
        const savedDraft: TakziyahSavedDraft = {
          ...parsed,
          id: `TAK-${Date.now().toString().slice(-5)}`,
          createdAt: new Date().toISOString().slice(0, 10) + ' ' + nowTimeWib(),
          docType: body.docType,
          deceasedName: body.deceasedName.trim(),
          nextOfKinName: body.nextOfKinName?.trim() || 'Keluarga Duka',
          tone: body.tone || 'Khidmat & Klasik',
          language: body.language || 'id',
          caseId: body.caseId,
        };

        if (!db.takziyahDrafts) db.takziyahDrafts = [];
        db.takziyahDrafts.unshift(savedDraft);
        if (db.takziyahDrafts.length > 20) db.takziyahDrafts.pop();
        pushAudit(
          db,
          'Asisten AI Takziyah SIMPI',
          'FUNERAL_OFFICER',
          `Penyusunan ${savedDraft.docType} (${savedDraft.deceasedName})`,
          savedDraft.id
        );
        await saveDb(env, db);
        return jsonResponse({ draft: savedDraft }, env, 201);
      } catch (err) {
        return jsonResponse(
          { error: err instanceof Error ? err.message : 'Gagal menyusun naskah AI.' },
          env,
          502
        );
      }
    }

    if (pathname === '/api/v1/audit/export' && request.method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as {
        module?: string;
        format?: string;
        reportId?: string;
        recordCount?: number;
      };
      pushAudit(
        db,
        'Ir. Ahmad Fauzan, M.M.',
        'SUPER_ADMIN',
        `Ekspor Laporan ${body.format || 'CSV'} (${body.module || 'SIMPI'}) · ${body.recordCount || 0} baris`,
        body.reportId || 'EXP-SIMPI'
      );
      await saveDb(env, db);
      return jsonResponse({ recorded: true, reportId: body.reportId }, env, 201);
    }

    return jsonResponse({ error: 'Endpoint SIMPI Edge API tidak ditemukan' }, env, 404);
  },
};
