import type {
  ExamQuestion,
  LmsModule,
  LmsModuleProgress,
  StudentLmsSummary,
} from '../types.ts';
import {
  DEFAULT_EXAM_QUESTIONS,
  buildRandomizedExamSession,
  normalizeExamQuestionList,
  type RandomizedExamQuestion,
} from './examBank.ts';

export const MIN_LMS_LK2_QUESTIONS = 10;

export const DEFAULT_LMS_MODULES: LmsModule[] = [
  {
    id: 'lms-basket',
    order: 1,
    topic: 'Bola Basket',
    title: 'Permainan Bola Basket',
    summary:
      'Memahami sejarah singkat, ukuran lapangan, teknik dasar dribbling, passing (chest, bounce, overhead), pivot, lay-up, dan aturan permainan bola basket.',
    lk1Title: 'LK 1 · Materi Ajar Permainan Bola Basket',
    lk1Points: 50,
    lk1MinReadSeconds: 15,
    lk2Title: 'LK 2 · Latihan Soal & Pembahasan Bola Basket',
    lk2QuestionCount: 10,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
    lk1Content: `1. Pengertian dan Karakteristik Permainan Bola Basket
Bola basket adalah olahraga permainan bola besar beregu yang dimainkan oleh dua tim, masing-masing beranggotakan 5 orang pemain inti di dalam lapangan dan maksimal 7 pemain cadangan. Tujuan utama permainan ini adalah mencetak angka sebanyak-banyaknya dengan memasukkan bola ke ring lawan serta mempertahankan ring tim sendiri agar tidak kemasukan bola.

2. Teknik Dasar Dribbling (Menggiring Bola)
Dribbling adalah gerakan memantulkan bola ke lantai menggunakan satu tangan secara bergantian atau terus-menerus sambil berjalan maupun berlari.
- Sikap badan agak condong ke depan, lutut sedikit ditekuk untuk menjaga keseimbangan.
- Bola dipantulkan menggunakan dorongan jari-jari dan pergelangan tangan yang lentur, bukan dipukul dengan telapak tangan kaku.
- Pandangan diarahkan ke depan membaca posisi rekan dan lawan, bukan menunduk melihat bola.
- Jika seorang pemain berhenti menggiring dan memegang bola dengan kedua tangan, ia tidak boleh melakukan dribble lagi (jika dilanggar disebut pelanggaran double dribble).

3. Teknik Dasar Passing (Mengoper Bola)
- Chest Pass (Operan Setinggi Dada): Dilakukan dengan kedua tangan mendorong bola lurus dari depan dada ke dada rekan satu tim. Cocok untuk jarak pendek yang cepat dan akurat.
- Bounce Pass (Operan Pantul): Bola didorong memantul ke lantai sekitar 2/3 jarak menuju penerima sehingga sulit dijangkau pemain bertahan bertubuh tinggi.
- Overhead Pass (Operan Atas Kepala): Bola dilemparkan dari atas kepala dengan kedua tangan untuk mengoper jarak jauh atau melewati kawalan ketat di depan badan.

4. Teknik Pivot, Shooting, Lay-Up, dan Rebound
- Pivot adalah gerakan memutar badan ke segala arah dengan bertumpu pada satu kaki sebagai poros (tidak bergeser) sambil memegang bola, berguna melindungi bola dan mencari ruang umpan atau tembakan.
- Shooting meliputi tembakan dua poin di dalam busur, three-point shot dari luar garis setengah lingkaran (bernilai 3 poin), dan free throw (1 poin).
- Lay-Up Shoot adalah tembakan jarak dekat menuju ring yang diawali dua langkah melangkah/melompat sambil meletakkan atau memantulkan bola ke papan pantul.
- Rebound adalah usaha menangkap bola pantul setelah tembakan gagal masuk ke keranjang (offensive rebound untuk tim penyerang, defensive rebound untuk tim bertahan).

5. Peraturan Pokok & Keselamatan Bermain
- Waktu permainan standar FIBA terdiri dari 4 kuarter × 10 menit bersih.
- Setiap pemain melakukan pemanasan sendi pergelangan tangan, bahu, dan lutut sebelum bertanding untuk mencegah cedera keseleo.`,
  },
  {
    id: 'lms-sepak-bola',
    order: 2,
    topic: 'Sepak Bola',
    title: 'Permainan Sepak Bola',
    summary:
      'Menguasai teknik menendang, menghentikan bola, menyundul dengan dahi, lemparan ke dalam, aturan offside, corner kick, dan organisasi PSSI.',
    lk1Title: 'LK 1 · Materi Ajar Permainan Sepak Bola',
    lk1Points: 50,
    lk1MinReadSeconds: 15,
    lk2Title: 'LK 2 · Latihan Soal & Pembahasan Sepak Bola',
    lk2QuestionCount: 10,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
    lk1Content: `1. Struktur Tim dan Organisasi Sepak Bola
Sepak bola dimainkan oleh dua tim dengan masing-masing 11 pemain inti di lapangan termasuk satu penjaga gawang (kiper). Pertandingan resmi berlangsung selama 2 × 45 menit dengan waktu jeda istirahat 15 menit. Induk organisasi sepak bola nasional di Indonesia adalah PSSI (Persatuan Sepak Bola Seluruh Indonesia), sedangkan induk dunia adalah FIFA.

2. Teknik Dasar Menendang & Mengoper (Passing)
- Kaki Bagian Dalam: Bidang sentuh paling lebar pada kaki, sangat efektif untuk melakukan operan jarak pendek hingga menengah yang akurat dan terarah.
- Punggung Kaki: Digunakan untuk menghasilkan tendangan keras dan terarah ke gawang (shooting) atau umpan lambung jauh.
- Kaki Bagian Luar: Dipakai untuk mengumpan membelok (curve) atau mengecoh gerakan pemain bertahan lawan.

3. Teknik Menghentikan Bola (Controlling / Stopping) & Menyundul (Heading)
- Bola datar yang datang menyusur tanah paling stabil dihentikan menggunakan kaki bagian dalam atau telapak kaki (sol sepatu) dengan sedikit menarik kaki ke belakang saat bola menyentuh kaki.
- Menyundul bola (heading) dilakukan tepat menggunakan dahi (bagian depan kepala) karena struktur tulangnya kuat dan datar sehingga arah pantulan bola terkontrol dengan aman.

4. Peraturan Penting Pertandingan
- Pelanggaran di Kotak Penalti: Apabila pemain bertahan melakukan pelanggaran langsung di dalam kotak penaltinya sendiri, wasit memberikan hukuman tendangan penalti kepada tim penyerang.
- Lemparan ke Dalam (Throw-In): Sah dilakukan apabila bola dilempar dengan kedua tangan dari belakang atas kepala dan kedua kaki tetap menapak tanah di garis atau di luar garis samping.
- Offside: Terjadi jika pemain penyerang berada lebih dekat ke garis gawang lawan dibanding bola dan pemain bertahan kedua terakhir ketika bola diumpan rekan setimnya.
- Tendangan Sudut (Corner Kick): Diberikan saat bola seluruhnya keluar melewati garis gawang setelah terakhir kali disentuh oleh pemain tim bertahan.`,
  },
  {
    id: 'lms-voli',
    order: 3,
    topic: 'Bola Voli',
    title: 'Permainan Bola Voli',
    summary:
      'Memahami posisi 6 pemain, rotasi searah jarum jam, peran libero, teknik passing bawah, passing atas, servis, smash/spike, blocking, dan skor 25 poin.',
    lk1Title: 'LK 1 · Materi Ajar Permainan Bola Voli',
    lk1Points: 50,
    lk1MinReadSeconds: 15,
    lk2Title: 'LK 2 · Latihan Soal & Pembahasan Bola Voli',
    lk2QuestionCount: 10,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
    lk1Content: `1. Ketentuan Umum dan Rotasi Tim Bola Voli
Setiap tim bola voli menurunkan 6 pemain inti di dalam lapangan. Dalam sistem rally point modern, satu set normal dimenangkan oleh regu yang lebih dulu mencapai 25 poin (dengan selisih minimal 2 poin; set penentuan ke-5 berakhir di 15 poin). Setiap kali tim merebut kembali hak servis dari lawan (side-out), seluruh pemain melakukan pergeseran posisi satu langkah searah jarum jam.

2. Peran Khusus Pemain & Batas Sentuhan
- Setiap tim diberi hak maksimal 3 kali sentuhan bola sebelum bola diseberangkan ke area lawan (sentuhan blocking di net tidak dihitung dalam batas 3 sentuhan tersebut).
- Tosser / Setter bertugas mengatur bola umpan matang bagi penyerang.
- Libero adalah pemain bertahan khusus yang mengenakan seragam berbeda warna; ia fokus menerima servis/smash lawan di area belakang dan dilarang melakukan smash dari depan garis serang maupun melakukan servis.

3. Teknik Dasar Bola Voli
- Servis (Service): Pukulan pembuka permainan dari belakang garis akhir lapangan untuk memulai reli.
- Passing Bawah: Kedua lengan diluruskan dan dirapatkan untuk menerima bola servis lawan yang datang rendah dan cepat atau bola keras hasil serangan.
- Passing Atas: Jari-jari kedua tangan dibuka membentuk mangkuk di atas dahi untuk mengarahkan umpan tinggi secara presisi kepada spiker.
- Smash / Spike: Pukulan keras dan menukik melewati atas net ke wilayah lapangan lawan untuk mencetak angka.
- Blocking: Gerakan melompat di dekat net dengan kedua tangan menjulang rapat untuk membendung dan menghadang bola smash lawan.`,
  },
  {
    id: 'lms-bulutangkis',
    order: 4,
    topic: 'Bulu Tangkis',
    title: 'Permainan Bulu Tangkis',
    summary:
      'Mengenal peralatan shuttlecock, pegangan raket forehand grip, pukulan lob, smash, dropshot/netting, drive, footwork, aturan servis genap/ganjil, dan PBSI.',
    lk1Title: 'LK 1 · Materi Ajar Permainan Bulu Tangkis',
    lk1Points: 50,
    lk1MinReadSeconds: 15,
    lk2Title: 'LK 2 · Latihan Soal & Pembahasan Bulu Tangkis',
    lk2QuestionCount: 10,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
    lk1Content: `1. Pengenalan Permainan & Sistem Penilaian BWF/PBSI
Bulu tangkis adalah cabang olahraga raket yang mempertandingkan pukulan shuttlecock (kok) melewati net di tengah lapangan. Induk organisasi nasional Indonesia bernama PBSI (Persatuan Bulu Tangkis Seluruh Indonesia). Pertandingan resmi BWF menggunakan sistem rally point best of three game hingga 21 poin per game (apabila terjadi imbang 20–20, diperlukan selisih 2 angka dengan batas maksimal 30 poin).

2. Cara Memegang Raket (Grip) dan Pergerakan Kaki (Footwork)
- Forehand Grip: Pegangan standar menyerupai posisi berjabat tangan, membentuk huruf V di antara pangkal ibu jari dan jari telunjuk agar pukulan bertenaga dan luwes.
- Footwork: Gerakan langkah kaki cepat, teratur, dan efisien untuk menjangkau sudut lapangan lalu kembali secepatnya ke titik tengah (base).

3. Variasi Pukulan & Posisi Servis
- Pukulan Lob: Mengarahkan kok melambung tinggi jauh ke area garis belakang lapangan lawan untuk mengatur tempo atau mengembalikan tekanan.
- Pukulan Smash: Pukulan menyerang yang keras, cepat, dan menukik tajam dari atas ke bawah.
- Dropshot / Netting: Pukulan tipuan pelan sehingga kok jatuh sedekat mungkin di depan net lawan.
- Pukulan Drive: Pukulan cepat dan mendatar sejajar tinggi net, dominan dalam pertandingan ganda.
- Posisi Kotak Servis (Tunggal): Jika poin server genap (0, 2, 4...), servis dilakukan dari kotak kanan; jika poin ganjil (1, 3, 5...), servis dilakukan dari kotak kiri.`,
  },
  {
    id: 'lms-atletik',
    order: 5,
    topic: 'Atletik & Lari Sprint',
    title: 'Atletik (Lari Sprint, Estafet & Lompat Jauh)',
    summary:
      'Memahami start jongkok dan aba-aba Bersedia-Siap-Ya, penentuan torso di garis finis, lari estafet flying start, dan 4 tahapan lompat jauh.',
    lk1Title: 'LK 1 · Materi Ajar Atletik & Lari Sprint',
    lk1Points: 50,
    lk1MinReadSeconds: 15,
    lk2Title: 'LK 2 · Latihan Soal & Pembahasan Atletik',
    lk2QuestionCount: 10,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
    lk1Content: `1. Lari Jarak Pendek (Sprint: 100 m, 200 m, 400 m)
Pada nomor lari jarak pendek, pelari wajib menggunakan start jongkok (crouch start) di atas balok start untuk menghasilkan tolakan awal yang eksplosif.
Urutan aba-aba resmi dari starter:
- "Bersedia": Pelari mengambil posisi jongkok, tangan menumpu di belakang garis start, dan kedua kaki bertumpu pada balok start.
- "Siap": Pinggul diangkat lebih tinggi sedikit dari bahu dengan berat badan sedikit condong ke depan dan pandangan mengarah ke lintasan depan.
- "Ya" atau bunyi pistol start: Pelari menolak kuat ke depan dan berakselerasi cepat.

2. Teknik Lari Sprint & Garis Finis
Saat berlari sprint, badan condong ringan ke depan dengan ayunan lengan cepat sejajar arah lintasan untuk mengimbangi frekuensi langkah kaki. Ketika memasuki garis finis, bagian tubuh yang menjadi penentu sahnya urutan kedatangan adalah bagian torso (dada/bahu) yang melewati bidang vertikal garis finis, bukan kepala maupun juluran tangan.

3. Lari Estafet & Lompat Jauh
- Lari Estafet (4 × 100 m): Keempat pelari memindahkan tongkat estafet di dalam zona pergantian (wissel). Pelari pertama memakai start jongkok, sedangkan pelari ke-2, ke-3, dan ke-4 menggunakan start melayang (flying start) agar tongkat berpindah pada kecepatan puncak.
- Lompat Jauh: Terdiri dari 4 tahapan berurutan yang tidak terpisahkan, yaitu Awalan – Tolakan – Melayang – Mendarat. Pendaratan terbaik dilakukan dengan kedua kaki rapat dan lutut mengeper condong ke depan di bak pasir agar tangan atau badan tidak jatuh ke belakang.`,
  },
  {
    id: 'lms-kebugaran',
    order: 6,
    topic: 'Kebugaran Jasmani',
    title: 'Kebugaran Jasmani & Latihan Fisik',
    summary:
      'Memahami latihan push-up, sit-up, shuttle run (kelincahan), plank (core), power, kelenturan, keseimbangan, daya tahan jantung-paru, dan denyut nadi.',
    lk1Title: 'LK 1 · Materi Ajar Kebugaran Jasmani',
    lk1Points: 50,
    lk1MinReadSeconds: 15,
    lk2Title: 'LK 2 · Latihan Soal & Pembahasan Kebugaran Jasmani',
    lk2QuestionCount: 10,
    lk2DurationMinutes: 15,
    lk2Points: 100,
    lk2MinPassScore: 70,
    isPublished: true,
    lk1Content: `1. Konsep Dasar Kebugaran Jasmani
Kebugaran jasmani adalah kemampuan tubuh seseorang untuk menunaikan aktivitas fisik sehari-hari secara bugar dan efisien tanpa mengalami kelelahan yang berlebihan, serta masih memiliki cadangan energi untuk waktu luang atau keadaan darurat.

2. Unsur-Unsur Penting Kebugaran Jasmani dan Bentuk Latihannya
- Kekuatan (Strength): Latihan push-up menguatkan otot lengan, bahu, dan dada (pektoralis); latihan sit-up melatih otot perut (rektus abdominis); sedangkan latihan plank melatih stabilitas otot inti (core) yaitu perut dan punggung bawah.
- Kelincahan (Agility): Kemampuan mengubah arah gerak tubuh dengan cepat dan tepat tanpa kehilangan keseimbangan. Bentuk latihannya adalah lari bolak-balik memindahkan benda (shuttle run) dan lari zig-zag.
- Daya Tahan Jantung-Paru (Kardiorespirasi): Kemampuan sistem jantung, paru-paru, dan pembuluh darah menyuplai oksigen saat aktivitas jangka panjang, dilatih lewat lari aerobik, bersepeda, atau renang.
- Kelenturan (Flexibility): Kemampuan persendian dan otot bergerak seleluasa mungkin tanpa cedera, dilatih dengan peregangan dinamis/statis seperti cium lutut.
- Daya Ledak (Power): Perpaduan kekuatan otot dan kecepatan gerak sekaligus, penting saat melakukan lompat vertikal atau tolakan cepat.
- Keseimbangan (Balance): Kemampuan menjaga posisi tubuh agar stabil, misalnya melalui sikap berdiri satu kaki menyerupai kapal terbang.

3. Pengukuran Intensitas Aman
Memantau denyut nadi latihan per menit di pergelangan tangan (arteri radial) atau leher membantu peserta didik memastikan intensitas olahraga tetap aman, terukur, dan diawali pemanasan serta diakhiri pendinginan.`,
  },
];

