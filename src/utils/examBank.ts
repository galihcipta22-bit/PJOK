import type { ExamQuestion, ExamSettings } from '../types.ts';

export const DEFAULT_EXAM_SETTINGS: ExamSettings = {
  title: 'Ujian PJOK SMPN 2 Ciamis',
  description:
    'Ujian PJOK resmi khusus akun siswa terdaftar (wajib login NISN). Urutan soal dan pilihan jawaban diacak otomatis untuk setiap siswa.',
  questionCount: 20,
  durationMinutes: 20,
  isPublished: true,
  scheduledDate: '',
  startTime: '',
  endTime: '',
  targetClasses: [],
  syncToPengetahuan: true,
  targetSemester: '',
  targetMaterialCode: '',
  allowRetake: false,
  examVersion: 1,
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
  // Tambahan Sepak Bola (total 10 soal)
  {
    id: 'exq-31',
    topic: 'Sepak Bola',
    question:
      'Teknik menghentikan bola datar yang datang menyusur tanah dengan mudah dan stabil paling umum menggunakan...',
    options: [
      'Telapak kaki atau kaki bagian dalam',
      'Bagian tumit belakang sambil melompat',
      'Punggung tangan di depan badan',
      'Lutut sambil berdiri tegak',
    ],
    correctIndex: 0,
    explanation:
      'Kaki bagian dalam maupun telapak kaki memberikan permukaan datar untuk meredam laju bola menyusur tanah.',
  },
  {
    id: 'exq-32',
    topic: 'Sepak Bola',
    question:
      'Lemparan ke dalam (throw-in) pada permainan sepak bola dinyatakan sah apabila...',
    options: [
      'Kedua kaki tetap menapak di tanah dan bola dilempar dari belakang atas kepala dengan kedua tangan',
      'Satu kaki diangkat tinggi sambil melempar bola dengan satu tangan',
      'Bola ditendang langsung dari garis tepi lapangan ke arah gawang',
      'Pemain berlari melewati garis samping masuk ke lapangan saat melempar',
    ],
    correctIndex: 0,
    explanation:
      'Sesuai aturan FIFA/PSSI, lemparan ke dalam dilakukan dengan kedua tangan dari belakang kepala dan kedua kaki menapak di luar atau tepat pada garis tepi.',
  },
  {
    id: 'exq-33',
    topic: 'Sepak Bola',
    question:
      'Posisi pemain yang berada lebih dekat ke garis gawang lawan daripada bola dan pemain bertahan kedua terakhir saat bola diumpan disebut pelanggaran...',
    options: ['Offside', 'Handball', 'Backpass', 'Corner kick'],
    correctIndex: 0,
    explanation:
      'Offside terjadi ketika pemain penyerang berada di area lawan lebih dekat ke gawang dibanding bola dan dua pemain lawan terakhir saat bola disentuh rekan.',
  },
  {
    id: 'exq-34',
    topic: 'Sepak Bola',
    question:
      'Lama waktu normal pertandingan sepak bola resmi dalam dua babak adalah...',
    options: [
      '2 × 45 menit',
      '2 × 30 menit',
      '2 × 25 menit',
      '4 × 15 menit',
    ],
    correctIndex: 0,
    explanation:
      'Pertandingan sepak bola standar dimainkan dalam 2 babak dengan durasi masing-masing 45 menit dan jeda istirahat 15 menit.',
  },
  {
    id: 'exq-35',
    topic: 'Sepak Bola',
    question:
      'Tendangan yang diberikan apabila bola seluruhnya melewati garis gawang setelah terakhir disentuh oleh pemain bertahan disebut...',
    options: [
      'Tendangan sudut (corner kick)',
      'Tendangan gawang (goal kick)',
      'Tendangan bebas tidak langsung',
      'Tendangan penalti',
    ],
    correctIndex: 0,
    explanation:
      'Jika pemain bertahan menyentuh bola terakhir sebelum melewati garis gawang (bukan masuk gawang), tim penyerang memperoleh tendangan sudut.',
  },
  {
    id: 'exq-36',
    topic: 'Sepak Bola',
    question:
      'Bagian kepala yang paling tepat dan aman digunakan untuk menyundul bola (heading) adalah...',
    options: [
      'Dahi (bagian depan kepala)',
      'Ubun-ubun atas kepala',
      'Kepala bagian belakang',
      'Pelipis samping kepala',
    ],
    correctIndex: 0,
    explanation:
      'Dahi memiliki tulang yang kuat dan bidang datar sehingga arah pantulan bola lebih akurat dan aman.',
  },
  // Tambahan Bola Basket (total 10 soal)
  {
    id: 'exq-37',
    topic: 'Bola Basket',
    question:
      'Jumlah pemain inti dari masing-masing tim bola basket yang bermain di dalam lapangan pada waktu bersamaan adalah...',
    options: ['5 orang', '6 orang', '7 orang', '11 orang'],
    correctIndex: 0,
    explanation:
      'Permainan bola basket dimainkan oleh 2 tim dengan masing-masing 5 pemain inti di lapangan.',
  },
  {
    id: 'exq-38',
    topic: 'Bola Basket',
    question:
      'Operan bola basket yang dilakukan dengan memantulkan bola terlebih dahulu ke lantai sebelum diterima rekan tim disebut...',
    options: ['Bounce pass', 'Chest pass', 'Overhead pass', 'Hook pass'],
    correctIndex: 0,
    explanation:
      'Bounce pass efektif melewati penjagaan lawan yang tinggi dengan memantulkan bola sekitar dua pertiga jarak ke rekan.',
  },
  {
    id: 'exq-39',
    topic: 'Bola Basket',
    question:
      'Tembakan mendekati ring yang diawali dua langkah melangkah/melompat sambil membawa bola disebut...',
    options: ['Lay-up shoot', 'Jump shot', 'Three-point shoot', 'Free throw'],
    correctIndex: 0,
    explanation:
      'Lay-up menggabungkan langkah pendek mendekati ring dan meletakkan atau memantulkan bola ke papan pantul.',
  },
  {
    id: 'exq-40',
    topic: 'Bola Basket',
    question:
      'Usaha menangkap atau mengambil bola pantul yang gagal masuk ke ring oleh pemain di bawah jaring disebut...',
    options: ['Rebound', 'Dribbling', 'Screen', 'Steal'],
    correctIndex: 0,
    explanation:
      'Rebound terbagi menjadi offensive rebound (tim penyerang) dan defensive rebound (tim bertahan) setelah tembakan gagal.',
  },
  {
    id: 'exq-41',
    topic: 'Bola Basket',
    question:
      'Operan bola menggunakan kedua tangan dari atas kepala yang cocok untuk jarak jauh atau menghindari hadangan lawan di depan badan disebut...',
    options: ['Overhead pass', 'Bounce pass', 'Chest pass', 'Underhand pass'],
    correctIndex: 0,
    explanation:
      'Overhead pass melepaskan bola dari atas kepala sehingga lintasan operan lebih tinggi dari jangkauan defender di depan.',
  },
  {
    id: 'exq-42',
    topic: 'Bola Basket',
    question:
      'Pelanggaran dalam bola basket ketika seorang pemain menggiring bola, berhenti memegang bola dengan kedua tangan, lalu menggiring kembali disebut...',
    options: ['Double dribble', 'Travelling', 'Foul out', 'Three seconds'],
    correctIndex: 0,
    explanation:
      'Setelah bola dihentikan dengan dua tangan (dribble mati), pemain tidak boleh memantulkan bola lagi dan wajib mengoper atau menembak.',
  },
  // Tambahan Bola Voli (total 10 soal)
  {
    id: 'exq-43',
    topic: 'Bola Voli',
    question:
      'Gerakan membendung atau menghadang bola hasil smash lawan tepat di atas net menggunakan kedua tangan disebut...',
    options: ['Blocking', 'Passing bawah', 'Passing atas', 'Servis bawah'],
    correctIndex: 0,
    explanation:
      'Blocking bertujuan menutup sudut pukulan smash lawan agar bola memantul kembali ke area lawan atau melambat.',
  },
  {
    id: 'exq-44',
    topic: 'Bola Voli',
    question:
      'Pukulan awal untuk memulai permainan sekaligus memulai reli dalam bola voli disebut...',
    options: ['Service (Servis)', 'Smash', 'Tosser', 'Libero'],
    correctIndex: 0,
    explanation:
      'Servis dilakukan dari belakang garis akhir lapangan untuk menyeberangkan bola ke wilayah lawan sebagai pembuka reli.',
  },
  {
    id: 'exq-45',
    topic: 'Bola Voli',
    question:
      'Pemain bertahan khusus dalam bola voli yang mengenakan seragam berbeda warna dan tidak diperbolehkan melakukan smash dari depan garis serang disebut...',
    options: ['Libero', 'Tosser / Setter', 'Spiker', 'Blocker'],
    correctIndex: 0,
    explanation:
      'Libero bertugas memperkuat pertahanan dan penerimaan bola pertama (receive) dengan warna jersey kontras.',
  },
  {
    id: 'exq-46',
    topic: 'Bola Voli',
    question:
      'Maksimal sentuhan bola yang diperbolehkan bagi satu tim sebelum bola diseberangkan kembali ke lapangan lawan dalam bola voli (tidak termasuk sentuhan blok) adalah...',
    options: ['3 kali sentuhan', '2 kali sentuhan', '4 kali sentuhan', '5 kali sentuhan'],
    correctIndex: 0,
    explanation:
      'Setiap tim berhak menyentuh bola paling banyak 3 kali sebelum mengembalikannya melewati net (sentuhan blok tidak dihitung).',
  },
  {
    id: 'exq-47',
    topic: 'Bola Voli',
    question:
      'Teknik passing atas pada bola voli umumnya paling sering digunakan oleh posisi pengumpan (tosser) dengan perkenaan bola pada...',
    options: [
      'Ruas ujung jari-jari kedua tangan yang terbuka membentuk mangkuk',
      'Telapak tangan penuh secara memukul',
      'Pergelangan dan lengan bawah',
      'Kepalan tangan yang dirapatkan',
    ],
    correctIndex: 0,
    explanation:
      'Passing atas mengandalkan kelenturan jari-jari tangan di atas dahi agar umpan akurat bagi spiker.',
  },
  {
    id: 'exq-48',
    topic: 'Bola Voli',
    question:
      'Arah perputaran posisi pemain bola voli setiap kali tim berhasil merebut hak servis (rotasi) mengikuti arah...',
    options: [
      'Searah jarum jam',
      'Berlawanan arah jarum jam',
      'Acak sesuai instruksi kapten',
      'Mundur ke luar garis samping',
    ],
    correctIndex: 0,
    explanation:
      'Saat tim menerima bola servis baru (side-out), seluruh 6 pemain berotasi satu posisi searah jarum jam.',
  },
  // Tambahan Bulu Tangkis (total 10 soal)
  {
    id: 'exq-49',
    topic: 'Bulu Tangkis',
    question:
      'Pukulan keras, tajam, dan menukik dari atas ke bawah ke area lawan dengan tujuan mematikan langkah lawan disebut...',
    options: ['Smash', 'Lob', 'Netting', 'Dropshot'],
    correctIndex: 0,
    explanation:
      'Smash adalah pukulan menyerang tercepat dengan lintasan menukik tajam ke lapangan lawan.',
  },
  {
    id: 'exq-50',
    topic: 'Bulu Tangkis',
    question:
      'Pukulan tipuan pelan yang mengarahkan kok jatuh sedekat mungkin di depan net lapangan lawan disebut...',
    options: ['Dropshot / Netting', 'Clear / Lob serang', 'Drive panjang', 'Backhand lob'],
    correctIndex: 0,
    explanation:
      'Dropshot dari belakang atau netting di depan net memaksa lawan berlari jauh ke area depan.',
  },
  {
    id: 'exq-51',
    topic: 'Bulu Tangkis',
    question:
      'Induk organisasi bulu tangkis tingkat nasional di Indonesia adalah...',
    options: ['PBSI', 'PSSI', 'BWF', 'PBVSI'],
    correctIndex: 0,
    explanation:
      'PBSI adalah Persatuan Bulu Tangkis Seluruh Indonesia, sedangkan BWF adalah federasi dunia.',
  },
  {
    id: 'exq-52',
    topic: 'Bulu Tangkis',
    question:
      'Pukulan cepat dan mendatar sejajar tinggi net yang biasa dipakai pada permainan ganda dalam bulu tangkis disebut...',
    options: ['Pukulan drive', 'Pukulan lob tinggi', 'Servis flick', 'Underarm lob'],
    correctIndex: 0,
    explanation:
      'Drive adalah pukulan datar berkecepatan tinggi agar lawan sulit mengembalikan dengan serangan.',
  },
  {
    id: 'exq-53',
    topic: 'Bulu Tangkis',
    question:
      'Pada pertandingan tunggal bulu tangkis, apabila poin pemain yang melakukan servis bernilai ganjil (misalnya 3, 5, 7), posisi servis berada di kotak...',
    options: [
      'Sebelah kiri lapangan servis',
      'Sebelah kanan lapangan servis',
      'Garis tengah lapangan',
      'Bebas memilih kanan atau kiri',
    ],
    correctIndex: 0,
    explanation:
      'Aturan BWF menetapkan skor genap (0, 2, 4...) melakukan servis dari kotak kanan dan skor ganjil dari kotak kiri.',
  },
  {
    id: 'exq-54',
    topic: 'Bulu Tangkis',
    question:
      'Gerakan langkah kaki yang lincah dan teratur untuk menjangkau setiap sudut lapangan bulu tangkis dengan hemat energi disebut...',
    options: ['Footwork', 'Grip', 'Stance', 'Follow through'],
    correctIndex: 0,
    explanation:
      'Footwork yang baik membuat pemain selalu kembali ke titik tengah (base) setelah memukul kok.',
  },
  // Tambahan Atletik & Lari Sprint (total 10 soal)
  {
    id: 'exq-55',
    topic: 'Atletik & Lari Sprint',
    question:
      'Nomor lari jarak pendek (sprint) yang diperlombakan dalam kejuaraan atletik resmi antara lain...',
    options: [
      '100 m, 200 m, dan 400 m',
      '800 m, 1.500 m, dan 3.000 m',
      '5.000 m dan 10.000 m',
      'Maraton 42,195 km',
    ],
    correctIndex: 0,
    explanation:
      'Nomor sprint standar lintasan adalah 100 meter, 200 meter, dan 400 meter dengan kecepatan maksimal.',
  },
  {
    id: 'exq-56',
    topic: 'Atletik & Lari Sprint',
    question:
      'Sikap badan yang benar saat berlari sprint jarak pendek adalah...',
    options: [
      'Condong sedikit ke depan dengan ayunan lengan cepat sejajar arah lari',
      'Tegak kaku ke belakang dengan tangan diam di samping',
      'Menoleh ke kanan dan kiri memantau pelari lain',
      'Melompat tinggi di setiap langkah',
    ],
    correctIndex: 0,
    explanation:
      'Condong ke depan menjaga momentum dorongan ke depan dan ayunan lengan membantu frekuensi langkah kaki.',
  },
  {
    id: 'exq-57',
    topic: 'Atletik & Lari Sprint',
    question:
      'Pada lari estafet (sambung) 4 × 100 meter, alat yang dipindahkan antarpelari di zona pergantian adalah...',
    options: ['Tongkat estafet', 'Bola kecil', 'Bendera regu', 'Pita lintasan'],
    correctIndex: 0,
    explanation:
      'Keempat pelari bergantian membawa tongkat estafet di dalam zona serah-terima (wissel) sepanjang 20–30 meter.',
  },
  {
    id: 'exq-58',
    topic: 'Atletik & Lari Sprint',
    question:
      'Jenis start yang digunakan oleh pelari ke-2, ke-3, dan ke-4 dalam perlombaan lari estafet 4 × 100 meter adalah...',
    options: [
      'Start melayang (flying start)',
      'Start jongkok penuh',
      'Start duduk',
      'Start mundur',
    ],
    correctIndex: 0,
    explanation:
      'Pelari pertama memakai start jongkok, sedangkan pelari penerima berikutnya menggunakan start melayang agar tongkat diterima pada kecepatan tinggi.',
  },
  {
    id: 'exq-59',
    topic: 'Atletik & Lari Sprint',
    question:
      'Teknik mendarat yang aman dan menguntungkan dalam nomor lompat jauh adalah...',
    options: [
      'Mendarat dengan kedua kaki rapat dan lutut mengeper condong ke depan',
      'Mendarat dengan satu kaki lurus dan badan jatuh ke belakang',
      'Menumpu dengan kedua tangan di belakang badan',
      'Mendarat menggunakan punggung terlebih dahulu',
    ],
    correctIndex: 0,
    explanation:
      'Lutut mengeper dan badan condong ke depan mencegah bekas jatuhan tangan/punggung di belakang tumit mengurangi jarak lompatan.',
  },
  {
    id: 'exq-60',
    topic: 'Atletik & Lari Sprint',
    question:
      'Saat mendengar aba-aba "Siap!" dalam start jongkok lari jarak pendek, posisi tubuh yang benar adalah...',
    options: [
      'Mengangkat pinggul lebih tinggi sedikit dari bahu dengan pandangan lurus ke depan bawah',
      'Berdiri tegak sambil merentangkan tangan',
      'Langsung berlari meninggalkan garis start',
      'Menurunkan kedua lutut menempel rata ke lintasan',
    ],
    correctIndex: 0,
    explanation:
      'Pada aba-aba Siap, pinggul terangkat untuk memindahkan titik berat tubuh ke depan sebelum menolak saat bunyi pistol/Ya.',
  },
  // Tambahan Kebugaran Jasmani (total 10 soal)
  {
    id: 'exq-61',
    topic: 'Kebugaran Jasmani',
    question:
      'Kemampuan sistem jantung, paru-paru, dan pembuluh darah bekerja optimal menyuplai oksigen saat aktivitas fisik dalam waktu lama disebut...',
    options: [
      'Daya tahan kardiorespirasi / jantung-paru',
      'Kecepatan reaksi sesaat',
      'Kekuatan statis telapak',
      'Keseimbangan berputar',
    ],
    correctIndex: 0,
    explanation:
      'Daya tahan kardiorespirasi (VO2max) dilatih melalui aktivitas aerobik seperti jogging, bersepeda, atau berenang.',
  },
  {
    id: 'exq-62',
    topic: 'Kebugaran Jasmani',
    question:
      'Komponen kebugaran jasmani yang berkaitan dengan kemampuan otot dan persendian bergerak seluas-luasnya tanpa cedera disebut...',
    options: [
      'Kelenturan (Flexibility)',
      'Daya ledak (Power)',
      'Ketepatan (Accuracy)',
      'Kecepatan (Speed)',
    ],
    correctIndex: 0,
    explanation:
      'Kelenturan dilatih dengan gerakan peregangan statis maupun dinamis seperti cium lutut dan kayang.',
  },
  {
    id: 'exq-63',
    topic: 'Kebugaran Jasmani',
    question:
      'Latihan plank (menahan posisi badan lurus bertumpu pada lengan bawah dan ujung kaki) paling efektif melatih...',
    options: [
      'Kekuatan dan stabilitas otot inti (core / perut dan punggung)',
      'Kelenturan pergelangan tangan saja',
      'Kecepatan reaksi mata',
      'Kelincahan mengubah arah',
    ],
    correctIndex: 0,
    explanation:
      'Plank melatih daya tahan isometrik otot inti perut, punggung bawah, dan bahu untuk menjaga postur tubuh.',
  },
  {
    id: 'exq-64',
    topic: 'Kebugaran Jasmani',
    question:
      'Gabungan antara unsur kekuatan otot dan kecepatan gerak dalam satu waktu (misalnya saat melakukan tolakan lompat vertikal) disebut...',
    options: [
      'Daya ledak (Power / Explosive Power)',
      'Keseimbangan statis',
      'Koordinasi ringan',
      'Kelenturan pasif',
    ],
    correctIndex: 0,
    explanation:
      'Power adalah hasil perkalian gaya dan kecepatan (P = F × v), penting dalam loncatan, tolakan sprint, dan smash.',
  },
  {
    id: 'exq-65',
    topic: 'Kebugaran Jasmani',
    question:
      'Latihan berdiri satu kaki dengan sikap kapal terbang terutama bertujuan mengukur dan melatih...',
    options: [
      'Keseimbangan (Balance)',
      'Daya tahan paru-paru',
      'Kecepatan lari maksimal',
      'Kekuatan otot dada',
    ],
    correctIndex: 0,
    explanation:
      'Sikap kapal terbang menuntut kendali pusat massa tubuh di atas satu tumpuan kaki sehingga melatih keseimbangan statis.',
  },
  {
    id: 'exq-66',
    topic: 'Kebugaran Jasmani',
    question:
      'Salah satu cara praktis memantau intensitas latihan kebugaran yang aman dan terukur secara mandiri adalah menghitung...',
    options: [
      'Denyut nadi latihan (per menit)',
      'Berat sepatu olahraga',
      'Warna pakaian olahraga',
      'Jumlah penonton di lapangan',
    ],
    correctIndex: 0,
    explanation:
      'Mengukur denyut nadi per menit pada pergelangan tangan (radial) atau leher (karotis) membantu memastikan latihan berada pada zona target sehat.',
  },
];

