import type {
  FutTkjAttributeItem,
  Gender,
  TkjAssessmentRecord,
  TkjAttributeKey,
  TkjCategoryGuide,
  TkjCategoryId,
  TkjConfig,
  TkjNormBand,
  TkjNormsConfig,
} from '../types.ts';

export const TKJ_CATEGORY_ORDER: TkjCategoryId[] = [
  'cardio',
  'strength',
  'speed',
  'agility',
  'flexibility',
  'explosive',
];

export const TKJ_ATTRIBUTE_META: Array<{
  categoryId: TkjCategoryId;
  abbr: TkjAttributeKey;
  name: string;
}> = [
  { categoryId: 'cardio', abbr: 'EDC', name: 'Daya Tahan' },
  { categoryId: 'strength', abbr: 'STG', name: 'Kekuatan' },
  { categoryId: 'speed', abbr: 'SPD', name: 'Kecepatan' },
  { categoryId: 'agility', abbr: 'AGT', name: 'Kelincahan' },
  { categoryId: 'flexibility', abbr: 'FLX', name: 'Fleksibilitas' },
  { categoryId: 'explosive', abbr: 'EXP', name: 'Daya Ledak' },
];

export const DEFAULT_TKJ_NORMS: TkjNormsConfig = {
  // 1a. Lari Jarak Jauh 1,2 km (dalam detik — lebih kecil/cepat = lebih tinggi)
  run1200Putra: {
    score100: 270, // <= 04:30
    score90: 300, // 05:00
    score80: 345, // 05:45
    score70: 405, // 06:45
    score60: 480, // 08:00
    scoreMin: 720, // >= 12:00 -> 0
  },
  run1200Putri: {
    score100: 330, // <= 05:30
    score90: 375, // 06:15
    score80: 430, // 07:10
    score70: 495, // 08:15
    score60: 570, // 09:30
    scoreMin: 810, // >= 13:30 -> 0
  },
  // 1b. Beep Test / Bleep Test 20m (level desimal — lebih besar = lebih tinggi)
  beepPutra: {
    score100: 10.0,
    score90: 8.5,
    score80: 7.0,
    score70: 5.5,
    score60: 4.0,
    scoreMin: 1.5,
  },
  beepPutri: {
    score100: 8.5,
    score90: 7.0,
    score80: 5.5,
    score70: 4.2,
    score60: 3.0,
    scoreMin: 1.2,
  },
  // 2a. Push-up 60 detik (putri lebih mudah)
  pushUpPutra: {
    score100: 38,
    score90: 32,
    score80: 25,
    score70: 18,
    score60: 12,
    scoreMin: 0,
  },
  pushUpPutri: {
    score100: 26,
    score90: 21,
    score80: 15,
    score70: 10,
    score60: 6,
    scoreMin: 0,
  },
  // 2b. Sit-up 60 detik (putri lebih mudah)
  sitUpPutra: {
    score100: 40,
    score90: 34,
    score80: 27,
    score70: 20,
    score60: 14,
    scoreMin: 0,
  },
  sitUpPutri: {
    score100: 32,
    score90: 26,
    score80: 20,
    score70: 14,
    score60: 9,
    scoreMin: 0,
  },
  // 3. Lari Cepat / Sprint 60 meter (detik — lebih kecil/cepat = lebih tinggi)
  sprint60Putra: {
    score100: 7.2,
    score90: 7.8,
    score80: 8.5,
    score70: 9.3,
    score60: 10.4,
    scoreMin: 14.0,
  },
  sprint60Putri: {
    score100: 8.2,
    score90: 8.9,
    score80: 9.8,
    score70: 10.8,
    score60: 12.0,
    scoreMin: 15.5,
  },
  // 4. Shuttle Run / Lari Bolak-balik (jumlah balikan — lebih banyak = lebih tinggi)
  shuttlePutra: {
    score100: 14,
    score90: 12,
    score80: 10,
    score70: 8,
    score60: 6,
    scoreMin: 0,
  },
  shuttlePutri: {
    score100: 12,
    score90: 10,
    score80: 8,
    score70: 6,
    score60: 5,
    scoreMin: 0,
  },
  // 5. V-Sit / Kelenturan (cm — lebih besar = lebih tinggi, mendukung nilai negatif)
  vsitPutra: {
    score100: 18,
    score90: 14,
    score80: 10,
    score70: 5,
    score60: 0,
    scoreMin: -12,
  },
  vsitPutri: {
    score100: 20,
    score90: 16,
    score80: 11,
    score70: 6,
    score60: 1,
    scoreMin: -10,
  },
  // 6. Vertical Jump / Loncat Tegak (cm — lebih tinggi = lebih tinggi)
  jumpPutra: {
    score100: 60,
    score90: 52,
    score80: 44,
    score70: 36,
    score60: 28,
    scoreMin: 10,
  },
  jumpPutri: {
    score100: 46,
    score90: 40,
    score80: 34,
    score70: 28,
    score60: 22,
    scoreMin: 8,
  },
};