export function normalizeLmsTopicKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\bpermainan\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const LMS_TOPIC_STOP_WORDS = new Set([
  'bola',
  'permainan',
  'olahraga',
  'materi',
  'ajar',
  'dasar',
  'pjok',
  'latihan',
  'teknik',
]);

export function isMatchingLmsTopic(
  questionTopic: string | undefined,
  moduleTopic: string
): boolean {
  const qNorm = normalizeLmsTopicKey(questionTopic || '');
  const mNorm = normalizeLmsTopicKey(moduleTopic || '');
  if (!qNorm || !mNorm) return false;
  if (qNorm === mNorm) return true;
  if (qNorm.includes(mNorm) || mNorm.includes(qNorm)) return true;
  const qWords = qNorm
    .split(' ')
    .filter((w) => w.length >= 4 && !LMS_TOPIC_STOP_WORDS.has(w));
  const mWords = mNorm
    .split(' ')
    .filter((w) => w.length >= 4 && !LMS_TOPIC_STOP_WORDS.has(w));
  return qWords.some((qw) => mWords.includes(qw));
}

export function normalizeLmsModule(
  raw: Partial<LmsModule>,
  fallbackIndex = 0
): LmsModule | null {
  const title = String(raw.title ?? '').trim();
  const topic = String(raw.topic ?? '').trim() || title;
  if (!title && !topic) return null;

  const rawLk1Points = Number(raw.lk1Points);
  const rawLk2Points = Number(raw.lk2Points);
  const rawMinRead = Number(raw.lk1MinReadSeconds);
  const rawQCount = Number(raw.lk2QuestionCount);
  const rawDuration = Number(raw.lk2DurationMinutes);
  const rawPassScore = Number(raw.lk2MinPassScore);
  const rawOrder = Number(raw.order);

  const safeTitle = title || topic;
  const safeId =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim().slice(0, 80)
      : `lms-${fallbackIndex + 1}`;

  return {
    id: safeId,
    order:
      Number.isFinite(rawOrder) && rawOrder >= 1
        ? Math.round(rawOrder)
        : fallbackIndex + 1,
    topic: topic.slice(0, 100),
    title: safeTitle.slice(0, 140),
    summary: String(raw.summary ?? '')
      .trim()
      .slice(0, 500) || `Pembelajaran terstruktur ${safeTitle} (LK 1 & LK 2).`,
    lk1Title:
      String(raw.lk1Title ?? '')
        .trim()
        .slice(0, 140) || `LK 1 · Materi Ajar ${safeTitle}`,
    lk1Content:
      String(raw.lk1Content ?? '').trim().slice(0, 15000) ||
      `Materi ajar ${safeTitle}. Baca seluruh materi hingga bagian akhir untuk membuka LK 2 dan memperoleh poin LMS.`,
    lk1MinReadSeconds:
      Number.isFinite(rawMinRead) && rawMinRead >= 3
        ? Math.max(3, Math.min(600, Math.round(rawMinRead)))
        : 15,
    lk1Points:
      Number.isFinite(rawLk1Points) && rawLk1Points >= 0
        ? Math.max(0, Math.min(1000, Math.round(rawLk1Points)))
        : 50,
    lk2Title:
      String(raw.lk2Title ?? '')
        .trim()
        .slice(0, 140) || `LK 2 · Latihan Soal & Pembahasan ${safeTitle}`,
    lk2QuestionCount:
      Number.isFinite(rawQCount) && rawQCount >= MIN_LMS_LK2_QUESTIONS
        ? Math.max(MIN_LMS_LK2_QUESTIONS, Math.min(100, Math.round(rawQCount)))
        : MIN_LMS_LK2_QUESTIONS,
    lk2DurationMinutes:
      Number.isFinite(rawDuration) && rawDuration >= 1
        ? Math.max(1, Math.min(180, Math.round(rawDuration)))
        : 15,
    lk2Points:
      Number.isFinite(rawLk2Points) && rawLk2Points >= 0
        ? Math.max(0, Math.min(1000, Math.round(rawLk2Points)))
        : 100,
    lk2MinPassScore:
      Number.isFinite(rawPassScore) && rawPassScore >= 0
        ? Math.max(0, Math.min(100, Math.round(rawPassScore)))
        : 70,
    isPublished: typeof raw.isPublished === 'boolean' ? raw.isPublished : true,
    updatedAt: raw.updatedAt,
  };
}

