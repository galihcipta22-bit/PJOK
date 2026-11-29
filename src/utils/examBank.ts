import type { ExamQuestion, ExamSettings } from '../types.ts';

export const DEFAULT_EXAM_SETTINGS: ExamSettings = {
  title: 'Latihan Soal Ujian PJOK SMPN 2 Ciamis',
  description:
    'Latihan mandiri tanpa login untuk menguji pemahaman materi inti PJOK. Urutan soal dan pilihan jawaban diacak otomatis untuk setiap peserta.',
  questionCount: 20,
  durationMinutes: 20,
  isPublished: true,
};

export const DEFAULT_EXAM_QUESTIONS: ExamQuestion[] = [
  {
    id: 'exq-1',
    topic: 'Sepak Bola',
    question:
      'Jumlah pemain inti dalam satu regu pada pertandingan sepak bola resmi yang berada di lapangan adalah...',
    options: ['11 orang', '10 orang', '9 orang', '12 orang'],
    correctIndex: 0,
    explanation:
      'Setiap tim sepak bola memainkan 11 pemain inti termasuk 1 penjaga gawang.',
  },
  {
    id: 'exq-2',
    topic: 'Sepak Bola',
    question:
      'Teknik menendang bola menggunakan kaki bagian dalam umumnya digunakan untuk melakukan...',
    options: [
      'Operan jarak pendek yang akurat',
      'Tendangan salto ke arah gawang',
      'Lemparan ke dalam dari garis samping',
      'Menghalau bola tinggi dengan kepala',
    ],
    correctIndex: 0,
    explanation:
      'Kaki bagian dalam memiliki bidang sentuh paling lebar sehingga menghasilkan operan pendek yang akurat.',
  },
  {
    id: 'exq-3',
    topic: 'Sepak Bola',
    question:
      'Hukuman tendangan penalti diberikan wasit apabila pemain bertahan melakukan pelanggaran di dalam...',
    options: [
      'Area kotak penalti timnya sendiri',
      'Lingkaran tengah lapangan',
      'Garis pinggir lapangan',
      'Area sudut lapangan',
    ],
    correctIndex: 0,
    explanation:
      'Pelanggaran langsung oleh pemain bertahan di dalam kotak penalti berujung tendangan penalti.',
  },
  {
    id: 'exq-4',
    topic: 'Sepak Bola',
    question:
      'Induk organisasi sepak bola nasional di Indonesia adalah...',
    options: ['PSSI', 'PBSI', 'PBVSI', 'PERBASI'],
    correctIndex: 0,
    explanation:
      'PSSI merupakan Persatuan Sepak Bola Seluruh Indonesia.',
  },
  {
    id: 'exq-5',
    topic: 'Bola Basket',
    question:
      'Teknik menggiring bola sambil berjalan atau berlari dalam permainan bola basket disebut...',
    options: ['Dribbling', 'Passing', 'Shooting', 'Pivot'],
    correctIndex: 0,
    explanation:
      'Dribbling adalah memantulkan bola ke lantai secara terus-menerus untuk bergerak membawa bola.',
  },
  {
    id: 'exq-6',
    topic: 'Bola Basket',
    question:
      'Operan bola basket setinggi dada menggunakan kedua tangan untuk jarak pendek dan cepat disebut...',
    options: ['Chest pass', 'Bounce pass', 'Overhead pass', 'Baseball pass'],
    correctIndex: 0,
    explanation:
      'Chest pass dilakukan dengan mendorong bola lurus dari depan dada menuju dada rekan satu tim.',
  },
  {
    id: 'exq-7',
    topic: 'Bola Basket',
    question:
      'Tembakan yang dilakukan dari luar garis setengah lingkaran tiga angka dalam bola basket bernilai...',
    options: ['3 poin', '2 poin', '1 poin', '4 poin'],
    correctIndex: 0,
    explanation:
      'Tembakan masuk dari luar garis three-point menghasilkan 3 angka.',
  },
  {
    id: 'exq-8',
    topic: 'Bola Basket',
    question:
      'Gerakan memutar badan dengan bertumpu pada satu kaki sebagai poros sambil memegang bola basket disebut...',
    options: ['Pivot', 'Rebound', 'Lay-up', 'Screen'],
    correctIndex: 0,
    explanation:
      'Pivot menjaga kaki poros tetap menapak agar pemain dapat mengubah arah operan atau tembakan.',
  },
  {
    id: 'exq-9',
    topic: 'Bola Voli',
    question:
      'Jumlah pemain inti dalam satu tim bola voli yang bermain di dalam lapangan adalah...',
    options: ['6 orang', '5 orang', '7 orang', '11 orang'],
    correctIndex: 0,
    explanation:
      'Setiap tim bola voli menurunkan 6 pemain inti di lapangan.',
  },
  {
    id: 'exq-10',
    topic: 'Bola Voli',
    question:
      'Teknik dasar bola voli yang paling tepat digunakan untuk menerima bola servis lawan yang datang rendah dan cepat adalah...',
    options: ['Passing bawah', 'Passing atas', 'Smash', 'Blocking'],
    correctIndex: 0,
    explanation:
      'Passing bawah menggunakan kedua lengan dirapatkan untuk meredam dan mengarahkan bola keras atau rendah.',
  },
  {
    id: 'exq-11',
    topic: 'Bola Voli',
    question:
      'Skor kemenangan standar pada satu set pertandingan bola voli (kecuali set penentuan ke-5) menggunakan sistem rally point adalah...',
    options: ['25 poin', '21 poin', '15 poin', '30 poin'],
    correctIndex: 0,
    explanation:
      'Satu set normal bola voli dimenangkan oleh tim yang lebih dulu mencapai 25 poin dengan selisih minimal 2 angka.',
  },
  {
    id: 'exq-12',
    topic: 'Bola Voli',
    question:
      'Pukulan keras dan menukik melewati atas net ke daerah lapangan lawan dalam permainan bola voli disebut...',
    options: ['Smash / Spike', 'Service', 'Passing atas', 'Digging'],
    correctIndex: 0,
    explanation:
      'Smash atau spike merupakan serangan utama untuk mencetak poin dalam bola voli.',
  },
  {
    id: 'exq-13',
    topic: 'Bulu Tangkis',
    question:
      'Peralatan yang dipukul dalam permainan bulu tangkis disebut...',
    options: ['Shuttlecock (kok)', 'Bola pingpong', 'Bola kasti', 'Cakram'],
    correctIndex: 0,
    explanation:
      'Permainan bulu tangkis menggunakan raket untuk memukul shuttlecock melewati net.',
  },
  {
    id: 'exq-14',
    topic: 'Bulu Tangkis',
    question:
      'Cara memegang raket bulu tangkis seperti sedang berjabat tangan dikenal dengan istilah...',
    options: [
      'Forehand grip',
      'Backhand grip',
      'American grip',
      'Penhold grip',
    ],
    correctIndex: 0,
    explanation:
      'Forehand grip membentuk huruf V antara ibu jari dan jari telunjuk seperti posisi berjabat tangan.',
  },
  {
    id: 'exq-15',
    topic: 'Bulu Tangkis',
    question:
      'Pukulan melambung tinggi jauh ke arah garis belakang lapangan lawan dalam bulu tangkis disebut...',
    options: ['Pukulan lob', 'Dropshot', 'Netting', 'Drive'],
    correctIndex: 0,
    explanation:
      'Pukulan lob mengarahkan kok tinggi dan jatuh di dekat garis belakang area lawan.',
  },
  {
    id: 'exq-16',
    topic: 'Bulu Tangkis',
    question:
      'Skor maksimal untuk memenangkan satu game standar dalam pertandingan bulu tangkis resmi BWF adalah...',
    options: ['21 poin', '25 poin', '15 poin', '11 poin'],
    correctIndex: 0,
    explanation:
      'Setiap game bulu tangkis menggunakan sistem rally point hingga 21 angka (dengan deuce maksimal 30).',
  },
  {
    id: 'exq-17',
    topic: 'Atletik & Lari Sprint',
    question:
      'Sikap start yang wajib digunakan pada nomor lari jarak pendek (sprint 100 meter) adalah...',
    options: [
      'Start jongkok (crouch start)',
      'Start berdiri (standing start)',
      'Start melayang (flying start)',
      'Start duduk',
    ],
    correctIndex: 0,
    explanation:
      'Lari jarak pendek menggunakan start jongkok agar pelari memperoleh tolakan awal yang eksplosif.',
  },
  {
    id: 'exq-18',
    topic: 'Atletik & Lari Sprint',
    question:
      'Urutan aba-aba resmi pada start jongkok lari jarak pendek adalah...',
    options: [
      'Bersedia – Siap – Ya / Bunyi Pistol',
      'Siap – Mulai – Lari',
      'Bersedia – Jalan – Selesai',
      'Hitung – Siap – Lompat',
    ],
    correctIndex: 0,
    explanation:
      'Pelari mengambil posisi saat aba-aba Bersedia, mengangkat pinggul saat Siap, dan menolak keluar balok start saat Ya.',
  },
  {
    id: 'exq-19',
    topic: 'Atletik & Lari Sprint',
    question:
      'Bagian tubuh yang dinilai sebagai penentu utama saat pelari sprint memasuki garis finis adalah...',
    options: [
      'Bagian torso (dada/bahu)',
      'Ujung telapak kaki',
      'Telapak tangan yang dijulurkan',
      'Tumit kaki belakang',
    ],
    correctIndex: 0,
    explanation:
      'Aturan atletik menentukan urutan finis berdasarkan bagian torso (bukan kepala, tangan, atau kaki) yang melewati bidang vertikal garis finis.',
  },
  {
    id: 'exq-20',
    topic: 'Atletik & Lari Sprint',
    question:
      'Tahapan teknik dasar lompat jauh secara berurutan yang benar adalah...',
    options: [
      'Awalan – Tolakan – Melayang – Mendarat',
      'Tolakan – Awalan – Mendarat – Melayang',
      'Melayang – Awalan – Tolakan – Mendarat',
      'Awalan – Mendarat – Tolakan – Melayang',
    ],
    correctIndex: 0,
    explanation:
      'Lompat jauh diawali lari awalan, menumpu pada papan tolakan, melayang di udara, lalu mendarat dengan kedua kaki di bak pasir.',
  },
  {
    id: 'exq-21',
    topic: 'Kebugaran Jasmani',
    question:
      'Latihan push-up terutama bertujuan untuk melatih kekuatan dan daya tahan otot...',
    options: [
      'Lengan, bahu, dan dada',
      'Betis dan pergelangan kaki',
      'Leher dan punggung bawah',
      'Jari-jari kaki',
    ],
    correctIndex: 0,
    explanation:
      'Push-up melatih otot trisep, deltoid bahu, serta otot dada (pektoralis).',
  },
  {
    id: 'exq-22',
    topic: 'Kebugaran Jasmani',
    question:
      'Kemampuan seseorang mengubah arah gerakan tubuh secara cepat dan tepat tanpa kehilangan keseimbangan disebut...',
    options: ['Kelincahan (Agility)', 'Kekuatan (Strength)', 'Kelenturan (Flexibility)', 'Daya ledak (Power)'],
    correctIndex: 0,
    explanation:
      'Kelincahan atau agility diukur antara lain dengan shuttle run atau zig-zag run.',
  },
  {
    id: 'exq-23',
    topic: 'Kebugaran Jasmani',
    question:
      'Bentuk latihan sit-up bermanfaat utama untuk meningkatkan kekuatan otot...',
    options: ['Perut', 'Lengan atas', 'Tungkai bawah', 'Bahu belakang'],
    correctIndex: 0,
    explanation:
      'Gerakan mengangkat tubuh bagian atas pada sit-up berfokus melatih otot perut (rektus abdominis).',
  },
  {
    id: 'exq-24',
    topic: 'Kebugaran Jasmani',
    question:
      'Aktivitas lari bolak-balik memindahkan benda pada jarak tertentu (shuttle run) bertujuan melatih...',
    options: [
      'Kelincahan dan kecepatan reaksi',
      'Kelenturan persendian pinggul',
      'Keseimbangan statis satu kaki',
      'Kekuatan otot leher',
    ],
    correctIndex: 0,
    explanation:
      'Shuttle run menuntut perubahan arah berlari secara cepat sehingga melatih kelincahan.',
  },
  {
    id: 'exq-25',
    topic: 'Senam Irama',
    question:
      'Unsur utama yang membedakan senam irama (aktivitas gerak berirama) dengan senam lantai biasa adalah...',
    options: [
      'Keselarasan gerak tubuh dengan irama musik atau ketukan',
      'Penggunaan matras tebal untuk salto tinggi',
      'Pertandingan adu kekuatan berpasangan',
      'Gerakan statis tanpa perpindahan tempat',
    ],
    correctIndex: 0,
    explanation:
      'Senam irama memadukan keluwesan, kontinuitas gerakan, dan ketepatan irama ketukan/musik.',
  },
  {
    id: 'exq-26',
    topic: 'Senam Irama',
    question:
      'Sebelum melakukan gerakan inti dalam senam irama atau olahraga lainnya, peserta wajib melakukan...',
    options: [
      'Pemanasan (warming up)',
      'Pendinginan (cooling down)',
      'Lari jarak jauh 10 km',
      'Istirahat total tanpa bergerak',
    ],
    correctIndex: 0,
    explanation:
      'Pemanasan meningkatkan suhu otot dan kesiapan sendi untuk mengurangi risiko cedera.',
  },
  {
    id: 'exq-27',
    topic: 'Senam Irama',
    question:
      'Gerakan penutup yang dilakukan setelah latihan senam irama untuk menurunkan denyut nadi secara bertahap disebut...',
    options: [
      'Pendinginan (cooling down)',
      'Pemanasan dinamis',
      'Sprint maksimal',
      'Tolakan eksplosif',
    ],
    correctIndex: 0,
    explanation:
      'Cooling down membantu mengembalikan detak jantung dan pernapasan ke kondisi normal secara aman.',
  },
  {
    id: 'exq-28',
    topic: 'Aktifitas Aquatik',
    question:
      'Posisi tubuh saat berenang gaya bebas yang benar adalah...',
    options: [
      'Telungkup sejajar permukaan air (streamline)',
      'Telentang menghadap ke atas terus-menerus',
      'Duduk tegak di dalam air',
      'Miring permanen ke satu sisi tanpa bergerak',
    ],
    correctIndex: 0,
    explanation:
      'Posisi telungkup dan mendatar (streamline) memperkecil hambatan air pada renang gaya bebas.',
  },
  {
    id: 'exq-29',
    topic: 'Aktifitas Aquatik',
    question:
      'Pada renang gaya bebas, pengambilan napas yang efisien dilakukan dengan cara...',
    options: [
      'Memalingkan kepala ke samping saat satu lengan mengayun ke belakang',
      'Mengangkat kepala tinggi-tinggi menghadap lurus ke depan',
      'Menahan napas sepanjang kolam tanpa membuang udara di air',
      'Berhenti berdiri di tengah kolam setiap 3 kayuhan',
    ],
    correctIndex: 0,
    explanation:
      'Memutar kepala ke samping menjaga posisi tubuh tetap streamline sekaligus memberi ruang mulut mengambil udara.',
  },
  {
    id: 'exq-30',
    topic: 'Aktifitas Aquatik',
    question:
      'Langkah keselamatan dasar yang wajib diperhatikan sebelum berlatih renang di kolam adalah...',
    options: [
      'Mengenal kedalaman kolam dan melakukan pemanasan terlebih dahulu',
      'Langsung melompat ke bagian kolam terdalam tanpa pendamping',
      'Berenang tepat setelah makan besar secara berlebihan',
      'Berlari-larian cepat di tepi kolam yang basah dan licin',
    ],
    correctIndex: 0,
    explanation:
      'Mengenali kedalaman kolam, mematuhi tata tertib kolam, dan pemanasan mencegah kram maupun kecelakaan air.',
  },
];