export const DEFAULT_TKJ_GUIDES: Record<TkjCategoryId, TkjCategoryGuide> = {
  cardio: {
    id: 'cardio',
    abbr: 'EDC',
    attributeName: 'Daya Tahan',
    title: 'Daya Tahan Jantung & Paru-Paru (Kardiorespirasi)',
    testMethodsLabel: 'Lari Jarak Jauh 1,2 km atau Beep Test (20m)',
    ageRangeNote: 'Standar TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
    purpose:
      'Mengukur daya tahan jantung, pembuluh darah, dan kapasitas paru-paru (VO2max) peserta didik saat melakukan aktivitas aerobik berkelanjutan.',
    equipment: [
      'Lintasan lari datar 1.200 meter (atau lintasan 20 meter untuk Beep Test)',
      'Stopwatch digital, peluit, bendera start, dan cone penanda jarak',
      'Speaker & rekaman audio resmi Beep Test 20m (jika memilih metode Beep Test)',
      'Nomor dada / lembar pencatatan waktu per peserta didik',
    ],
    steps: [
      'Peserta didik melakukan pemanasan dinamis dan peregangan selama 5–10 menit sebelum tes dimulai.',
      'Untuk Lari 1,2 km: peserta berdiri di belakang garis start, berlari menempuh jarak 1,2 km secepat mungkin dengan ritme stabil hingga melewati garis finis; catat waktu tempuh (menit:detik).',
      'Untuk Beep Test: peserta berlari bolak-balik di lintasan 20 meter mengikuti aba-aba bunyi "beep" hingga gagal mencapai garis dua kali berturut-turut; catat Level.Shuttle terakhir (contoh: 7.4).',
      'Lakukan pendinginan (jalan santai & tarik napas) segera setelah menyelesaikan tes.',
    ],
    notes:
      'Rentang waktu Lari 1,2 km dan Level Beep Test dibedakan antara Putra dan Putri sesuai norma TKJI remaja 13–15 tahun. Hentikan tes jika peserta pusing atau sesak napas berat.',
  },
  strength: {
    id: 'strength',
    abbr: 'STG',
    attributeName: 'Kekuatan',
    title: 'Kekuatan & Daya Tahan Otot (Push-up & Sit-up 60 Detik)',
    testMethodsLabel: 'Push-up 60 Detik & Sit-up 60 Detik',
    ageRangeNote: 'Standar TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
    purpose:
      'Mengukur kekuatan serta daya tahan otot lengan, bahu, dada (Push-up) dan otot perut/inti tubuh (Sit-up) dalam durasi 60 detik.',
    equipment: [
      'Matras olahraga datar yang bersih dan tidak licin',
      'Stopwatch dengan timer 60 detik dan peluit aba-aba',
      'Alat tulis untuk menghitung repetisi sah secara berpasangan',
    ],
    steps: [
      'Push-up 60 detik: posisi telungkup bertumpu pada telapak tangan selebar bahu dan ujung kaki (untuk Putri diperbolehkan tumpuan lutut/modified push-up sesuai standar TKJI SMP).',
      'Tekuk siku hingga dada mendekati lantai (sudut siku ±90°), lalu dorong kembali hingga lengan lurus sempurna; hitung setiap gerakan sah selama 60 detik.',
      'Sit-up 60 detik: berbaring telentang dengan lutut ditekuk ±90°, kedua jari tangan di belakang kepala/telinga atau menyilang di dada, pergelangan kaki dipegangi pasangan.',
      'Angkat badan hingga siku menyentuh paha/lutut lalu kembali turun hingga bahu menyentuh matras; hitung repetisi sah selama 60 detik.',
    ],
    notes:
      'Standar target jumlah repetisi Putri dibuat lebih ringan dibanding Putra sesuai karakteristik biologis usia 13–15 tahun. Nilai STG merupakan rata-rata konversi Push-up dan Sit-up.',
  },
  speed: {
    id: 'speed',
    abbr: 'SPD',
    attributeName: 'Kecepatan',
    title: 'Kecepatan Gerak (Lari Cepat / Sprint 60 Meter)',
    testMethodsLabel: 'Lari Cepat (Sprint) 60 Meter',
    ageRangeNote: 'Standar TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
    purpose:
      'Mengukur kecepatan lari maksimal peserta didik dalam menempuh jarak pendek 60 meter dari posisi start berdiri.',
    equipment: [
      'Lintasan lurus datar berjarak 60 meter dengan garis start dan finis jelas',
      'Stopwatch ketelitian 0,1 detik, peluit, dan bendera start',
      'Sepatu olahraga yang aman dan permukaan lintasan tidak licin',
    ],
    steps: [
      'Peserta didik bersiap di belakang garis start menggunakan start berdiri (kaki depan di belakang garis, badan condong ke depan).',
      'Pada aba-aba "Siap... Ya!" atau tiupan peluit/bendera turun, stopwatch dijalankan dan peserta berlari secepat-cepatnya lurus menuju garis finis.',
      'Stopwatch dihentikan tepat saat bagian dada peserta melewati garis finis; catat waktu tempuh dalam satuan detik (misal: 8,2 detik).',
      'Berikan minimal 2 kali kesempatan jika terjadi kesalahan start, lalu ambil waktu terbaik.',
    ],
    notes:
      'Gunakan lintasan bebas hambatan dan pastikan peserta mengenakan sepatu lari. Waktu tempuh Putra dan Putri dikonversi otomatis sesuai rentang kecepatan remaja 13–15 tahun.',
  },
  agility: {
    id: 'agility',
    abbr: 'AGT',
    attributeName: 'Kelincahan',
    title: 'Kelincahan & Keseimbangan (Shuttle Run / Lari Bolak-Balik)',
    testMethodsLabel: 'Shuttle Run (Hitung Jumlah Balikan)',
    ageRangeNote: 'Standar TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
    purpose:
      'Mengukur kemampuan mengubah arah gerak secara cepat, tepat, dan seimbang tanpa kehilangan kontrol posisi tubuh.',
    equipment: [
      'Lintasan datar berjarak 5–10 meter antar dua garis/cone batas',
      'Stopwatch, 2–4 buah cone atau balok penanda titik putar',
      'Permukaan lantai/lapangan yang kesat untuk mencegah tergelincir',
    ],
    steps: [
      'Tempatkan dua garis batas (A dan B) berjarak standar latihan shuttle run (misal 5 meter atau 10 meter dengan durasi waktu tes 30 detik yang konsisten untuk satu kelas).',
      'Peserta berdiri di belakang garis A, lalu pada aba-aba "Ya!" berlari cepat menuju garis B, menyentuh garis/cone dengan tangan atau melintasi kedua kaki, lalu berbalik cepat kembali ke garis A.',
      'Setiap kali peserta mencapai dan menyentuh garis batas lalu berbalik arah dihitung sebagai 1 kali balikan.',
      'Catat total jumlah balikan sah yang berhasil dicapai peserta selama sesi tes berlangsung.',
    ],
    notes:
      'Pastikan jarak lintasan dan durasi tes seragam untuk seluruh kelas. Semakin banyak balikan yang dicapai tanpa terpeleset, semakin tinggi skor kelincahan (AGT).',
  },
  flexibility: {
    id: 'flexibility',
    abbr: 'FLX',
    attributeName: 'Fleksibilitas',
    title: 'Kelenturan Tubuh (Tes V-Sit & Reach)',
    testMethodsLabel: 'V-Sit & Reach (Centimeter)',
    ageRangeNote: 'Standar TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
    purpose:
      'Mengukur tingkat kelenturan (fleksibilitas) otot punggung bagian bawah, pinggul, dan otot paha belakang (hamstring).',
    equipment: [
      'Pita ukur / mistar skala sentimeter (termasuk angka negatif di belakang garis nol)',
      'Pita perekat (lakban) untuk membuat garis batas nol (baseline) dan garis V di lantai/matras',
      'Matras tipis atau lantai datar yang nyaman untuk duduk berlunjur',
    ],
    steps: [
      'Buat garis lurus di lantai sebagai titik nol (0 cm), lalu tempelkan pita ukur tegak lurus melewati titik nol (angka positif ke depan, negatif ke arah duduk).',
      'Peserta duduk berlunjur di lantai tanpa alas kaki; kedua kaki lurus rata menempel lantai terbuka membentuk huruf V selebar ±30 cm dengan tumit tepat di garis nol.',
      'Kedua tangan ditumpuk lurus ke depan di lantai. Peserta membungkukkan badan perlahan tanpa menghentak dan menjaga lutut tetap lurus (dibantu tahan ringan oleh penguji).',
      'Tahan jangkauan terjauh selama 2 detik lalu baca angka mistar dalam sentimeter (cm). Lakukan 2–3 kali percobaan dan catat jarak terjauh.',
    ],
    notes:
      'Jika ujung jari belum menyentuh garis tumit (garis nol), masukkan angka negatif (misal -3 cm). Gerakan dilakukan perlahan tanpa sentakan agar terhindar dari cedera hamstring.',
  },
  explosive: {
    id: 'explosive',
    abbr: 'EXP',
    attributeName: 'Daya Ledak',
    title: 'Daya Ledak Otot Tungkai (Vertical Jump / Loncat Tegak)',
    testMethodsLabel: 'Vertical Jump / Loncat Tegak (Centimeter)',
    ageRangeNote: 'Standar TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
    purpose:
      'Mengukur daya ledak (power) otot tungkai dan kemampuan tolakan vertikal peserta didik sesuai standar TKJI SMP.',
    equipment: [
      'Papan berskala sentimeter (0–150 cm) yang dipasang pada dinding rata setinggi 150–300 cm',
      'Serbuk kapur tulis atau magnesium karbonat dan lap pembersih papan',
      'Permukaan lantai pendaratan yang datar dan tidak licin',
    ],
    steps: [
      'Ukur tinggi raihan awal: peserta berdiri menyamping dinding, kaki rapat menempel lantai, lengan terdekat dinding diluruskan ke atas setinggi-tingginya untuk menandai titik raih berdiri (A).',
      'Peserta mengambil posisi ancang-ancang dengan menekuk kedua lutut dan mengayunkan lengan ke belakang, kemudian meloncat tegak ke atas setinggi mungkin sambil menepuk papan skala pada titik puncak loncatan (B).',
      'Selisih antara tinggi loncatan (B) dikurangi tinggi raihan berdiri (A) adalah hasil bersih loncat tegak dalam centimeter (cm).',
      'Berikan 3 kali kesempatan meloncat dan catat selisih ketinggian terbaik (cm).',
    ],
    notes:
      'Tidak diperbolehkan mengambil langkah awalan (meloncat dari tempat berdiri diam). Rentang nilai Putra dan Putri dibedakan sesuai standar baku TKJI usia 13–15 tahun.',
  },
};