export function normalizeLmsModuleList(
  rawList?: LmsModule[] | null
): LmsModule[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return DEFAULT_LMS_MODULES.map((m) => ({ ...m }));
  }
  const normalized: LmsModule[] = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const mod = normalizeLmsModule(item, idx);
    if (mod) normalized.push(mod);
  });
  if (normalized.length === 0) {
    return DEFAULT_LMS_MODULES.map((m) => ({ ...m }));
  }
  return normalized.sort((a, b) => a.order - b.order);
}

/**
 * Resolves ExamQuestion pool matching the LMS module's topic (minimum 10 questions).
 * Always pulls from the Admin's live examQuestions bank first; supplements from expanded
 * topic seed questions or general bank only if the live bank has fewer than `minCount`
 * matching questions so every LK 2 session guarantees >= 10 questions.
 */
export function getExamQuestionsForLmsTopic(
  examQuestions: ExamQuestion[] | undefined | null,
  moduleTopic: string,
  minCount = MIN_LMS_LK2_QUESTIONS
): {
  matchedFromBank: ExamQuestion[];
  effectivePool: ExamQuestion[];
  topicMatchCount: number;
} {
  const cleanBank = normalizeExamQuestionList(examQuestions);
  const directMatches = cleanBank.filter((q) =>
    isMatchingLmsTopic(q.topic, moduleTopic)
  );

  const usedIds = new Set(directMatches.map((q) => q.id));
  const usedPrompts = new Set(
    directMatches.map((q) => q.question.toLowerCase().trim())
  );

  const effectivePool = [...directMatches];

  // Supplement from DEFAULT_EXAM_QUESTIONS of the same topic if live bank is still using pre-expansion seed
  if (effectivePool.length < minCount) {
    const defaultTopicMatches = DEFAULT_EXAM_QUESTIONS.filter((q) =>
      isMatchingLmsTopic(q.topic, moduleTopic)
    );
    for (const dq of defaultTopicMatches) {
      if (effectivePool.length >= minCount) break;
      const pKey = dq.question.toLowerCase().trim();
      if (!usedIds.has(dq.id) && !usedPrompts.has(pKey)) {
        effectivePool.push(dq);
        usedIds.add(dq.id);
        usedPrompts.add(pKey);
      }
    }
  }

  // Fallback to remaining questions in live bank if a brand-new custom topic has < 10 questions yet
  if (effectivePool.length < minCount) {
    for (const q of cleanBank) {
      if (effectivePool.length >= minCount) break;
      const pKey = q.question.toLowerCase().trim();
      if (!usedIds.has(q.id) && !usedPrompts.has(pKey)) {
        effectivePool.push(q);
        usedIds.add(q.id);
        usedPrompts.add(pKey);
      }
    }
  }

  return {
    matchedFromBank: directMatches,
    effectivePool,
    topicMatchCount: directMatches.length,
  };
}

