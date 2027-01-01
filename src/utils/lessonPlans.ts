import type {
  LessonPlanRecord,
  MaterialDefinition,
  SchoolSettings,
  TeachingResourceGrade,
} from '../types.ts';

export const LESSON_PLAN_MAX_SHORT = 180;
export const LESSON_PLAN_MAX_MEDIUM = 1200;
export const LESSON_PLAN_MAX_LONG = 6000;
export const MAX_LESSON_PLANS = 40;

export const LESSON_PLAN_MODELS = [
  'Problem Based Learning (PBL)',
  'Project Based Learning (PjBL)',
  'Discovery / Inquiry Learning',
  'Cooperative Learning',
  'Direct Instruction (Demonstrasi & Praktik)',
  'Teaching Games for Understanding (TGfU)',
] as const;

export interface LearningModelInfo {
  name: (typeof LESSON_PLAN_MODELS)[number];
  shortTag: string;
  summary: string;
  syntax: string[];
  bestFor: string;
  strengths: string;
  suitableTopics: string;
}

export const LESSON_PLAN_MODEL_DETAILS: readonly LearningModelInfo[] = [
  {
    name: 'Problem Based Learning (PBL)',
    shortTag: 'Berbasis Masalah',
    summary:
      'Pembelajaran yang diawali dengan permasalahan nyata seputar gerak, kebugaran, atau kesehatan. Siswa menganalisis penyebab masalah, mencoba solusi gerak, lalu mengevaluasi hasilnya bersama.',
    syntax: [
      'Orientasi peserta didik pada masalah nyata/kasus gerak',
      'Mengorganisasi siswa untuk belajar & berdiskusi dalam kelompok',
      'Membimbing penyelidikan & percobaan solusi secara individu/kelompok',
      'Mengembangkan dan menyajikan hasil pemecahan masalah/demonstrasi',
      'Menganalisis dan mengevaluasi proses pemecahan masalah bersama guru',
    ],
    bestFor:
      'Materi kesehatan remaja (gizi, NAPZA, P3K, pergaulan sehat), kebugaran jasmani, serta pemecahan kendala teknik dasar (mis. bola sering gagal melewati net).',
    strengths:
      'Melatih bernalar kritis, pemahaman konsep mendalam, dan kemampuan menerapkan PJOK dalam kehidupan sehari-hari.',
    suitableTopics: 'Kesehatan, P3K, NAPZA, Gizi, Kebugaran Jasmani, Analisis Kesalahan Teknik',
  },
  {
    name: 'Project Based Learning (PjBL)',
    shortTag: 'Berbasis Proyek',
    summary:
      'Pembelajaran jangka pendek/menengah yang mendorong siswa merancang, melatih, dan menghasilkan produk nyata seperti rangkaian koreografi senam irama, program latihan kebugaran, atau kampanye hidup sehat.',
    syntax: [
      'Menentukan pertanyaan mendasar / tema proyek',
      'Mendesain perencanaan proyek & pembagian peran kelompok',
      'Menyusun jadwal latihan dan tahapan penyelesaian proyek',
      'Memonitor perkembangan & memberi umpan balik selama proses',
      'Menguji hasil / penampilan karya proyek di depan kelas',
      'Evaluasi pengalaman dan refleksi bersama',
    ],
    bestFor:
      'Senam irama/aktivitas ritmik, proyek rangkaian gerak kreatif, penyusunan jadwal latihan kebugaran pribadi, atau poster/video edukasi kesehatan.',
    strengths:
      'Menumbuhkan kreativitas, manajemen waktu, tanggung jawab, dan kolaborasi jangka panjang (Profil Pelajar Pancasila).',
    suitableTopics: 'Senam Irama, Aktivitas Ritmik, Koreografi, Program Latihan, Poster/Video Kesehatan',
  },
  {
    name: 'Discovery / Inquiry Learning',
    shortTag: 'Penemuan Mandiri',
    summary:
      'Siswa diberi rangsangan dan tantangan gerak terbuka untuk menemukan sendiri prinsip, posisi tubuh paling efektif, atau aturan variasi permainan melalui eksplorasi dan pengamatan langsung.',
    syntax: [
      'Pemberian rangsangan (stimulasi / tantangan gerak awal)',
      'Identifikasi masalah / merumuskan pertanyaan eksplorasi',
      'Pengumpulan data melalui percobaan beberapa variasi gerak',
      'Pengolahan data & perbandingan teknik mana yang paling efektif',
      'Pembuktian (verifikasi) melalui praktik bersama teman/guru',
      'Menarik kesimpulan konsep gerak secara mandiri',
    ],
    bestFor:
      'Pola gerak dasar (lokomotor, non-lokomotor, manipulatif), eksplorasi keseimbangan/koordinasi, modifikasi alat atau lapangan, serta pemahaman konsep biomekanika sederhana.',
    strengths:
      'Ingatan gerak bertahan lebih lama karena siswa menemukan sendiri alasan di balik teknik yang benar.',
    suitableTopics: 'Pola Gerak Dasar, Eksplorasi Gerak, Keseimbangan, Koordinasi, Modifikasi Permainan',
  },
  {
    name: 'Cooperative Learning',
    shortTag: 'Kerja Sama Tim',
    summary:
      'Pembelajaran dalam kelompok kecil yang saling bergantung positif. Setiap siswa punya peran (pelaku, pengamat, pencatat, penyemangat) untuk saling membantu menguasai materi bersama.',
    syntax: [
      'Menyampaikan tujuan pembelajaran & memotivasi siswa',
      'Menyajikan informasi / demonstrasi singkat konsep & aturan tugas',
      'Mengorganisasikan siswa ke dalam tim/kelompok belajar heterogen',
      'Membimbing kelompok bekerja, berlatih, dan saling menilai (peer coaching)',
      'Evaluasi hasil belajar / unjuk kerja antar kelompok',
      'Memberikan penghargaan atas usaha, kemajuan, dan sportivitas tim',
    ],
    bestFor:
      'Latihan berpasangan/berkelompok (passing, estafet, sirkuit kebugaran), kelas dengan kemampuan siswa beragam, serta penguatan sikap gotong royong dan tutor sebaya.',
    strengths:
      'Meningkatkan partisipasi aktif siswa yang pemalu/kurang mahir sekaligus melatih empati dan kepemimpinan.',
    suitableTopics: 'Estafet, Latihan Berpasangan, Sirkuit Kebugaran, Permainan Tim, Tutor Sebaya',
  },
  {
    name: 'Direct Instruction (Demonstrasi & Praktik)',
    shortTag: 'Demonstrasi Terstruktur',
    summary:
      'Guru menjelaskan dan memperagakan teknik secara bertahap dan terukur, kemudian siswa menirukan melalui latihan terbimbing hingga mandiri dengan koreksi langsung dari guru.',
    syntax: [
      'Menyampaikan tujuan, manfaat, dan prosedur keselamatan kerja',
      'Mendemonstrasikan teknik dasar secara utuh & bertahap (slow motion)',
      'Latihan terbimbing dengan aba-aba dan koreksi langsung',
      'Mengecek pemahaman & memberikan umpan balik korektif spesifik',
      'Latihan lanjutan/mandiri secara berulang dengan target terukur',
    ],
    bestFor:
      'Materi teknis dan berisiko keselamatan tinggi seperti atletik (lari cepat, lompat jauh, tolak peluru, lempar lembing), senam lantai (roll, meroda, kayang), renang, dan jurus dasar bela diri.',
    strengths:
      'Paling aman, efisien waktu, dan tepat untuk memastikan siswa menguasai pondasi teknik yang benar sejak awal.',
    suitableTopics: 'Atletik, Senam Lantai, Renang/Akuatik, Pencak Silat/Bela Diri, Teknik Dasar Murni',
  },
  {
    name: 'Teaching Games for Understanding (TGfU)',
    shortTag: 'Permainan Taktis',
    summary:
      'Pendekatan khas PJOK yang memulai pembelajaran dari permainan modifikasi sederhana agar siswa memahami tujuan taktis ("mengapa" dan "kapan") terlebih dahulu sebelum memperdalam teknik ("bagaimana").',
    syntax: [
      'Pengenalan bentuk permainan modifikasi (small-sided game)',
      'Apresiasi permainan: memahami aturan, sasaran, dan keselamatan',
      'Kesadaran taktis: diskusi singkat strategi menyerang & bertahan',
      'Pengambilan keputusan dalam situasi permainan nyata',
      'Latihan penguatan keterampilan teknis sesuai kebutuhan permainan',
      'Penerapan kembali dalam permainan utama dengan aturan yang disesuaikan',
    ],
    bestFor:
      'Semua cabang permainan invasi (sepak bola, futsal, bola basket, bola tangan), permainan net (bola voli, bulu tangkis, tenis meja, sepak takraw), dan lapangan (kasti, rounders).',
    strengths:
      'Membuat siswa sangat antusias bergerak, cepat paham posisi/strategi permainan, dan tidak bosan dengan drill statis.',
    suitableTopics: 'Sepak Bola, Futsal, Bola Voli, Basket, Bulu Tangkis, Tenis Meja, Kasti, Rounders',
  },
];