export const DEFAULT_TKJ_CONFIG: TkjConfig = {
  ageGroupLabel: 'TKJI Siswa SMP / Remaja Usia 13–15 Tahun',
  guides: DEFAULT_TKJ_GUIDES,
  norms: DEFAULT_TKJ_NORMS,
};

function cloneNormBand(b: TkjNormBand): TkjNormBand {
  return {
    score100: Number(b.score100),
    score90: Number(b.score90),
    score80: Number(b.score80),
    score70: Number(b.score70),
    score60: Number(b.score60),
    scoreMin: Number(b.scoreMin),
  };
}

export function cloneDefaultTkjConfig(): TkjConfig {
  return {
    ageGroupLabel: DEFAULT_TKJ_CONFIG.ageGroupLabel,
    guides: {
      cardio: {
        ...DEFAULT_TKJ_GUIDES.cardio,
        equipment: [...DEFAULT_TKJ_GUIDES.cardio.equipment],
        steps: [...DEFAULT_TKJ_GUIDES.cardio.steps],
      },
      strength: {
        ...DEFAULT_TKJ_GUIDES.strength,
        equipment: [...DEFAULT_TKJ_GUIDES.strength.equipment],
        steps: [...DEFAULT_TKJ_GUIDES.strength.steps],
      },
      speed: {
        ...DEFAULT_TKJ_GUIDES.speed,
        equipment: [...DEFAULT_TKJ_GUIDES.speed.equipment],
        steps: [...DEFAULT_TKJ_GUIDES.speed.steps],
      },
      agility: {
        ...DEFAULT_TKJ_GUIDES.agility,
        equipment: [...DEFAULT_TKJ_GUIDES.agility.equipment],
        steps: [...DEFAULT_TKJ_GUIDES.agility.steps],
      },
      flexibility: {
        ...DEFAULT_TKJ_GUIDES.flexibility,
        equipment: [...DEFAULT_TKJ_GUIDES.flexibility.equipment],
        steps: [...DEFAULT_TKJ_GUIDES.flexibility.steps],
      },
      explosive: {
        ...DEFAULT_TKJ_GUIDES.explosive,
        equipment: [...DEFAULT_TKJ_GUIDES.explosive.equipment],
        steps: [...DEFAULT_TKJ_GUIDES.explosive.steps],
      },
    },
    norms: {
      run1200Putra: cloneNormBand(DEFAULT_TKJ_NORMS.run1200Putra),
      run1200Putri: cloneNormBand(DEFAULT_TKJ_NORMS.run1200Putri),
      beepPutra: cloneNormBand(DEFAULT_TKJ_NORMS.beepPutra),
      beepPutri: cloneNormBand(DEFAULT_TKJ_NORMS.beepPutri),
      pushUpPutra: cloneNormBand(DEFAULT_TKJ_NORMS.pushUpPutra),
      pushUpPutri: cloneNormBand(DEFAULT_TKJ_NORMS.pushUpPutri),
      sitUpPutra: cloneNormBand(DEFAULT_TKJ_NORMS.sitUpPutra),
      sitUpPutri: cloneNormBand(DEFAULT_TKJ_NORMS.sitUpPutri),
      sprint60Putra: cloneNormBand(DEFAULT_TKJ_NORMS.sprint60Putra),
      sprint60Putri: cloneNormBand(DEFAULT_TKJ_NORMS.sprint60Putri),
      shuttlePutra: cloneNormBand(DEFAULT_TKJ_NORMS.shuttlePutra),
      shuttlePutri: cloneNormBand(DEFAULT_TKJ_NORMS.shuttlePutri),
      vsitPutra: cloneNormBand(DEFAULT_TKJ_NORMS.vsitPutra),
      vsitPutri: cloneNormBand(DEFAULT_TKJ_NORMS.vsitPutri),
      jumpPutra: cloneNormBand(DEFAULT_TKJ_NORMS.jumpPutra),
      jumpPutri: cloneNormBand(DEFAULT_TKJ_NORMS.jumpPutri),
    },
  };
}