export function buildLmsLk2Session(
  examQuestions: ExamQuestion[] | undefined | null,
  module: LmsModule,
  rng: () => number = Math.random
): {
  questions: RandomizedExamQuestion[];
  topicMatchCount: number;
} {
  const requestedCount = Math.max(
    MIN_LMS_LK2_QUESTIONS,
    Math.round(module.lk2QuestionCount || MIN_LMS_LK2_QUESTIONS)
  );
  const { effectivePool, topicMatchCount } = getExamQuestionsForLmsTopic(
    examQuestions,
    module.topic,
    requestedCount
  );
  const targetCount = Math.min(effectivePool.length, requestedCount);
  return {
    questions: buildRandomizedExamSession(effectivePool, targetCount, rng),
    topicMatchCount,
  };
}

export function calculateLk2PointsEarned(
  module: LmsModule,
  scorePercent: number
): number {
  const maxPts = Math.max(0, Math.round(module.lk2Points || 0));
  const clampedScore = Math.max(0, Math.min(100, Math.round(scorePercent)));
  if (clampedScore >= (module.lk2MinPassScore ?? 70)) {
    return maxPts;
  }
  return Math.round((maxPts * clampedScore) / 100);
}

export function computeStudentLmsSummary(
  modules: LmsModule[],
  progressMap: Record<string, LmsModuleProgress> | undefined | null
): StudentLmsSummary {
  const published = modules.filter((m) => m.isPublished);
  const map = progressMap ?? {};
  let totalPoints = 0;
  let maxPoints = 0;
  let completedLk1Count = 0;
  let completedLk2Count = 0;

  published.forEach((mod) => {
    maxPoints += (mod.lk1Points || 0) + (mod.lk2Points || 0);
    const prog = map[mod.id];
    if (prog?.lk1Completed) {
      completedLk1Count += 1;
      totalPoints += Math.max(0, Math.round(prog.lk1PointsEarned || 0));
    }
    if (prog?.lk2Completed) {
      completedLk2Count += 1;
      totalPoints += Math.max(0, Math.round(prog.lk2PointsEarned || 0));
    }
  });

  return {
    totalPoints,
    maxPoints,
    completedLk1Count,
    completedLk2Count,
    totalModules: published.length,
  };
}