export function normalizeExamSettings(
  raw?: Partial<ExamSettings> | null
): ExamSettings {
  const rawCount = Number(raw?.questionCount);
  const rawDuration = Number(raw?.durationMinutes);
  const rawDate =
    typeof raw?.scheduledDate === 'string' ? raw.scheduledDate.trim() : '';
  const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';

  const cleanTime = (val: unknown): string => {
    const s = typeof val === 'string' ? val.trim() : '';
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
  };

  const targetClasses = Array.isArray(raw?.targetClasses)
    ? Array.from(
        new Set(
          raw.targetClasses
            .map((c) => String(c ?? '').trim().slice(0, 32))
            .filter(Boolean)
        )
      ).slice(0, 40)
    : [];

  const rawVersion = Number(raw?.examVersion);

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
    scheduledDate,
    startTime: cleanTime(raw?.startTime),
    endTime: cleanTime(raw?.endTime),
    targetClasses,
    syncToPengetahuan:
      typeof raw?.syncToPengetahuan === 'boolean'
        ? raw.syncToPengetahuan
        : true,
    targetSemester:
      typeof raw?.targetSemester === 'string'
        ? raw.targetSemester.trim().slice(0, 64)
        : '',
    targetMaterialCode:
      typeof raw?.targetMaterialCode === 'string'
        ? raw.targetMaterialCode.trim().slice(0, 64)
        : '',
    allowRetake:
      typeof raw?.allowRetake === 'boolean' ? raw.allowRetake : false,
    examVersion:
      Number.isFinite(rawVersion) && rawVersion >= 1
        ? Math.round(rawVersion)
        : 1,
  };
}