export function getLearningModelDetail(modelName: string): LearningModelInfo | undefined {
  const normalized = modelName.trim().toLowerCase();
  return LESSON_PLAN_MODEL_DETAILS.find((m) => m.name.toLowerCase() === normalized);
}

export interface LearningModelRecommendation {
  primary: (typeof LESSON_PLAN_MODELS)[number];
  alternatives: (typeof LESSON_PLAN_MODELS)[number][];
  reason: string;
}

export function recommendLearningModelForMaterial(
  materialName: string,
  materialDescription?: string
): LearningModelRecommendation {
  const text = `${materialName} ${materialDescription ?? ''}`.toLowerCase();

  const matches = (keywords: string[]) => keywords.some((kw) => text.includes(kw));

  // 1. Proyek / Ritmik / Senam Irama / Produk Kreatif
  if (
    matches([
      'ritmik',
      'irama',
      'aerobik',
      'koreografi',
      'kreas',
      'proyek',
      'kampanye',
      'poster',
      'video',
      'skj',
      'senam kreasi',
    ])
  ) {
    return {
      primary: 'Project Based Learning (PjBL)',
      alternatives: ['Cooperative Learning', 'Direct Instruction (Demonstrasi & Praktik)'],
      reason:
        'Materi ini paling kuat ketika siswa merancang, berlatih, dan menampilkan rangkaian gerak atau karya kelompok secara utuh.',
    };
  }

  // 2. Permainan Invasi / Net / Lapangan (Bola Besar & Bola Kecil)
  if (
    matches([
      'sepak bola',
      'sepakbola',
      'futsal',
      'voli',
      'volley',
      'basket',
      'bulu tangkis',
      'bulutangkis',
      'badminton',
      'tenis meja',
      'ping pong',
      'pingpong',
      'takraw',
      'kasti',
      'rounders',
      'sofbol',
      'softball',
      'bola tangan',
      'handball',
      'permainan bola',
      'invasi',
      'permainan net',
      'lapangan',
    ])
  ) {
    return {
      primary: 'Teaching Games for Understanding (TGfU)',
      alternatives: ['Cooperative Learning', 'Problem Based Learning (PBL)'],
      reason:
        'Permainan modifikasi membantu siswa memahami taktik ruang, kerja tim, dan waktu yang tepat untuk memakai teknik dasar.',
    };
  }

  // 3. Kesehatan, Gizi, P3K, NAPZA, Pergaulan Sehat
  if (
    matches([
      'kesehatan',
      'sehat',
      'gizi',
      'makanan',
      'nutrisi',
      'napza',
      'narkoba',
      'rokok',
      'p3k',
      'cedera',
      'pertolongan',
      'pergaulan',
      'remaja',
      'penyakit',
      'hiv',
      'sanitasi',
      'pola hidup',
      'budaya hidup',
    ])
  ) {
    return {
      primary: 'Problem Based Learning (PBL)',
      alternatives: ['Discovery / Inquiry Learning', 'Project Based Learning (PjBL)'],
      reason:
        'Analisis kasus nyata membuat siswa berpikir kritis dan mampu mengambil keputusan hidup sehat di kehidupan sehari-hari.',
    };
  }

  // 4. Senam Lantai, Atletik, Renang / Akuatik, Bela Diri (Fokus Teknik & Keselamatan)
  if (
    matches([
      'atletik',
      'lari',
      'sprint',
      'lompat',
      'tolak peluru',
      'peluru',
      'lempar',
      'lembing',
      'cakram',
      'jalan cepat',
      'senam lantai',
      'roll',
      'guling',
      'meroda',
      'kayang',
      'lilin',
      'kangkang',
      'renang',
      'akuatik',
      'air',
      'pencak silat',
      'silat',
      'bela diri',
      'beladiri',
      'karate',
      'taekwondo',
    ])
  ) {
    if (matches(['estafet', 'sambung'])) {
      return {
        primary: 'Cooperative Learning',
        alternatives: [
          'Direct Instruction (Demonstrasi & Praktik)',
          'Discovery / Inquiry Learning',
        ],
        reason:
          'Nomor estafet menuntut koordinasi, komunikasi, dan sinkronisasi pergantian tongkat antar anggota tim.',
      };
    }
    return {
      primary: 'Direct Instruction (Demonstrasi & Praktik)',
      alternatives: ['Cooperative Learning', 'Discovery / Inquiry Learning'],
      reason:
        'Teknik bertahap dan peragaan langsung dari guru menjaga keselamatan siswa serta mempercepat penguasaan gerak yang benar.',
    };
  }

  // 5. Kebugaran Jasmani / TKJ / Sirkuit
  if (
    matches([
      'kebugaran',
      'tkj',
      'sirkuit',
      'circuit',
      'daya tahan',
      'kekuatan',
      'kelenturan',
      'kecepatan',
      'kelincahan',
      'push up',
      'sit up',
      'back up',
      'shuttle',
      'vo2',
    ])
  ) {
    return {
      primary: 'Problem Based Learning (PBL)',
      alternatives: ['Cooperative Learning', 'Direct Instruction (Demonstrasi & Praktik)'],
      reason:
        'Siswa diajak memahami kondisi kebugaran pribadi dan memilih bentuk latihan tepat sasaran, lalu dipantau bersama.',
    };
  }

  // 6. Gerak Dasar / Eksplorasi / Permainan Tradisional
  if (
    matches([
      'tradisional',
      'gerak dasar',
      'lokomotor',
      'manipulatif',
      'keseimbangan',
      'koordinasi',
      'eksplorasi',
      'modifikasi',
    ])
  ) {
    return {
      primary: 'Discovery / Inquiry Learning',
      alternatives: ['Cooperative Learning', 'Teaching Games for Understanding (TGfU)'],
      reason:
        'Eksplorasi terbimbing memberi ruang siswa menemukan variasi gerak paling efektif dan menyenangkan secara mandiri.',
    };
  }

  // Default fallback
  return {
    primary: 'Problem Based Learning (PBL)',
    alternatives: ['Cooperative Learning', 'Teaching Games for Understanding (TGfU)'],
    reason:
      'Fleksibel untuk memadukan pemahaman konsep gerak, diskusi kelompok, dan praktik langsung sesuai kondisi kelas.',
  };
}