function parseIsoTimestampMs(ts?: string): number {
  if (!ts) return 0;
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : 0;
}

function getProgressLatestActivityMs(prog: LmsModuleProgress): number {
  return Math.max(
    parseIsoTimestampMs(prog.lk1CompletedAt),
    parseIsoTimestampMs(prog.lk2CompletedAt),
    parseIsoTimestampMs(prog.updatedAt)
  );
}

function isActiveLmsResetRecord(prog: LmsModuleProgress): boolean {
  return Boolean(prog.resetAt) && !prog.lk1Completed && !prog.lk2Completed;
}

export function createResetLmsModuleProgress(
  moduleId: string,
  nowIso = new Date().toISOString()
): LmsModuleProgress {
  return {
    moduleId,
    lk1Completed: false,
    lk1PointsEarned: 0,
    lk2Completed: false,
    lk2Score: 0,
    lk2CorrectCount: 0,
    lk2TotalQuestions: 0,
    lk2PointsEarned: 0,
    resetAt: nowIso,
    updatedAt: nowIso,
  };
}

export function mergeStudentLmsProgressMaps(
  primary: Record<string, LmsModuleProgress> | undefined | null,
  secondary: Record<string, LmsModuleProgress> | undefined | null
): Record<string, LmsModuleProgress> {
  const merged: Record<string, LmsModuleProgress> = {};
  const keys = new Set([
    ...Object.keys(primary ?? {}),
    ...Object.keys(secondary ?? {}),
  ]);

  keys.forEach((moduleId) => {
    const a = primary?.[moduleId];
    const b = secondary?.[moduleId];
    if (!a && !b) return;
    if (!a) {
      merged[moduleId] = { ...b! };
      return;
    }
    if (!b) {
      merged[moduleId] = { ...a };
      return;
    }

    const aReset = isActiveLmsResetRecord(a);
    const bReset = isActiveLmsResetRecord(b);

    if (aReset && bReset) {
      merged[moduleId] =
        parseIsoTimestampMs(a.resetAt) >= parseIsoTimestampMs(b.resetAt)
          ? { ...a }
          : { ...b };
      return;
    }

    if (aReset && !bReset) {
      const aResetMs = parseIsoTimestampMs(a.resetAt);
      const bActMs = getProgressLatestActivityMs(b);
      if (aResetMs >= bActMs) {
        merged[moduleId] = { ...a };
        return;
      }
      merged[moduleId] = { ...b };
      delete merged[moduleId].resetAt;
      return;
    }

    if (bReset && !aReset) {
      const bResetMs = parseIsoTimestampMs(b.resetAt);
      const aActMs = getProgressLatestActivityMs(a);
      if (bResetMs >= aActMs) {
        merged[moduleId] = { ...b };
        return;
      }
      merged[moduleId] = { ...a };
      delete merged[moduleId].resetAt;
      return;
    }

    const nextEntry: LmsModuleProgress = {
      moduleId,
      lk1Completed: Boolean(a.lk1Completed || b.lk1Completed),
      lk1CompletedAt: a.lk1CompletedAt || b.lk1CompletedAt,
      lk1PointsEarned: Math.max(
        a.lk1PointsEarned || 0,
        b.lk1PointsEarned || 0
      ),
      lk2Completed: Boolean(a.lk2Completed || b.lk2Completed),
      lk2Score: Math.max(a.lk2Score || 0, b.lk2Score || 0),
      lk2CorrectCount: Math.max(
        a.lk2CorrectCount || 0,
        b.lk2CorrectCount || 0
      ),
      lk2TotalQuestions: Math.max(
        a.lk2TotalQuestions || 0,
        b.lk2TotalQuestions || 0
      ),
      lk2PointsEarned: Math.max(
        a.lk2PointsEarned || 0,
        b.lk2PointsEarned || 0
      ),
      lk2CompletedAt:
        (a.lk2PointsEarned || 0) >= (b.lk2PointsEarned || 0)
          ? a.lk2CompletedAt || b.lk2CompletedAt
          : b.lk2CompletedAt || a.lk2CompletedAt,
      updatedAt:
        (a.updatedAt || '') >= (b.updatedAt || '') ? a.updatedAt : b.updatedAt,
    };
    merged[moduleId] = nextEntry;
  });

  return merged;
}