export type ExamAvailabilityStatus =
  | 'hidden'
  | 'wrong_class'
  | 'upcoming'
  | 'ended'
  | 'open';

export interface ExamAvailabilityResult {
  status: ExamAvailabilityStatus;
  badgeLabel: string;
  message: string;
  scheduleSummary: string;
  msUntilStart?: number;
  msUntilEnd?: number;
}

const ID_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function formatShortDateId(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const monthLabel = ID_MONTHS[(m || 1) - 1] ?? String(m);
  return `${d} ${monthLabel} ${y}`;
}

export function formatExamScheduleSummary(settings: ExamSettings): string {
  const parts: string[] = [];
  if (settings.scheduledDate) {
    parts.push(formatShortDateId(settings.scheduledDate));
  }
  if (settings.startTime && settings.endTime) {
    parts.push(`${settings.startTime}–${settings.endTime}`);
  } else if (settings.startTime) {
    parts.push(`Mulai ${settings.startTime}`);
  } else if (settings.endTime) {
    parts.push(`S.d. ${settings.endTime}`);
  }
  if (settings.targetClasses && settings.targetClasses.length > 0) {
    parts.push(`Kelas ${settings.targetClasses.join(', ')}`);
  } else {
    parts.push('Semua Kelas');
  }
  if (!settings.scheduledDate && !settings.startTime && !settings.endTime) {
    parts.unshift('Bebas Jadwal');
  }
  return parts.join(' · ');
}