export function normalizeExamSettings(
  raw?: Partial<ExamSettings> | null
): ExamSettings {
  const rawCount = Number(raw?.questionCount);
  const rawDuration = Number(raw?.durationMinutes);
  return {
    title:
      typeof raw?.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 140)
        : DEFAULT_EXAM_SETTINGS.title,
    description:
      typeof raw?.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, 400)
        : DEFAULT_EXAM_SETTINGS.description,
    questionCount:
      Number.isFinite(rawCount) && rawCount >= 1
        ? Math.max(1, Math.min(200, Math.round(rawCount)))
        : DEFAULT_EXAM_SETTINGS.questionCount,
    durationMinutes:
      Number.isFinite(rawDuration) && rawDuration >= 1
        ? Math.max(1, Math.min(240, Math.round(rawDuration)))
        : DEFAULT_EXAM_SETTINGS.durationMinutes,
    isPublished:
      typeof raw?.isPublished === 'boolean'
        ? raw.isPublished
        : DEFAULT_EXAM_SETTINGS.isPublished,
  };
}

export function normalizeExamQuestionList(
  rawList?: ExamQuestion[] | null
): ExamQuestion[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return DEFAULT_EXAM_QUESTIONS.map((q) => ({
      ...q,
      options: [...q.options] as [string, string, string, string],
    }));
  }

  const normalized: ExamQuestion[] = [];
  rawList.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const questionText = String(item.question ?? '').trim();
    const rawOpts = Array.isArray(item.options) ? item.options : [];
    const opt0 = String(rawOpts[0] ?? '').trim();
    const opt1 = String(rawOpts[1] ?? '').trim();
    const opt2 = String(rawOpts[2] ?? '').trim();
    const opt3 = String(rawOpts[3] ?? '').trim();
    if (!questionText || !opt0 || !opt1 || !opt2 || !opt3) return;
    const ci = Number(item.correctIndex);
    const correctIndex: 0 | 1 | 2 | 3 =
      ci === 1 || ci === 2 || ci === 3 ? ci : 0;
    normalized.push({
      id:
        typeof item.id === 'string' && item.id.trim()
          ? item.id.trim()
          : `exq-${idx + 1}`,
      question: questionText.slice(0, 600),
      options: [
        opt0.slice(0, 240),
        opt1.slice(0, 240),
        opt2.slice(0, 240),
        opt3.slice(0, 240),
      ],
      correctIndex,
      topic: item.topic ? String(item.topic).trim().slice(0, 80) : undefined,
      explanation: item.explanation
        ? String(item.explanation).trim().slice(0, 400)
        : undefined,
      updatedAt: item.updatedAt,
    });
  });

  return normalized.length > 0
    ? normalized
    : DEFAULT_EXAM_QUESTIONS.map((q) => ({
        ...q,
        options: [...q.options] as [string, string, string, string],
      }));
}

