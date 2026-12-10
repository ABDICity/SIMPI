import {
  AuditLogEntry,
  CemeteryPlot,
  ChatMessage,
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
  WaqfProgram,
} from '../types/simpi';

export function generateInitialPlots(): CemeteryPlot[] {
  const zones: Array<{
    zone: CemeteryPlot['zone'];
    prefix: string;
    baseLat: number;
    baseLng: number;
    price: number;
  }> = [
    { zone: 'Blok A - Raudhah', prefix: 'A', baseLat: -6.2841, baseLng: 106.8245, price: 4500000 },
    { zone: 'Blok B - Al-Firdaus', prefix: 'B', baseLat: -6.2846, baseLng: 106.8251, price: 3500000 },
    { zone: 'Blok C - As-Salam', prefix: 'C', baseLat: -6.2852, baseLng: 106.8246, price: 2500000 },
    { zone: 'Blok D - Wakaf Umat', prefix: 'D', baseLat: -6.2857, baseLng: 106.8253, price: 750000 },
  ];

  const occupiedSamples: Record<
    string,
    { deceasedName: string; burialDate: string; familyContact: string; caseId?: string }
  > = {
    'A-01': {
      deceasedName: 'H. Ahmad Subandi bin H. Mansur',
      burialDate: '2026-11-12',
      familyContact: '0812-8841-2201',
    },
    'A-02': {
      deceasedName: 'Hj. Siti Aminah binti K.H. Zainuddin',
      burialDate: '2026-11-15',
      familyContact: '0813-1190-4452',
    },
    'A-04': {
      deceasedName: 'Drs. Muhammad Ridwan',
      burialDate: '2026-11-18',
      familyContact: '0811-9023-7741',
      caseId: 'CASE-2026-0841',
    },
    'B-01': {
      deceasedName: 'Ir. Bambang Kusuma',
      burialDate: '2026-11-08',
      familyContact: '0815-7740-1129',
    },
    'B-03': {
      deceasedName: 'Nurhayati binti Sulaiman',
      burialDate: '2026-11-19',
      familyContact: '0817-6632-8890',
      caseId: 'CASE-2026-0842',
    },
    'C-02': {
      deceasedName: 'Rahmat Hidayatullah',
      burialDate: '2026-11-04',
      familyContact: '0852-9910-3348',
    },
    'D-01': {
      deceasedName: 'Fulan bin Abdullah (Program Wakaf)',
      burialDate: '2026-11-10',
      familyContact: '0812-4410-9902',
    },
  };

  const reservedCodes = new Set(['A-05', 'B-04', 'C-06', 'D-04']);
  const maintenanceCodes = new Set(['C-08']);

  const plots: CemeteryPlot[] = [];
  zones.forEach((z) => {
    for (let r = 1; r <= 2; r++) {
      for (let c = 1; c <= 6; c++) {
        const idx = (r - 1) * 6 + c;
        const code = `${z.prefix}-${String(idx).padStart(2, '0')}`;
        const occ = occupiedSamples[code];
        let status = PlotStatus.AVAILABLE;
        if (occ) status = PlotStatus.OCCUPIED;
        else if (reservedCodes.has(code)) status = PlotStatus.RESERVED;
        else if (maintenanceCodes.has(code)) status = PlotStatus.MAINTENANCE;

        plots.push({
          id: `PLOT-${code}`,
          code,
          zone: z.zone,
          row: r,
          col: c,
          lat: Number((z.baseLat - r * 0.00012).toFixed(6)),
          lng: Number((z.baseLng + c * 0.00014).toFixed(6)),
          qiblaBearing: 295.14,
          sizeMeters: '1.5m x 2.5m',
          status,
          priceIdr: z.price,
          deceasedName: occ?.deceasedName,
          burialDate: occ?.burialDate,
          familyContact: occ?.familyContact,
          caseId: occ?.caseId,
        });
      }
    }
  });
  return plots;
}

export function createDefaultKpiTargets(): KpiTargets {
  return {
    monthlyBurialTarget: 30,
    monthlyBookingTarget: 26,
    serviceEfficiencyTargetPct: 95,
    monthlyRevenueTargetIdr: 165000000,
    updatedAt: '2026-11-19 08:00 WIB',
  };
}