function getLocalDateIso(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function timeStringToMinutes(hhmm: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function evaluateExamAvailability(
  settings: ExamSettings,
  studentClassName?: string,
  now: Date = new Date()
): ExamAvailabilityResult {
  const scheduleSummary = formatExamScheduleSummary(settings);
  if (!settings.isPublished) {
    return {
      status: 'hidden',
      badgeLabel: 'Disembunyikan',
      message:
        'Ujian sedang disembunyikan sementara oleh Guru PJOK. Silakan cek kembali sesuai arahan guru.',
      scheduleSummary,
    };
  }

  const targetClasses = settings.targetClasses ?? [];
  if (
    targetClasses.length > 0 &&
    studentClassName &&
    !targetClasses.some(
      (c) => c.trim().toLowerCase() === studentClassName.trim().toLowerCase()
    )
  ) {
    return {
      status: 'wrong_class',
      badgeLabel: 'Bukan Target Kelas',
      message: `Ujian ini ditargetkan khusus untuk Kelas ${targetClasses.join(', ')}. Kelas Anda (${studentClassName}) belum dijadwalkan untuk sesi ini.`,
      scheduleSummary,
    };
  }

  const todayIso = getLocalDateIso(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const startMin = settings.startTime
    ? timeStringToMinutes(settings.startTime)
    : null;
  const endMin = settings.endTime ? timeStringToMinutes(settings.endTime) : null;

  if (settings.scheduledDate) {
    const [sy, sm, sd] = settings.scheduledDate.split('-').map(Number);
    if (todayIso < settings.scheduledDate) {
      const startDt = new Date(
        sy,
        (sm || 1) - 1,
        sd || 1,
        startMin !== null ? Math.floor(startMin / 60) : 0,
        startMin !== null ? startMin % 60 : 0,
        0
      );
      return {
        status: 'upcoming',
        badgeLabel: 'Belum Dimulai',
        message: `Ujian akan dibuka pada ${formatShortDateId(settings.scheduledDate)}${settings.startTime ? ` pukul ${settings.startTime}` : ''}${settings.endTime ? ` s.d. ${settings.endTime}` : ''}.`,
        scheduleSummary,
        msUntilStart: Math.max(0, startDt.getTime() - now.getTime()),
      };
    }

    if (todayIso > settings.scheduledDate) {
      return {
        status: 'ended',
        badgeLabel: 'Waktu Berakhir',
        message: `Jadwal ujian (${formatShortDateId(settings.scheduledDate)}${settings.endTime ? ` pukul ${settings.endTime}` : ''}) telah berakhir.`,
        scheduleSummary,
      };
    }
  }

  if (startMin !== null && nowMinutes < startMin) {
    const startDt = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      Math.floor(startMin / 60),
      startMin % 60,
      0
    );
    return {
      status: 'upcoming',
      badgeLabel: 'Belum Jam Ujian',
      message: `Ujian akan dibuka hari ini pukul ${settings.startTime}${settings.endTime ? ` s.d. ${settings.endTime}` : ''}.`,
      scheduleSummary,
      msUntilStart: Math.max(0, startDt.getTime() - now.getTime()),
    };
  }

  if (endMin !== null && nowMinutes >= endMin) {
    return {
      status: 'ended',
      badgeLabel: 'Waktu Berakhir',
      message: `Batas jam pengerjaan ujian (${settings.endTime}) telah berakhir. Hubungi Guru PJOK bila perlu penjadwalan ulang.`,
      scheduleSummary,
    };
  }

  const msUntilEnd =
    endMin !== null
      ? Math.max(
          0,
          new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            Math.floor(endMin / 60),
            endMin % 60,
            0
          ).getTime() - now.getTime()
        )
      : undefined;

  return {
    status: 'open',
    badgeLabel: 'Ujian Dibuka',
    message: 'Ujian aktif dan siap dikerjakan sesuai jadwal kelas Anda.',
    scheduleSummary,
    msUntilEnd,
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
  explanation?: string;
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
      explanation: q.explanation,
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