export function shuffleArray<T>(
  items: readonly T[],
  rng: () => number = Math.random
): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface RandomizedExamOption {
  displayKey: 'A' | 'B' | 'C' | 'D';
  text: string;
  originalIndex: number;
}

export interface RandomizedExamQuestion {
  id: string;
  number: number;
  topic?: string;
  question: string;
  options: RandomizedExamOption[];
  correctDisplayIndex: 0 | 1 | 2 | 3;
}

const OPTION_KEYS: readonly ('A' | 'B' | 'C' | 'D')[] = ['A', 'B', 'C', 'D'];

export function buildRandomizedExamSession(
  bank: ExamQuestion[],
  requestedCount: number,
  rng: () => number = Math.random
): RandomizedExamQuestion[] {
  const cleanBank = normalizeExamQuestionList(bank);
  const safeCount = Math.max(
    1,
    Math.min(cleanBank.length, Math.round(requestedCount || 20))
  );
  const pickedQuestions = shuffleArray(cleanBank, rng).slice(0, safeCount);

  return pickedQuestions.map((q, qIdx) => {
    const taggedOptions = q.options.map((text, idx) => ({
      text,
      originalIndex: idx,
      isCorrect: idx === q.correctIndex,
    }));
    const shuffledOpts = shuffleArray(taggedOptions, rng);
    const correctPos = shuffledOpts.findIndex((o) => o.isCorrect);
    const correctDisplayIndex: 0 | 1 | 2 | 3 =
      correctPos === 1 || correctPos === 2 || correctPos === 3 ? correctPos : 0;

    return {
      id: q.id,
      number: qIdx + 1,
      topic: q.topic,
      question: q.question,
      options: shuffledOpts.map((o, optIdx) => ({
        displayKey: OPTION_KEYS[optIdx] ?? 'A',
        text: o.text,
        originalIndex: o.originalIndex,
      })),
      correctDisplayIndex,
    };
  });
}