function normalizeNormBand(
  raw: Partial<TkjNormBand> | undefined,
  fallback: TkjNormBand
): TkjNormBand {
  const num = (val: unknown, fb: number) =>
    typeof val === 'number' && Number.isFinite(val) ? val : fb;
  return {
    score100: num(raw?.score100, fallback.score100),
    score90: num(raw?.score90, fallback.score90),
    score80: num(raw?.score80, fallback.score80),
    score70: num(raw?.score70, fallback.score70),
    score60: num(raw?.score60, fallback.score60),
    scoreMin: num(raw?.scoreMin, fallback.scoreMin),
  };
}

function normalizeGuide(
  raw: Partial<TkjCategoryGuide> | undefined,
  fallback: TkjCategoryGuide
): TkjCategoryGuide {
  const cleanStr = (v: unknown, fb: string, maxLen = 1000) =>
    typeof v === 'string' && v.trim() ? v.trim().slice(0, maxLen) : fb;
  const cleanArr = (v: unknown, fb: string[]) =>
    Array.isArray(v)
      ? v
          .map((item) => String(item ?? '').trim())
          .filter(Boolean)
          .slice(0, 20)
      : [...fb];

  const equipment = cleanArr(raw?.equipment, fallback.equipment);
  const steps = cleanArr(raw?.steps, fallback.steps);

  return {
    id: fallback.id,
    abbr: fallback.abbr,
    attributeName: cleanStr(raw?.attributeName, fallback.attributeName, 60),
    title: cleanStr(raw?.title, fallback.title, 160),
    testMethodsLabel: cleanStr(
      raw?.testMethodsLabel,
      fallback.testMethodsLabel,
      160
    ),
    ageRangeNote: cleanStr(raw?.ageRangeNote, fallback.ageRangeNote, 160),
    purpose: cleanStr(raw?.purpose, fallback.purpose, 1000),
    equipment: equipment.length > 0 ? equipment : [...fallback.equipment],
    steps: steps.length > 0 ? steps : [...fallback.steps],
    notes: cleanStr(raw?.notes, fallback.notes, 1000),
  };
}