export function createDefaultReminders(): RitualReminder[] {
  const now = Date.now();
  return [
    {
      id: 'RMD-101',
      caseId: 'CASE-2026-0842',
      deceasedName: 'Hj. Nurhayati binti Sulaiman',
      registrationNo: 'REG/SIMPI/2026/0842',
      targetStage: RitualStage.PRAYER,
      recipientType: 'Keluarga',
      recipientName: 'Hendra Wijaya, S.T.',
      recipientPhone: '+6281766328890',
      channel: 'WhatsApp',
      scheduledFor: '11:45 WIB (30 mnt sebelum Shalat)',
      scheduledAtMs: now + 45 * 60 * 1000,
      leadMinutes: 30,
      message:
        'Assalamu’alaikum Bpk Hendra Wijaya. Pengingat otomatis SIMPI: Persiapan Shalat Jenazah almarhumah Hj. Nurhayati binti Sulaiman pukul 12:15 WIB di Masjid Raudhah (Kavling Blok B-03).',
      autoRepeat: true,
      status: 'Terjadwal',
      createdAt: '2026-11-19 08:45 WIB',
    },
    {
      id: 'RMD-102',
      caseId: 'CASE-2026-0843',
      deceasedName: 'H. Darmawan Prakoso bin Suryono',
      registrationNo: 'REG/SIMPI/2026/0843',
      targetStage: RitualStage.SHROUDING,
      recipientType: 'Staf',
      recipientName: 'Ustadz Farhan Al-Habsyi',
      recipientPhone: '+62812-3309-4412',
      channel: 'WhatsApp',
      scheduledFor: '13:30 WIB (Persiapan Mengkafani)',
      scheduledAtMs: now + 90 * 60 * 1000,
      leadMinutes: 15,
      message:
        'Pengingat Tugas SIMPI: Mohon Ustadz Farhan Al-Habsyi & Tim Putra menyiapkan prosesi Mengkafani jenazah Bpk H. Darmawan Prakoso (REG/SIMPI/2026/0843) sebelum jadwal Shalat Ashar 15:30 WIB.',
      autoRepeat: false,
      status: 'Terjadwal',
      createdAt: '2026-11-19 09:10 WIB',
    },
    {
      id: 'RMD-103',
      caseId: 'CASE-2026-0842',
      deceasedName: 'Hj. Nurhayati binti Sulaiman',
      registrationNo: 'REG/SIMPI/2026/0842',
      targetStage: RitualStage.SHROUDING,
      recipientType: 'Staf',
      recipientName: 'K.H. Mahmud Syarifuddin',
      recipientPhone: '+62811-2201-8890',
      channel: 'WhatsApp',
      scheduledFor: '08:15 WIB',
      scheduledAtMs: now - 60 * 60 * 1000,
      leadMinutes: 15,
      message:
        'Pengingat Tugas SIMPI: Tahap Mengkafani almarhumah Hj. Nurhayati binti Sulaiman telah dijadwalkan bersama Tim Akhwat.',
      autoRepeat: false,
      status: 'Terkirim',
      createdAt: '2026-11-19 08:00 WIB',
      sentAt: '2026-11-19 08:15 WIB',
    },
  ];
}