export interface LmsProgressImportRowInput {
  moduleRef: string;
  topic?: string;
  lk1Status: 'selesai' | 'belum' | 'auto';
  lk1Points: number | null;
  lk2Status: 'selesai' | 'belum' | 'auto';
  lk2Score: number | null;
  lk2CorrectCount: number | null;
  lk2TotalQuestions: number | null;
  lk2Points: number | null;
}

function normMatchText(value?: string): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function resolveLmsModuleForImport(
  modules: LmsModule[],
  moduleRef: string,
  topic?: string
): LmsModule | null {
  const rawRef = String(moduleRef ?? '').trim();
  const normRef = normMatchText(rawRef);
  const normTopic = normMatchText(topic);

  if (rawRef) {
    const byId = modules.find((m) => m.id === rawRef);
    if (byId) return byId;

    const byFullLabel = modules.find(
      (m) => normMatchText(`Modul ${m.order} - ${m.title}`) === normRef
    );
    if (byFullLabel) return byFullLabel;

    const byTitle = modules.find((m) => normMatchText(m.title) === normRef);
    if (byTitle) return byTitle;

    const orderMatch = normRef.match(/^(?:modul\s*)?(\d+)$/i);
    if (orderMatch) {
      const orderNum = Number(orderMatch[1]);
      const byOrder = modules.find((m) => m.order === orderNum);
      if (byOrder) return byOrder;
    }

    const prefixOrderMatch = normRef.match(/^modul\s*(\d+)\s*[-:–]/i);
    if (prefixOrderMatch) {
      const orderNum = Number(prefixOrderMatch[1]);
      const byOrder = modules.find((m) => m.order === orderNum);
      if (byOrder) return byOrder;
    }

    const byPartialTitle = modules.find(
      (m) =>
        normMatchText(m.title).includes(normRef) ||
        normRef.includes(normMatchText(m.title))
    );
    if (byPartialTitle) return byPartialTitle;
  }

  if (normTopic) {
    const byExactTopic = modules.find(
      (m) => normMatchText(m.topic) === normTopic
    );
    if (byExactTopic) return byExactTopic;

    const byPartialTopic = modules.find(
      (m) =>
        normMatchText(m.topic).includes(normTopic) ||
        normTopic.includes(normMatchText(m.topic))
    );
    if (byPartialTopic) return byPartialTopic;
  }

  return null;
}