export function normalizeTkjConfig(
  raw?: Partial<TkjConfig> | null
): TkjConfig {
  const base = cloneDefaultTkjConfig();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ageGroupLabel:
      typeof raw.ageGroupLabel === 'string' && raw.ageGroupLabel.trim()
        ? raw.ageGroupLabel.trim().slice(0, 160)
        : base.ageGroupLabel,
    guides: {
      cardio: normalizeGuide(raw.guides?.cardio, base.guides.cardio),
      strength: normalizeGuide(raw.guides?.strength, base.guides.strength),
      speed: normalizeGuide(raw.guides?.speed, base.guides.speed),
      agility: normalizeGuide(raw.guides?.agility, base.guides.agility),
      flexibility: normalizeGuide(
        raw.guides?.flexibility,
        base.guides.flexibility
      ),
      explosive: normalizeGuide(raw.guides?.explosive, base.guides.explosive),
    },
    norms: {
      run1200Putra: normalizeNormBand(
        raw.norms?.run1200Putra,
        base.norms.run1200Putra
      ),
      run1200Putri: normalizeNormBand(
        raw.norms?.run1200Putri,
        base.norms.run1200Putri
      ),
      beepPutra: normalizeNormBand(raw.norms?.beepPutra, base.norms.beepPutra),
      beepPutri: normalizeNormBand(raw.norms?.beepPutri, base.norms.beepPutri),
      pushUpPutra: normalizeNormBand(
        raw.norms?.pushUpPutra,
        base.norms.pushUpPutra
      ),
      pushUpPutri: normalizeNormBand(
        raw.norms?.pushUpPutri,
        base.norms.pushUpPutri
      ),
      sitUpPutra: normalizeNormBand(
        raw.norms?.sitUpPutra,
        base.norms.sitUpPutra
      ),
      sitUpPutri: normalizeNormBand(
        raw.norms?.sitUpPutri,
        base.norms.sitUpPutri
      ),
      sprint60Putra: normalizeNormBand(
        raw.norms?.sprint60Putra,
        base.norms.sprint60Putra
      ),
      sprint60Putri: normalizeNormBand(
        raw.norms?.sprint60Putri,
        base.norms.sprint60Putri
      ),
      shuttlePutra: normalizeNormBand(
        raw.norms?.shuttlePutra,
        base.norms.shuttlePutra
      ),
      shuttlePutri: normalizeNormBand(
        raw.norms?.shuttlePutri,
        base.norms.shuttlePutri
      ),
      vsitPutra: normalizeNormBand(raw.norms?.vsitPutra, base.norms.vsitPutra),
      vsitPutri: normalizeNormBand(raw.norms?.vsitPutri, base.norms.vsitPutri),
      jumpPutra: normalizeNormBand(raw.norms?.jumpPutra, base.norms.jumpPutra),
      jumpPutri: normalizeNormBand(raw.norms?.jumpPutri, base.norms.jumpPutri),
    },
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : undefined,
  };
}