export const LESSON_PLAN_DURATIONS = [
  '2 x 40 Menit (1 Pertemuan)',
  '3 x 40 Menit (1 Pertemuan)',
  '2 x 40 Menit (2 Pertemuan)',
  '3 x 40 Menit (2 Pertemuan)',
] as const;

const VALID_GRADES = new Set<TeachingResourceGrade>(['VII', 'VIII', 'IX', 'SEMUA']);

function clampStr(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function createEmptyLessonPlanDraft(params: {
  settings: SchoolSettings;
  material?: MaterialDefinition;
  gradeLevel?: TeachingResourceGrade;
  fallbackKkm?: number;
}): LessonPlanRecord {
  const now = new Date().toISOString();
  const gradeLevel = params.gradeLevel ?? 'VII';
  const matName = params.material?.name ?? '';
  const kktpVal =
    typeof params.material?.kktp === 'number'
      ? Math.round(params.material.kktp)
      : typeof params.fallbackKkm === 'number'
        ? Math.round(params.fallbackKkm)
        : 78;

  return {
    id: `rpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: matName ? `RPP / Modul Ajar ${matName} (Kelas ${gradeLevel})` : '',
    curriculum: 'Kurikulum Merdeka (Fase D)',
    schoolName: params.settings.schoolName || 'SMP Negeri 2 Ciamis',
    teacherName: params.settings.teacherName || '',
    teacherNip: params.settings.teacherNip || '',
    principalName: params.settings.principalName || '',
    principalNip: params.settings.principalNip || '',
    academicYear: params.settings.activeSemester || 'Semester Ganjil',
    gradeLevel,
    ...(params.material?.code ? { materialCode: params.material.code } : {}),
    materialName: matName,
    duration: '2 x 40 Menit (1 Pertemuan)',
    meetingCount: '1 Pertemuan',
    kktp: kktpVal,
    learningModel: 'Problem Based Learning (PBL)',
    profilPelajarPancasila: 'Mandiri, Gotong Royong, Bernalar Kritis, dan Sportif',
    facilities: 'Lapangan olahraga/aula, peluit, stopwatch, cone/penanda, serta alat praktik sesuai materi.',
    learningObjectives: params.material?.description
      ? `1. Peserta didik memahami konsep dan prinsip gerak dasar pada materi ${matName}: ${params.material.description}\n2. Peserta didik mampu mempraktikkan variasi keterampilan gerak secara aman, benar, dan sportif.`
      : '',
    meaningfulUnderstanding: '',
    openingActivity:
      '1. Guru membuka pembelajaran dengan salam, doa, dan pemeriksaan kehadiran serta kesiapan fisik peserta didik.\n2. Guru menyampaikan tujuan pembelajaran, alur aktivitas, dan KKTP yang harus dicapai.\n3. Apersepsi dan pemanasan dinamis serta permainan ringan yang relevan dengan materi.',
    coreActivity: '',
    closingActivity:
      '1. Pendinginan (cooling down) untuk memulihkan kondisi otot dan pernapasan.\n2. Refleksi bersama peserta didik mengenai kesulitan, keberhasilan, dan nilai sportivitas.\n3. Umpan balik guru, penyampaian rencana pertemuan berikutnya, dan ditutup dengan doa.',
    assessment:
      '1. Asesmen Formatif (Sikap): Observasi keaktifan, kerja sama, disiplin, dan sportivitas selama pembelajaran.\n2. Asesmen Keterampilan (Praktik): Unjuk kerja teknik dasar dengan rubrik skor (Sangat Baik 90–100, Baik 80–89, Cukup 70–79, Perlu Bimbingan < 70).\n3. Asesmen Pengetahuan: Pertanyaan lisan/tertulis singkat mengenai konsep gerak dan peraturan permainan.',
    enrichmentRemedial: `Remedial: Peserta didik yang belum mencapai KKTP (${kktpVal}) mendapatkan latihan terbimbing dan pengulangan tugas praktik/pengetahuan.\nPengayaan: Peserta didik yang telah melampaui KKTP diberikan tantangan variasi kombinasi gerak atau menjadi tutor sebaya.`,
    references:
      'Buku Panduan Guru & Buku Siswa PJOK SMP Kurikulum Merdeka (Kemendikdasmen / SIBI: https://buku.kemendikdasmen.go.id/).',
    source: 'manual',
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeLessonPlanRecord(raw: unknown): LessonPlanRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<LessonPlanRecord>;
  const title = clampStr(obj.title, LESSON_PLAN_MAX_SHORT);
  const materialName = clampStr(obj.materialName, 120);
  if (!title || !materialName) return null;

  const rawId = String(obj.id ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 96);
  const id = rawId || `rpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const rawGrade = String(obj.gradeLevel ?? 'VII').toUpperCase() as TeachingResourceGrade;
  const gradeLevel: TeachingResourceGrade = VALID_GRADES.has(rawGrade) ? rawGrade : 'VII';

  const rawKktp = obj.kktp !== undefined && obj.kktp !== null ? Number(obj.kktp) : NaN;
  const kktp =
    Number.isFinite(rawKktp) && rawKktp >= 0 && rawKktp <= 100
      ? Math.round(rawKktp)
      : undefined;

  const rawMaterialCode = clampStr(obj.materialCode, 64);
  const rawPrincipalName = clampStr(obj.principalName, 120);
  const rawPrincipalNip = clampStr(obj.principalNip, 64);

  return {
    id,
    title,
    curriculum: clampStr(obj.curriculum, 100) || 'Kurikulum Merdeka (Fase D)',
    schoolName: clampStr(obj.schoolName, 140) || 'SMP Negeri 2 Ciamis',
    teacherName: clampStr(obj.teacherName, 120),
    teacherNip: clampStr(obj.teacherNip, 64),
    ...(rawPrincipalName ? { principalName: rawPrincipalName } : {}),
    ...(rawPrincipalNip ? { principalNip: rawPrincipalNip } : {}),
    academicYear: clampStr(obj.academicYear, 80),
    gradeLevel,
    ...(rawMaterialCode ? { materialCode: rawMaterialCode } : {}),
    materialName,
    duration: clampStr(obj.duration, 80) || '2 x 40 Menit (1 Pertemuan)',
    meetingCount: clampStr(obj.meetingCount, 60) || '1 Pertemuan',
    ...(kktp !== undefined ? { kktp } : {}),
    learningModel: clampStr(obj.learningModel, 120) || 'Problem Based Learning (PBL)',
    profilPelajarPancasila: clampStr(obj.profilPelajarPancasila, LESSON_PLAN_MAX_MEDIUM),
    facilities: clampStr(obj.facilities, LESSON_PLAN_MAX_MEDIUM),
    learningObjectives: clampStr(obj.learningObjectives, LESSON_PLAN_MAX_LONG),
    meaningfulUnderstanding: clampStr(obj.meaningfulUnderstanding, LESSON_PLAN_MAX_LONG),
    openingActivity: clampStr(obj.openingActivity, LESSON_PLAN_MAX_LONG),
    coreActivity: clampStr(obj.coreActivity, LESSON_PLAN_MAX_LONG),
    closingActivity: clampStr(obj.closingActivity, LESSON_PLAN_MAX_LONG),
    assessment: clampStr(obj.assessment, LESSON_PLAN_MAX_LONG),
    enrichmentRemedial: clampStr(obj.enrichmentRemedial, LESSON_PLAN_MAX_MEDIUM),
    references: clampStr(obj.references, LESSON_PLAN_MAX_MEDIUM),
    source: obj.source === 'ai' ? 'ai' : 'manual',
    createdAt: clampStr(obj.createdAt, 64) || new Date().toISOString(),
    updatedAt: clampStr(obj.updatedAt, 64) || new Date().toISOString(),
  };
}

export function normalizeLessonPlanList(rawList: unknown): LessonPlanRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: LessonPlanRecord[] = [];
  for (const item of rawList) {
    const norm = normalizeLessonPlanRecord(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
  }
  return out
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    .slice(0, MAX_LESSON_PLANS);
}

const LOCAL_LESSON_PLANS_KEY = 'pjok_lesson_plans_v1';

export function readLocalLessonPlans(): LessonPlanRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_LESSON_PLANS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? normalizeLessonPlanList(parsed) : [];
  } catch {
    return [];
  }
}

export function saveLocalLessonPlans(list: LessonPlanRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_LESSON_PLANS_KEY,
      JSON.stringify(normalizeLessonPlanList(list))
    );
  } catch {
    // ignore storage quota errors
  }
}