export interface ExamScoreResult {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  score: number;
  predicate: string;
}

export function scoreExamSession(
  questions: RandomizedExamQuestion[],
  answersByQuestionId: Record<string, number>
): ExamScoreResult {
  const totalQuestions = questions.length;
  if (totalQuestions === 0) {
    return {
      totalQuestions: 0,
      answeredCount: 0,
      correctCount: 0,
      wrongCount: 0,
      unansweredCount: 0,
      score: 0,
      predicate: 'Belum Ada Soal',
    };
  }

  let answeredCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  for (const q of questions) {
    const selected = answersByQuestionId[q.id];
    if (typeof selected !== 'number' || selected < 0 || selected > 3) {
      continue;
    }
    answeredCount += 1;
    if (selected === q.correctDisplayIndex) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  }

  const unansweredCount = totalQuestions - answeredCount;
  const score = Math.round((correctCount / totalQuestions) * 100);
  const predicate =
    score >= 90
      ? 'Sangat Baik'
      : score >= 78
        ? 'Baik (Memenuhi KKM)'
        : score >= 65
          ? 'Cukup'
          : 'Perlu Latihan Lagi';

  return {
    totalQuestions,
    answeredCount,
    correctCount,
    wrongCount,
    unansweredCount,
    score,
    predicate,
  };
}