/**
 * Piecewise linear interpolation converting a raw physical measurement into a 0-100 score.
 */
export function convertTkjMetricToScore(
  value: number | null | undefined,
  band: TkjNormBand,
  direction: 'lower_is_better' | 'higher_is_better'
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  const points: Array<{ threshold: number; score: number }> = [
    { threshold: band.score100, score: 100 },
    { threshold: band.score90, score: 90 },
    { threshold: band.score80, score: 80 },
    { threshold: band.score70, score: 70 },
    { threshold: band.score60, score: 60 },
    { threshold: band.scoreMin, score: 0 },
  ];

  if (direction === 'higher_is_better') {
    if (value >= points[0].threshold) return 100;
    if (value <= points[points.length - 1].threshold) return 0;
    for (let i = 0; i < points.length - 1; i++) {
      const hi = points[i];
      const lo = points[i + 1];
      if (value >= lo.threshold && value <= hi.threshold) {
        const span = hi.threshold - lo.threshold;
        if (span <= 0) return hi.score;
        const ratio = (value - lo.threshold) / span;
        return Math.max(
          0,
          Math.min(100, Math.round(lo.score + ratio * (hi.score - lo.score)))
        );
      }
    }
    return 0;
  }

  // lower_is_better (e.g. sprint 60m seconds, run 1.2km seconds)
  if (value <= points[0].threshold) return 100;
  if (value >= points[points.length - 1].threshold) return 0;
  for (let i = 0; i < points.length - 1; i++) {
    const fast = points[i]; // smaller threshold, higher score
    const slow = points[i + 1]; // larger threshold, lower score
    if (value >= fast.threshold && value <= slow.threshold) {
      const span = slow.threshold - fast.threshold;
      if (span <= 0) return fast.score;
      const ratio = (slow.threshold - value) / span;
      return Math.max(
        0,
        Math.min(100, Math.round(slow.score + ratio * (fast.score - slow.score)))
      );
    }
  }
  return 0;
}

export function formatSecondsToMmSs(totalSeconds: number | null | undefined): string {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return '';
  }
  const rounded = Math.round(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseMmSsToSeconds(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned) return null;
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').map((p) => p.trim());
    if (parts.length !== 2) return null;
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    if (!Number.isFinite(m) || !Number.isFinite(s) || m < 0 || s < 0 || s >= 60) {
      return null;
    }
    return Math.round(m * 60 + s);
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num);
}

function cleanOptionalNumber(v: unknown, allowNegative = false): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (!allowNegative && n < 0) return null;
  return n;
}