export function createDefaultWaqfData(): {
  waqfPrograms: WaqfProgram[];
  waqfContributions: WaqfContribution[];
  waqfAllocations: WaqfMaintenanceAllocation[];
} {
  const waqfPrograms: WaqfProgram[] = [
    {
      id: 'WQF-01',
      code: 'WQF-ABADI-01',
      title: 'Dana Abadi Perawatan Taman & Kebersihan Makam Blok A–D',
      category: 'Pemeliharaan Abadi',
      description:
        'Pembiayaan rutin pemotongan rumput, perawatan nisan, pembersihan jalur peziarah, serta pengendalian drainase seluruh zona pemakaman.',
      targetAmountIdr: 500000000,
      collectedAmountIdr: 348500000,
      disbursedAmountIdr: 84200000,
      endowmentHorizonYears: 25,
      beneficiaryScope: 'Seluruh Kavling Blok A–D (48+ Kavling Aktif)',
      status: 'Prioritas',
    },
    {
      id: 'WQF-02',
      code: 'WQF-LAHAN-02',
      title: 'Wakaf Lahan & Perluasan Kavling Umat (Blok D)',
      category: 'Wakaf Lahan Umat',
      description:
        'Pengadaan dan penyiapan lahan wakaf berkelanjutan bagi warga mustahik dan keluarga prasejahtera dengan tata letak sederhana sesuai sunnah.',
      targetAmountIdr: 750000000,
      collectedAmountIdr: 512000000,
      disbursedAmountIdr: 215000000,
      endowmentHorizonYears: 50,
      beneficiaryScope: 'Blok D Wakaf Umat & Zona Pengembangan Selatan',
      status: 'Aktif',
    },
    {
      id: 'WQF-03',
      code: 'WQF-HIJAU-03',
      title: 'Wakaf Sumur Resapan, Irigasi & Penerangan Tenaga Surya',
      category: 'Infrastruktur Hijau & Air',
      description:
        'Pembangunan sistem resapan air hujan ramah lingkungan, tempat wudhu Masjid Al-Ikhlas, dan lampu taman surya untuk ziarah malam.',
      targetAmountIdr: 220000000,
      collectedAmountIdr: 186400000,
      disbursedAmountIdr: 112000000,
      endowmentHorizonYears: 15,
      beneficiaryScope: 'Kawasan Masjid Al-Ikhlas & Jalur Utama Pemakaman',
      status: 'Aktif',
    },
    {
      id: 'WQF-04',
      code: 'WQF-DHUAFA-04',
      title: 'Dana Abadi Subsidi Pemulasaran & Kain Kafan Mustahik',
      category: 'Subsidi Pemulasaran Dhuafa',
      description:
        'Penyaluran bantuan penuh biaya memandikan, mengkafani, ambulans jenazah, dan pengurusan pemakaman gratis bagi dhuafa 24 jam.',
      targetAmountIdr: 180000000,
      collectedAmountIdr: 182500000,
      disbursedAmountIdr: 74800000,
      endowmentHorizonYears: 10,
      beneficiaryScope: 'Layanan Darurat Dhuafa Jabodetabek',
      status: 'Tercapai',
    },
  ];

  const waqfContributions: WaqfContribution[] = [
    {
      id: 'WCF-2026-105',
      date: '2026-11-19 08:30',
      programId: 'WQF-01',
      programTitle: 'Dana Abadi Perawatan Taman & Kebersihan Makam Blok A–D',
      donorName: 'Keluarga H. Ahmad Subandi',
      donorType: 'Infaq Pemeliharaan',
      isAnonymous: false,
      dedicatedTo: 'Atas nama Alm. H. Ahmad Subandi bin H. Mansur (Blok A-01)',
      paymentMethod: 'VA Syariah',
      currencyPaid: 'IDR',
      amountIdr: 15000000,
      certificateNo: 'AIW-SIMPI-2026-0105',
      status: 'TERVERIFIKASI',
    },
    {
      id: 'WCF-2026-104',
      date: '2026-11-18 14:20',
      programId: 'WQF-02',
      programTitle: 'Wakaf Lahan & Perluasan Kavling Umat (Blok D)',
      donorName: 'Hamba Allah (Komunitas Muslim Singapura)',
      donorType: 'Wakaf Abadi (Wakif)',
      isAnonymous: true,
      dedicatedTo: 'Wakaf Jariyah Umat Global',
      paymentMethod: 'Kartu Global',
      currencyPaid: 'SGD',
      amountIdr: 45000000,
      certificateNo: 'AIW-SIMPI-2026-0104',
      status: 'TERVERIFIKASI',
    },
    {
      id: 'WCF-2026-103',
      date: '2026-11-16 11:05',
      programId: 'WQF-03',
      programTitle: 'Wakaf Sumur Resapan, Irigasi & Penerangan Tenaga Surya',
      donorName: 'Ir. H. Hendra Wijaya & Keluarga',
      donorType: 'Sedekah Jariyah',
      isAnonymous: false,
      dedicatedTo: 'Untuk kelapangan pahala Hj. Nurhayati binti Sulaiman',
      paymentMethod: 'QRIS',
      currencyPaid: 'IDR',
      amountIdr: 12500000,
      certificateNo: 'AIW-SIMPI-2026-0103',
      status: 'TERVERIFIKASI',
    },
    {
      id: 'WCF-2026-102',
      date: '2026-11-12 09:45',
      programId: 'WQF-04',
      programTitle: 'Dana Abadi Subsidi Pemulasaran & Kain Kafan Mustahik',
      donorName: 'Majelis Taklim Raudhah Jakarta',
      donorType: 'Wakaf Abadi (Wakif)',
      isAnonymous: false,
      dedicatedTo: 'Program Subsidi Pemulasaran 24 Jam',
      paymentMethod: 'Transfer Bank',
      currencyPaid: 'IDR',
      amountIdr: 25000000,
      certificateNo: 'AIW-SIMPI-2026-0102',
      status: 'TERVERIFIKASI',
    },
    {
      id: 'WCF-2026-101',
      date: '2026-11-08 16:10',
      programId: 'WQF-01',
      programTitle: 'Dana Abadi Perawatan Taman & Kebersihan Makam Blok A–D',
      donorName: 'Dr. Siti Aminah & Keluarga',
      donorType: 'Infaq Pemeliharaan',
      isAnonymous: false,
      dedicatedTo: 'Pemeliharaan tahunan Blok B-01',
      paymentMethod: 'QRIS',
      currencyPaid: 'IDR',
      amountIdr: 7500000,
      certificateNo: 'AIW-SIMPI-2026-0101',
      status: 'TERVERIFIKASI',
    },
  ];

  const waqfAllocations: WaqfMaintenanceAllocation[] = [
    {
      id: 'WAL-2026-04',
      date: '2026-11-17',
      programId: 'WQF-01',
      programTitle: 'Dana Abadi Perawatan Taman & Kebersihan Makam Blok A–D',
      zone: 'Blok A–D (Seluruh Area)',
      activity: 'Pemangkasan rumput berkala, pembersihan saluran drainase & perataan tanah makam',
      vendorOrTeam: 'Tim Lanskap & Perawatan Lahan SIMPI',
      amountIdr: 14500000,
      status: 'Terealisasi',
    },
    {
      id: 'WAL-2026-03',
      date: '2026-11-14',
      programId: 'WQF-03',
      programTitle: 'Wakaf Sumur Resapan, Irigasi & Penerangan Tenaga Surya',
      zone: 'Jalur Utama & Masjid Al-Ikhlas',
      activity: 'Instalasi 12 unit lampu jalur tenaga surya & pembersihan bak wudhu Masjid',
      vendorOrTeam: 'CV Energi Hijau Amanah',
      amountIdr: 28400000,
      status: 'Terealisasi',
    },
    {
      id: 'WAL-2026-02',
      date: '2026-11-10',
      programId: 'WQF-04',
      programTitle: 'Dana Abadi Subsidi Pemulasaran & Kain Kafan Mustahik',
      zone: 'Blok D - Wakaf Umat',
      activity: 'Subsidi penuh paket pemulasaran & liang lahad untuk jenazah mustahik (Plot D-01)',
      vendorOrTeam: 'Tim Pemulasaran Ikhwan Al-Ikhlas',
      amountIdr: 4250000,
      status: 'Terealisasi',
    },
    {
      id: 'WAL-2026-01',
      date: '2026-11-24',
      programId: 'WQF-02',
      programTitle: 'Wakaf Lahan & Perluasan Kavling Umat (Blok D)',
      zone: 'Blok D - Wakaf Umat (Sektor Selatan)',
      activity: 'Pemadatan akses jalan setapak & patok koordinat GIS 12 kavling wakaf baru',
      vendorOrTeam: 'Tim Survey GIS & Kontraktor Sipil',
      amountIdr: 36000000,
      status: 'Dijadwalkan',
    },
  ];

  return { waqfPrograms, waqfContributions, waqfAllocations };
}