export function buildLmsProgressEntryFromImportRow(
  mod: LmsModule,
  row: LmsProgressImportRowInput,
  existing?: LmsModuleProgress,
  nowIso = new Date().toISOString()
): {
  entry: LmsModuleProgress;
  hasAnyPositiveValue: boolean;
} {
  const hasLk1Positive =
    row.lk1Status === 'selesai' ||
    (row.lk1Points !== null && row.lk1Points > 0);
  const hasLk2Positive =
    row.lk2Status === 'selesai' ||
    (row.lk2Score !== null && row.lk2Score > 0) ||
    (row.lk2Points !== null && row.lk2Points > 0);

  const hasAnyPositiveValue = hasLk1Positive || hasLk2Positive;

  let lk1Completed = false;
  let lk1PointsEarned = 0;
  let lk1CompletedAt: string | undefined = undefined;

  if (hasLk1Positive) {
    lk1Completed = true;
    lk1PointsEarned =
      row.lk1Points !== null
        ? Math.max(0, Math.round(row.lk1Points))
        : Math.max(0, Math.round(mod.lk1Points || 0));
    lk1CompletedAt = existing?.lk1CompletedAt || nowIso;
  } else if (
    row.lk1Status === 'auto' &&
    row.lk1Points === null &&
    existing?.lk1Completed &&
    hasLk2Positive
  ) {
    lk1Completed = true;
    lk1PointsEarned = Math.max(0, Math.round(existing.lk1PointsEarned || 0));
    lk1CompletedAt = existing.lk1CompletedAt || nowIso;
  }

  let lk2Completed = false;
  let lk2Score = 0;
  let lk2CorrectCount = 0;
  let lk2TotalQuestions = 0;
  let lk2PointsEarned = 0;
  let lk2CompletedAt: string | undefined = undefined;

  if (hasLk2Positive) {
    lk2Completed = true;
    lk2TotalQuestions =
      row.lk2TotalQuestions && row.lk2TotalQuestions > 0
        ? Math.round(row.lk2TotalQuestions)
        : Math.max(1, Math.round(mod.lk2QuestionCount || MIN_LMS_LK2_QUESTIONS));

    if (row.lk2Score !== null) {
      lk2Score = Math.max(0, Math.min(100, Math.round(row.lk2Score)));
    } else if (row.lk2CorrectCount !== null) {
      lk2Score = Math.max(
        0,
        Math.min(
          100,
          Math.round((row.lk2CorrectCount / lk2TotalQuestions) * 100)
        )
      );
    } else if (row.lk2Points !== null && (mod.lk2Points || 0) > 0) {
      lk2Score = Math.max(
        0,
        Math.min(100, Math.round((row.lk2Points / mod.lk2Points) * 100))
      );
    } else {
      lk2Score = Math.max(0, Math.min(100, Math.round(mod.lk2MinPassScore ?? 70)));
    }

    lk2CorrectCount =
      row.lk2CorrectCount !== null
        ? Math.max(0, Math.min(lk2TotalQuestions, Math.round(row.lk2CorrectCount)))
        : Math.round((lk2Score / 100) * lk2TotalQuestions);

    lk2PointsEarned =
      row.lk2Points !== null
        ? Math.max(0, Math.round(row.lk2Points))
        : calculateLk2PointsEarned(mod, lk2Score);

    lk2CompletedAt = existing?.lk2CompletedAt || nowIso;
  } else if (
    row.lk2Status === 'auto' &&
    row.lk2Score === null &&
    row.lk2Points === null &&
    existing?.lk2Completed &&
    hasLk1Positive
  ) {
    lk2Completed = true;
    lk2Score = Math.max(0, Math.min(100, Math.round(existing.lk2Score || 0)));
    lk2CorrectCount = Math.max(0, Math.round(existing.lk2CorrectCount || 0));
    lk2TotalQuestions = Math.max(0, Math.round(existing.lk2TotalQuestions || 0));
    lk2PointsEarned = Math.max(0, Math.round(existing.lk2PointsEarned || 0));
    lk2CompletedAt = existing.lk2CompletedAt || nowIso;
  }

  const entry: LmsModuleProgress =
    lk1Completed || lk2Completed
      ? {
          moduleId: mod.id,
          lk1Completed,
          ...(lk1CompletedAt ? { lk1CompletedAt } : {}),
          lk1PointsEarned,
          lk2Completed,
          lk2Score,
          lk2CorrectCount,
          lk2TotalQuestions,
          lk2PointsEarned,
          ...(lk2CompletedAt ? { lk2CompletedAt } : {}),
          updatedAt: nowIso,
        }
      : createResetLmsModuleProgress(mod.id, nowIso);

  return {
    entry,
    hasAnyPositiveValue,
  };
}