export function recomputeTkjRecordScores(
  record: Partial<TkjAssessmentRecord> & { studentId: string; semester: string },
  gender: Gender,
  rawConfig?: Partial<TkjConfig> | null
): TkjAssessmentRecord {
  const cfg = normalizeTkjConfig(rawConfig);
  const isPutri = gender === 'P';

  const edcMethod: 'run_1200m' | 'beep_test' =
    record.edcMethod === 'beep_test' ? 'beep_test' : 'run_1200m';
  const edcRunSeconds = cleanOptionalNumber(record.edcRunSeconds, false);
  const edcBeepLevel = cleanOptionalNumber(record.edcBeepLevel, false);

  const edcScore =
    edcMethod === 'beep_test'
      ? convertTkjMetricToScore(
          edcBeepLevel,
          isPutri ? cfg.norms.beepPutri : cfg.norms.beepPutra,
          'higher_is_better'
        )
      : convertTkjMetricToScore(
          edcRunSeconds,
          isPutri ? cfg.norms.run1200Putri : cfg.norms.run1200Putra,
          'lower_is_better'
        );

  const stgPushUpReps = cleanOptionalNumber(record.stgPushUpReps, false);
  const stgSitUpReps = cleanOptionalNumber(record.stgSitUpReps, false);
  const stgPushUpScore = convertTkjMetricToScore(
    stgPushUpReps,
    isPutri ? cfg.norms.pushUpPutri : cfg.norms.pushUpPutra,
    'higher_is_better'
  );
  const stgSitUpScore = convertTkjMetricToScore(
    stgSitUpReps,
    isPutri ? cfg.norms.sitUpPutri : cfg.norms.sitUpPutra,
    'higher_is_better'
  );

  let stgScore: number | null = null;
  if (stgPushUpScore !== null && stgSitUpScore !== null) {
    stgScore = Math.round((stgPushUpScore + stgSitUpScore) / 2);
  } else if (stgPushUpScore !== null) {
    stgScore = stgPushUpScore;
  } else if (stgSitUpScore !== null) {
    stgScore = stgSitUpScore;
  }

  const spdSprintSeconds = cleanOptionalNumber(record.spdSprintSeconds, false);
  const spdScore = convertTkjMetricToScore(
    spdSprintSeconds,
    isPutri ? cfg.norms.sprint60Putri : cfg.norms.sprint60Putra,
    'lower_is_better'
  );

  const agtShuttleReps = cleanOptionalNumber(record.agtShuttleReps, false);
  const agtScore = convertTkjMetricToScore(
    agtShuttleReps,
    isPutri ? cfg.norms.shuttlePutri : cfg.norms.shuttlePutra,
    'higher_is_better'
  );

  const flxVsitCm = cleanOptionalNumber(record.flxVsitCm, true);
  const flxScore = convertTkjMetricToScore(
    flxVsitCm,
    isPutri ? cfg.norms.vsitPutri : cfg.norms.vsitPutra,
    'higher_is_better'
  );

  const expJumpCm = cleanOptionalNumber(record.expJumpCm, false);
  const expScore = convertTkjMetricToScore(
    expJumpCm,
    isPutri ? cfg.norms.jumpPutri : cfg.norms.jumpPutra,
    'higher_is_better'
  );

  return {
    id: record.id && record.id.trim() ? record.id.trim() : buildTkjRecordId(record.studentId, record.semester),
    studentId: record.studentId,
    semester: record.semester,
    edcMethod,
    edcRunSeconds,
    edcBeepLevel,
    edcScore,
    stgPushUpReps,
    stgSitUpReps,
    stgPushUpScore,
    stgSitUpScore,
    stgScore,
    spdSprintSeconds,
    spdScore,
    agtShuttleReps,
    agtScore,
    flxVsitCm,
    flxScore,
    expJumpCm,
    expScore,
    notes: typeof record.notes === 'string' ? record.notes.trim().slice(0, 400) : '',
    ...(typeof record.testedAt === 'string' && record.testedAt ? { testedAt: record.testedAt } : {}),
    updatedAt: record.updatedAt || new Date().toISOString(),
  };
}

export function computeTkjOverallScore(
  record?: Partial<TkjAssessmentRecord> | null
): number | null {
  if (!record) return null;
  const vals = [
    record.edcScore,
    record.stgScore,
    record.spdScore,
    record.agtScore,
    record.flxScore,
    record.expScore,
  ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((sum, v) => sum + v, 0) / vals.length);
}

export function getTkjClassification(score: number | null | undefined): {
  label: string;
  shortLabel: string;
  tone: 'emerald' | 'sky' | 'amber' | 'orange' | 'red' | 'slate';
} {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return { label: 'Belum Diuji', shortLabel: 'Belum', tone: 'slate' };
  }
  if (score >= 90) {
    return { label: 'Baik Sekali (BS)', shortLabel: 'Baik Sekali', tone: 'emerald' };
  }
  if (score >= 80) {
    return { label: 'Baik (B)', shortLabel: 'Baik', tone: 'sky' };
  }
  if (score >= 65) {
    return { label: 'Sedang (S)', shortLabel: 'Sedang', tone: 'amber' };
  }
  if (score >= 50) {
    return { label: 'Kurang (K)', shortLabel: 'Kurang', tone: 'orange' };
  }
  return { label: 'Kurang Sekali (KS)', shortLabel: 'Kurang Sekali', tone: 'red' };
}