export function createSeedSnapshot(): SimpiDataSnapshot {
  const plots = generateInitialPlots();

  const cases: FuneralCase[] = [
    {
      id: 'CASE-2026-0842',
      registrationNo: 'REG/SIMPI/2026/0842',
      nik: '3174011905580004',
      deceasedName: 'Hj. Nurhayati binti Sulaiman',
      gender: 'Perempuan',
      age: 68,
      address: 'Jl. Kemang Timur No. 42, Jakarta Selatan',
      dateOfDeath: '2026-11-19',
      timeOfDeath: '05:15 WIB',
      causeOfDeath: 'Komplikasi Jantung (Surat Dokter RS Fatmawati)',
      medicalFacility: 'RSUP Fatmawati Jakarta',
      nextOfKinName: 'Hendra Wijaya, S.T.',
      nextOfKinRelation: 'Anak Kandung',
      nextOfKinPhone: '+6281766328890',
      nextOfKinEmail: 'hendra.wijaya@keluarga.id',
      plotId: 'PLOT-B-03',
      plotCode: 'B-03',
      packageId: 'PKG-SYARIAH-UTAMA',
      packageName: 'Paket Pemulasaran Syariah Utama (Lengkap)',
      assignedOfficialId: 'PRV-01',
      assignedOfficialName: 'K.H. Mahmud Syarifuddin',
      hearseUnit: 'Ambulans Jenazah B-9012-SYR',
      scheduledPrayerTime: '12:15 WIB (Ba’da Dzuhur)',
      scheduledBurialTime: '13:30 WIB',
      stage: RitualStage.SHROUDING,
      stageUpdatedAt: '2026-11-19 08:40 WIB',
      paymentStatus: 'LUNAS',
      totalFeeIdr: 6850000,
      documentHash: 'sha256:8f9c2a44e11d7b89c301a94b',
      dukcapilVerified: true,
    },
    {
      id: 'CASE-2026-0843',
      registrationNo: 'REG/SIMPI/2026/0843',
      nik: '3275021408640011',
      deceasedName: 'H. Darmawan Prakoso bin Suryono',
      gender: 'Laki-laki',
      age: 62,
      address: 'Komplek Griya Asri Blok D4, Bekasi Selatan',
      dateOfDeath: '2026-11-19',
      timeOfDeath: '07:20 WIB',
      causeOfDeath: 'Sakit Menahun (Verifikasi Puskesmas)',
      medicalFacility: 'Rumah Duka / Kediaman Keluarga',
      nextOfKinName: 'Siti Rahma Prakoso',
      nextOfKinRelation: 'Istri',
      nextOfKinPhone: '+6281299453120',
      nextOfKinEmail: 'siti.rahma@mail.id',
      plotId: 'PLOT-A-05',
      plotCode: 'A-05',
      packageId: 'PKG-SYARIAH-MANDIRI',
      packageName: 'Paket Pemulasaran & Pengantaran Masjid',
      assignedOfficialId: 'PRV-02',
      assignedOfficialName: 'Ustadz Farhan Al-Habsyi',
      hearseUnit: 'Ambulans Jenazah B-9014-SYR',
      scheduledPrayerTime: '15:30 WIB (Ba’da Ashar)',
      scheduledBurialTime: '16:15 WIB',
      stage: RitualStage.BATHING,
      stageUpdatedAt: '2026-11-19 09:05 WIB',
      paymentStatus: 'MENUNGGU',
      totalFeeIdr: 7250000,
      documentHash: 'sha256:4a12e88b0931f5c2d178e003',
      dukcapilVerified: true,
    },
    {
      id: 'CASE-2026-0841',
      registrationNo: 'REG/SIMPI/2026/0841',
      nik: '3171042103520002',
      deceasedName: 'Drs. Muhammad Ridwan',
      gender: 'Laki-laki',
      age: 74,
      address: 'Jl. Cempaka Putih Tengah No. 18, Jakarta Pusat',
      dateOfDeath: '2026-11-18',
      timeOfDeath: '19:45 WIB',
      causeOfDeath: 'Usia Lanjut',
      medicalFacility: 'RS Islam Jakarta Cempaka Putih',
      nextOfKinName: 'Faisal Ridwan',
      nextOfKinRelation: 'Anak Kandung',
      nextOfKinPhone: '+6281190237741',
      nextOfKinEmail: 'faisal.r@organisasi.org',
      plotId: 'PLOT-A-04',
      plotCode: 'A-04',
      packageId: 'PKG-SYARIAH-UTAMA',
      packageName: 'Paket Pemulasaran Syariah Utama (Lengkap)',
      assignedOfficialId: 'PRV-01',
      assignedOfficialName: 'K.H. Mahmud Syarifuddin',
      hearseUnit: 'Ambulans Jenazah B-9012-SYR',
      scheduledPrayerTime: '09:00 WIB',
      scheduledBurialTime: '10:00 WIB',
      stage: RitualStage.COMPLETED,
      stageUpdatedAt: '2026-11-18 11:15 WIB',
      paymentStatus: 'LUNAS',
      totalFeeIdr: 8350000,
      documentHash: 'sha256:9c03b71e451a88f10d43b212',
      dukcapilVerified: true,
    },
  ];

  const inventory = [
    {
      id: 'INV-01',
      sku: 'KFN-SYR-01',
      name: 'Set Kain Kafan Katun Premium (Pria/Wanita)',
      category: 'Pemulasaran' as const,
      stock: 42,
      minThreshold: 15,
      unit: 'Paket',
      unitCostIdr: 450000,
      supplier: 'Koperasi Al-Mubarok Tekstil',
      lastRestocked: '2026-11-10',
    },
    {
      id: 'INV-02',
      sku: 'NSN-JTI-02',
      name: 'Papan Nisan Kayu Jati Ukir Kaligrafi',
      category: 'Pemakaman' as const,
      stock: 11,
      minThreshold: 15,
      unit: 'Unit',
      unitCostIdr: 650000,
      supplier: 'Pengrajin Nisan Jepara Amanah',
      lastRestocked: '2026-10-28',
    },
    {
      id: 'INV-03',
      sku: 'KPR-WNG-03',
      name: 'Kapur Barus, Bidara & Minyak Kasturi',
      category: 'Pemulasaran' as const,
      stock: 64,
      minThreshold: 20,
      unit: 'Botol/Set',
      unitCostIdr: 120000,
      supplier: 'Distributor Herbal Thibbun',
      lastRestocked: '2026-11-14',
    },
    {
      id: 'INV-04',
      sku: 'PPN-LHD-04',
      name: 'Papan Penutup Liang Lahad (Kayu Meranti)',
      category: 'Pemakaman' as const,
      stock: 9,
      minThreshold: 12,
      unit: 'Set (7 Bilah)',
      unitCostIdr: 520000,
      supplier: 'UD Berkah Kayu Nusantara',
      lastRestocked: '2026-11-02',
    },
    {
      id: 'INV-05',
      sku: 'MND-STN-05',
      name: 'Meja & Bak Pemandian Jenazah Stainless',
      category: 'Pemulasaran' as const,
      stock: 6,
      minThreshold: 3,
      unit: 'Unit',
      unitCostIdr: 4200000,
      supplier: 'Medika Syariah Engineering',
      lastRestocked: '2026-09-20',
    },
    {
      id: 'INV-06',
      sku: 'ARM-AMB-06',
      name: 'Unit Ambulans Jenazah & Keranda Terpadu',
      category: 'Armada' as const,
      stock: 5,
      minThreshold: 4,
      unit: 'Armada',
      unitCostIdr: 0,
      supplier: 'Operasional Armada SIMPI',
      lastRestocked: '2026-11-01',
    },
  ];

  const transactions: FinancialTransaction[] = [
    {
      id: 'TRX-2026-901',
      date: '2026-11-19 08:15',
      type: 'PEMASUKAN',
      category: 'Layanan Pemulasaran & Kavling Makam',
      description: 'Pelunasan REG/SIMPI/2026/0842 (Blok B-03 + Paket Utama)',
      referenceId: 'CASE-2026-0842',
      paymentMethod: 'VA Syariah',
      amountIdr: 6850000,
      status: 'TERVERIFIKASI',
      currencyPaid: 'IDR',
    },
    {
      id: 'TRX-2026-900',
      date: '2026-11-18 16:40',
      type: 'PEMASUKAN',
      category: 'Layanan Pemulasaran & Kavling Makam',
      description: 'Pelunasan REG/SIMPI/2026/0841 (Blok A-04 + Paket Utama)',
      referenceId: 'CASE-2026-0841',
      paymentMethod: 'QRIS',
      amountIdr: 8350000,
      status: 'TERVERIFIKASI',
      currencyPaid: 'IDR',
    },
    {
      id: 'TRX-2026-899',
      date: '2026-11-17 14:10',
      type: 'PENGELUARAN',
      category: 'Pengadaan Perlengkapan',
      description: 'Restok 25 Paket Kain Kafan Katun & Minyak Kasturi',
      referenceId: 'PO-2026-118',
      paymentMethod: 'Transfer Bank',
      amountIdr: 13650000,
      status: 'TERVERIFIKASI',
      currencyPaid: 'IDR',
    },
    {
      id: 'TRX-2026-898',
      date: '2026-11-16 10:25',
      type: 'PEMASUKAN',
      category: 'Reservasi Kavling Jangka Panjang',
      description: 'Booking Kavling Blok A-05 (Transfer Internasional)',
      referenceId: 'PLOT-A-05',
      paymentMethod: 'Kartu Global',
      amountIdr: 4500000,
      status: 'TERVERIFIKASI',
      currencyPaid: 'SGD',
    },
    {
      id: 'TRX-2026-897',
      date: '2026-11-15 09:00',
      type: 'PENGELUARAN',
      category: 'Operasional Petugas & Pemeliharaan',
      description: 'Insentif Tim Pemulasaran & Perawatan Taman Makam',
      referenceId: 'OPS-2026-11',
      paymentMethod: 'Transfer Bank',
      amountIdr: 9200000,
      status: 'TERVERIFIKASI',
      currencyPaid: 'IDR',
    },
  ];

  const providers = [
    {
      id: 'PRV-01',
      name: 'K.H. Mahmud Syarifuddin',
      role: 'Ustadz / Modin' as const,
      certification: 'Sertifikasi Pembimbing Jenazah MUI DKI',
      region: 'Jakarta Selatan & Pusat',
      phone: '+62811-2201-8890',
      availability: 'Bertugas' as const,
      completedCases: 342,
      rating: 4.9,
      avatarUrl: '/src/assets/images/avatar_ustadz_official_1795079101915.jpg',
    },
    {
      id: 'PRV-02',
      name: 'Ustadz Farhan Al-Habsyi',
      role: 'Ustadz / Modin' as const,
      certification: 'Lulusan Darul Musthofa · Bersertifikat Syariah',
      region: 'Jakarta Timur & Bekasi',
      phone: '+62812-3309-4412',
      availability: 'Bertugas' as const,
      completedCases: 218,
      rating: 4.9,
    },
    {
      id: 'PRV-03',
      name: 'Hj. Rahmawati & Tim Akhwat',
      role: 'Tim Pemulasaran Putri' as const,
      certification: 'Sertifikasi Pemulasaran Jenazah Muslimah Kemenag',
      region: 'Jabodetabek',
      phone: '+62813-8821-7761',
      availability: 'Siaga 24 Jam' as const,
      completedCases: 415,
      rating: 5.0,
    },
    {
      id: 'PRV-04',
      name: 'Tim Pemulasaran Ikhwan Al-Ikhlas',
      role: 'Tim Pemulasaran Putra' as const,
      certification: 'Standar Keselamatan Medis & Protokol Syariah',
      region: 'Jabodetabek',
      phone: '+62815-4410-2219',
      availability: 'Tersedia' as const,
      completedCases: 509,
      rating: 4.8,
    },
    {
      id: 'PRV-05',
      name: 'Armada Ambulans Amanah 24J',
      role: 'Pengemudi Ambulans' as const,
      certification: 'SIM B1 Umum & Pelatihan Evakuasi Medis',
      region: 'Nasional / Antar Kota',
      phone: '+62818-9901-3300',
      availability: 'Siaga 24 Jam' as const,
      completedCases: 612,
      rating: 4.9,
    },
  ];

  const notifications: NotificationLog[] = [
    {
      id: 'NTF-101',
      timestamp: '2026-11-19 08:41 WIB',
      channel: 'WhatsApp',
      recipient: 'Hendra Wijaya, S.T.',
      recipientPhone: '+6281766328890',
      caseRef: 'CASE-2026-0842',
      message:
        'Assalamu’alaikum Bpk Hendra. Tahap Mengkafani almarhumah Hj. Nurhayati telah selesai sesuai sunnah. Jadwal Shalat Jenazah pukul 12:15 WIB di Masjid Raudhah.',
      status: 'Dibaca',
    },
    {
      id: 'NTF-102',
      timestamp: '2026-11-19 08:16 WIB',
      channel: 'Email',
      recipient: 'hendra.wijaya@keluarga.id',
      recipientPhone: 'Email Terverifikasi',
      caseRef: 'CASE-2026-0842',
      message:
        'Kwitansi digital & sertifikat koordinat GIS makam Blok B-03 telah diterbitkan dan terenkripsi.',
      status: 'Terkirim',
    },
    {
      id: 'NTF-103',
      timestamp: '2026-11-19 09:06 WIB',
      channel: 'SMS',
      recipient: 'Siti Rahma Prakoso',
      recipientPhone: '+6281299453120',
      caseRef: 'CASE-2026-0843',
      message:
        'SIMPI Info: Tim Pemulasaran Putra sedang melaksanakan tahap Memandikan jenazah Bpk H. Darmawan Prakoso.',
      status: 'Terkirim',
    },
    {
      id: 'NTF-104',
      timestamp: '2026-11-19 09:10 WIB',
      channel: 'Push',
      recipient: 'Petugas Lapangan Blok A',
      recipientPhone: 'App Mobile Petugas',
      caseRef: 'PLOT-A-05',
      message:
        'Pengingat persiapan liang lahad Blok A-05 selesai sebelum pukul 15:00 WIB.',
      status: 'Dibaca',
    },
  ];

  const users = [
    {
      id: 'USR-01',
      name: 'Ir. Ahmad Fauzan, M.M.',
      email: 'ahmad.fauzan@simpi.id',
      role: UserRole.SUPER_ADMIN,
      twoFactorEnabled: true,
      biometricEnrolled: true,
      lastActive: 'Baru saja',
      status: 'Aktif' as const,
      avatarUrl: '/src/assets/images/avatar_admin_director_1795079102336.jpg',
    },
    {
      id: 'USR-02',
      name: 'Ustadz Mahmud Syarifuddin',
      email: 'mahmud.s@simpi.id',
      role: UserRole.FUNERAL_OFFICER,
      twoFactorEnabled: true,
      biometricEnrolled: true,
      lastActive: '12 menit lalu',
      status: 'Aktif' as const,
      avatarUrl: '/src/assets/images/avatar_ustadz_official_1795079101915.jpg',
    },
    {
      id: 'USR-03',
      name: 'Rizky Pratama, S.Geo.',
      email: 'rizky.gis@simpi.id',
      role: UserRole.GIS_OPERATOR,
      twoFactorEnabled: true,
      biometricEnrolled: false,
      lastActive: '1 jam lalu',
      status: 'Aktif' as const,
    },
    {
      id: 'USR-04',
      name: 'Nadia Kusuma, S.E.',
      email: 'nadia.finance@simpi.id',
      role: UserRole.TREASURER,
      twoFactorEnabled: true,
      biometricEnrolled: true,
      lastActive: '25 menit lalu',
      status: 'Aktif' as const,
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'AUD-501',
      timestamp: '2026-11-19 09:05:12 WIB',
      actor: 'Ustadz Mahmud Syarifuddin',
      role: 'FUNERAL_OFFICER',
      action: 'Pembaruan Status Ritual → MEMANDIKAN & Kirim WhatsApp Keluarga',
      target: 'CASE-2026-0843',
      encryptionStatus: 'AES-256-GCM',
    },
    {
      id: 'AUD-502',
      timestamp: '2026-11-19 08:15:44 WIB',
      actor: 'Nadia Kusuma, S.E.',
      role: 'TREASURER',
      action: 'Verifikasi Pembayaran VA Syariah Rp 6.850.000',
      target: 'TRX-2026-901',
      encryptionStatus: 'AES-256-GCM',
    },
    {
      id: 'AUD-503',
      timestamp: '2026-11-19 07:45:03 WIB',
      actor: 'Rizky Pratama, S.Geo.',
      role: 'GIS_OPERATOR',
      action: 'Validasi Koordinat & Arah Kiblat 295.14° Kavling B-03',
      target: 'PLOT-B-03',
      encryptionStatus: 'AES-256-GCM',
    },
  ];

  const chatMessages: ChatMessage[] = [
    {
      id: 'MSG-01',
      sender: 'dispatcher',
      senderName: 'Pusat Siaga SIMPI 24/7',
      text: 'Assalamu’alaikum warahmatullahi wabarakatuh. Layanan Siaga Darurat Pemulasaran & Pemakaman 24/7 siap membantu keluarga Anda. Silakan sampaikan kebutuhan ambulans jenazah, tim pemulasaran, atau informasi ketersediaan makam.',
      timestamp: '08:00 WIB',
    },
    {
      id: 'MSG-02',
      sender: 'family',
      senderName: 'Bpk. Hendra Wijaya',
      text: 'Wa’alaikumussalam, kami membutuhkan konfirmasi jadwal shalat jenazah di Masjid Raudhah untuk almarhumah ibunda kami Hj. Nurhayati.',
      timestamp: '08:30 WIB',
    },
    {
      id: 'MSG-03',
      sender: 'dispatcher',
      senderName: 'Pusat Siaga SIMPI 24/7',
      text: 'Baik Bpk Hendra, jadwal Shalat Jenazah telah dikonfirmasi pukul 12:15 WIB (Ba’da Dzuhur) dipimpin oleh K.H. Mahmud Syarifuddin, dilanjutkan pemakaman di Blok B-03 pukul 13:30 WIB.',
      timestamp: '08:32 WIB',
    },
  ];

  const apiKeys = [
    {
      id: 'KEY-01',
      name: 'Integrasi Dukcapil Kemendagri (Sinkronisasi NIK)',
      prefix: 'simpi_live_dkc_994a****',
      scope: 'citizens:verify, death_records:read',
      createdAt: '2026-06-12',
      lastUsed: '2026-11-19 08:10 WIB',
      active: true,
    },
    {
      id: 'KEY-02',
      name: 'Webhook Akuntansi & ERP Jurnal Syariah',
      prefix: 'simpi_live_erp_318f****',
      scope: 'finance:read, transactions:webhook',
      createdAt: '2026-08-04',
      lastUsed: '2026-11-19 08:16 WIB',
      active: true,
    },
  ];

  const waqfData = createDefaultWaqfData();

  return {
    plots,
    cases,
    inventory,
    transactions,
    providers,
    notifications,
    users,
    auditLogs,
    chatMessages,
    apiKeys,
    kpiTargets: createDefaultKpiTargets(),
    reminders: createDefaultReminders(),
    waqfPrograms: waqfData.waqfPrograms,
    waqfContributions: waqfData.waqfContributions,
    waqfAllocations: waqfData.waqfAllocations,
  };
}