export function buildFutTkjAttributes(
  record: TkjAssessmentRecord | null | undefined,
  gender: Gender,
  rawConfig?: Partial<TkjConfig> | null
): {
  edc: number | null;
  stg: number | null;
  spd: number | null;
  agt: number | null;
  flx: number | null;
  exp: number | null;
  tkjAttributes: FutTkjAttributeItem[];
  tkjOverallScore: number | null;
  tkjPredicate: string;
} {
  const cfg = normalizeTkjConfig(rawConfig);
  const computed = record ? recomputeTkjRecordScores(record, gender, cfg) : null;

  const edcRaw = computed
    ? computed.edcMethod === 'beep_test'
      ? computed.edcBeepLevel !== null
        ? `Beep Test Level ${computed.edcBeepLevel}`
        : 'Belum diisi'
      : computed.edcRunSeconds !== null
        ? `Lari 1,2 km: ${formatSecondsToMmSs(computed.edcRunSeconds)}`
        : 'Belum diisi'
    : 'Belum diisi';

  const stgParts: string[] = [];
  if (computed?.stgPushUpReps !== null && computed?.stgPushUpReps !== undefined) {
    stgParts.push(`Push-up ${computed.stgPushUpReps}x`);
  }
  if (computed?.stgSitUpReps !== null && computed?.stgSitUpReps !== undefined) {
    stgParts.push(`Sit-up ${computed.stgSitUpReps}x`);
  }
  const stgRaw = stgParts.length > 0 ? `${stgParts.join(' · ')} (60 dtk)` : 'Belum diisi';

  const spdRaw =
    computed?.spdSprintSeconds !== null && computed?.spdSprintSeconds !== undefined
      ? `Sprint 60m: ${computed.spdSprintSeconds} detik`
      : 'Belum diisi';

  const agtRaw =
    computed?.agtShuttleReps !== null && computed?.agtShuttleReps !== undefined
      ? `Shuttle Run: ${computed.agtShuttleReps} balikan`
      : 'Belum diisi';

  const flxRaw =
    computed?.flxVsitCm !== null && computed?.flxVsitCm !== undefined
      ? `V-Sit: ${computed.flxVsitCm} cm`
      : 'Belum diisi';

  const expRaw =
    computed?.expJumpCm !== null && computed?.expJumpCm !== undefined
      ? `Vertical Jump: ${computed.expJumpCm} cm`
      : 'Belum diisi';

  const tkjAttributes: FutTkjAttributeItem[] = [
    {
      abbr: 'EDC',
      name: cfg.guides.cardio.attributeName || 'Daya Tahan',
      categoryTitle: cfg.guides.cardio.title,
      score: computed?.edcScore ?? null,
      rawSummary: edcRaw,
      methodLabel:
        computed?.edcMethod === 'beep_test' ? 'Beep Test (20m)' : 'Lari 1,2 km',
    },
    {
      abbr: 'STG',
      name: cfg.guides.strength.attributeName || 'Kekuatan',
      categoryTitle: cfg.guides.strength.title,
      score: computed?.stgScore ?? null,
      rawSummary: stgRaw,
      methodLabel: 'Push-up & Sit-up 60 detik',
    },
    {
      abbr: 'SPD',
      name: cfg.guides.speed.attributeName || 'Kecepatan',
      categoryTitle: cfg.guides.speed.title,
      score: computed?.spdScore ?? null,
      rawSummary: spdRaw,
      methodLabel: 'Lari Cepat (Sprint) 60m',
    },
    {
      abbr: 'AGT',
      name: cfg.guides.agility.attributeName || 'Kelincahan',
      categoryTitle: cfg.guides.agility.title,
      score: computed?.agtScore ?? null,
      rawSummary: agtRaw,
      methodLabel: 'Shuttle Run (Balikan)',
    },
    {
      abbr: 'FLX',
      name: cfg.guides.flexibility.attributeName || 'Fleksibilitas',
      categoryTitle: cfg.guides.flexibility.title,
      score: computed?.flxScore ?? null,
      rawSummary: flxRaw,
      methodLabel: 'V-Sit & Reach (cm)',
    },
    {
      abbr: 'EXP',
      name: cfg.guides.explosive.attributeName || 'Daya Ledak',
      categoryTitle: cfg.guides.explosive.title,
      score: computed?.expScore ?? null,
      rawSummary: expRaw,
      methodLabel: 'Vertical Jump / Loncat Tegak (cm)',
    },
  ];

  const filledScores = tkjAttributes
    .map((item) => item.score)
    .filter((val): val is number => typeof val === 'number' && Number.isFinite(val));

  const tkjOverallScore =
    filledScores.length > 0
      ? Math.round(
          filledScores.reduce((acc, v) => acc + v, 0) / filledScores.length
        )
      : null;

  return {
    edc: computed?.edcScore ?? null,
    stg: computed?.stgScore ?? null,
    spd: computed?.spdScore ?? null,
    agt: computed?.agtScore ?? null,
    flx: computed?.flxScore ?? null,
    exp: computed?.expScore ?? null,
    tkjAttributes,
    tkjOverallScore,
    tkjPredicate: getTkjClassification(tkjOverallScore).label,
  };
}

export function buildTkjRecordId(studentId: string, semester: string): string {
  const cleanStu = studentId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const cleanSem = semester
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `tkj_${cleanStu}_${cleanSem || 'sem'}`;
}

export function hasAnyTkjMeasurement(
  record?: Partial<TkjAssessmentRecord> | null
): boolean {
  if (!record) return false;
  return (
    (record.edcRunSeconds !== null && record.edcRunSeconds !== undefined) ||
    (record.edcBeepLevel !== null && record.edcBeepLevel !== undefined) ||
    (record.stgPushUpReps !== null && record.stgPushUpReps !== undefined) ||
    (record.stgSitUpReps !== null && record.stgSitUpReps !== undefined) ||
    (record.spdSprintSeconds !== null && record.spdSprintSeconds !== undefined) ||
    (record.agtShuttleReps !== null && record.agtShuttleReps !== undefined) ||
    (record.flxVsitCm !== null && record.flxVsitCm !== undefined) ||
    (record.expJumpCm !== null && record.expJumpCm !== undefined)
  );
}
