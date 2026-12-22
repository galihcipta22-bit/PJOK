import type {
  AiReferenceRecord,
  TeachingResourceGrade,
  TeachingResourceItem,
  TeachingResourceType,
} from '../types.ts';

export const TEACHING_RESOURCE_TYPE_LABELS: Record<TeachingResourceType, string> = {
  BUKU_GURU: 'Buku Guru',
  BUKU_SISWA: 'Buku Siswa',
  MODUL_AJAR: 'Modul Ajar',
  PANDUAN: 'Panduan Kurikulum',
  VIDEO: 'Video Referensi',
  ARTIKEL: 'Artikel / Jurnal',
};

export const TEACHING_RESOURCE_GRADE_LABELS: Record<TeachingResourceGrade, string> = {
  SEMUA: 'Semua Kelas (Fase D)',
  VII: 'Kelas VII',
  VIII: 'Kelas VIII',
  IX: 'Kelas IX',
};

const VALID_TYPES = new Set<TeachingResourceType>([
  'BUKU_GURU',
  'BUKU_SISWA',
  'MODUL_AJAR',
  'PANDUAN',
  'VIDEO',
  'ARTIKEL',
]);

const VALID_GRADES = new Set<TeachingResourceGrade>(['VII', 'VIII', 'IX', 'SEMUA']);

/**
 * Only allow http: and https: URLs to prevent javascript:, data:, or other unsafe schemes.
 */
export function sanitizeExternalUrl(raw: unknown): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Direct official PDF URLs sourced from the live SIBI Kemendikdasmen catalog API
 * (verified HTTP 200 application/pdf).
 */
export const OFFICIAL_DIRECT_PDF_URLS: Record<string, string> = {
  'res-sibi-bg-7':
    'https://static-sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/PJOK_R_BG_KLS_VII.pdf',
  'res-sibi-bs-7':
    'https://static-sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/PJOK_BS_KLS_VII.pdf',
  'res-sibi-bg-8':
    'https://static-sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/PJOK_BG_KLS_VIII.pdf',
  'res-sibi-bs-8':
    'https://static-sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/PJOK_BS_KLS_VIII.pdf',
  'res-sibi-bg-9':
    'https://static.sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/PJOK_BG_KLS_IX_R.pdf',
  'res-sibi-bs-9':
    'https://static.sc.cloudapp.web.id/content/pdf/bukuteks/kurikulum21/PJOK_BS_KLS_IX.pdf',
  'res-kurikulum-panduan':
    'https://bpmpbabel.kemendikdasmen.go.id/PPID/wp-content/uploads/2025/07/KepKaBSKAP-046_2025-ttg-CP.pdf',
};

export function getOfficialDirectPdfUrl(resourceId: string): string {
  return OFFICIAL_DIRECT_PDF_URLS[resourceId] ?? '';
}

const LEGACY_PLACEHOLDER_URLS = new Set<string>([
  'https://buku.kemdikbud.go.id/',
  'https://buku.kemdikbud.go.id',
  'https://buku.kemendikdasmen.go.id/',
  'https://buku.kemendikdasmen.go.id',
  'https://kurikulum.kemdikbud.go.id/',
  'https://kurikulum.kemdikbud.go.id',
]);

export function createDefaultTeachingResources(): TeachingResourceItem[] {
  const nowIso = '2026-09-05T07:00:00.000Z';
  return [
    {
      id: 'res-sibi-bg-7',
      title: 'Panduan Guru Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SMP/MTs Kelas VII',
      bookType: 'BUKU_GURU',
      gradeLevel: 'VII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Kurikulum dan Perbukuan Kemendikdasmen',
      author: 'Muhajir, Ebta Heri Susanto',
      year: '2024 · Edisi Revisi',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku panduan guru resmi SIBI (ISBN 978-623-388-739-7) untuk PJOK Kelas VII mencakup CP Fase D, prosedur kegiatan belajar, diferensiasi gerak spesifik, asesmen, dan refleksi pembelajaran.',
      url: 'https://buku.kemendikdasmen.go.id/katalog/panduan-guru-pendidikan-jasmani-olahraga-dan-kesehatan-untuk-smp-mts-kelas-vii-',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bs-7',
      title: 'Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SMP/MTs Kelas VII',
      bookType: 'BUKU_SISWA',
      gradeLevel: 'VII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Kurikulum dan Perbukuan Kemendikdasmen',
      author: 'Ebta Heri Susanto, Muhajir',
      year: '2024 · Edisi Revisi',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku siswa resmi SIBI (ISBN 978-623-388-727-4) untuk Kelas VII berisi aktivitas gerak dasar dan spesifik permainan bola besar, bola kecil, atletik, pencak silat, kebugaran jasmani, senam, dan kesehatan.',
      url: 'https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-smp-mts-kelas-vii',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bg-8',
      title: 'Panduan Guru Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SMP/MTs Kelas VIII',
      bookType: 'BUKU_GURU',
      gradeLevel: 'VIII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikdasmen',
      author: 'Ebta Heri Susanto, Yusnita Pusparagen',
      year: '2025',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku panduan guru resmi SIBI (ISBN 978-623-388-735-9) Kelas VIII untuk memfasilitasi variasi dan kombinasi keterampilan gerak permainan, atletik, beladiri, senam, gerak berirama, aktivitas air, dan gaya hidup sehat.',
      url: 'https://buku.kemendikdasmen.go.id/katalog/panduan-guru-pendidikan-jasmani-olahraga-dan-kesehatan-untuk-smpmts-kelas-viii',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bs-8',
      title: 'Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SMP/MTs Kelas VIII',
      bookType: 'BUKU_SISWA',
      gradeLevel: 'VIII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikdasmen',
      author: 'Yusnita Pusparagen, Ebta Heri Susanto',
      year: '2025',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku siswa resmi SIBI (ISBN 978-623-388-721-2) Kelas VIII berisi latihan terbimbing, proyek kebugaran jasmani, keselamatan berolahraga, dan lembar refleksi gerak spesifik sesuai Kurikulum Merdeka.',
      url: 'https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-smpmts-kelas-viii',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bg-9',
      title: 'Panduan Guru Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SMP/MTs Kelas IX',
      bookType: 'BUKU_GURU',
      gradeLevel: 'IX',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikdasmen',
      author: 'Ebta Heri Susanto, Yusnita Pusparagen',
      year: '2026',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku panduan guru resmi terbaru SIBI (ISBN 978-634-00-3181-2) Kelas IX untuk akhir Fase D mencakup strategi permainan, evaluasi kebugaran jasmani, senam, aktivitas air, dan pertolongan pertama.',
      url: 'https://buku.kemendikdasmen.go.id/katalog/panduan-guru-pendidikan-jasmani-olahraga-dan-kesehatan-untuk-smpmts-kelas-ix',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bs-9',
      title: 'Pendidikan Jasmani, Olahraga, dan Kesehatan untuk SMP/MTs Kelas IX',
      bookType: 'BUKU_SISWA',
      gradeLevel: 'IX',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikdasmen',
      author: 'Yusnita Pusparagen, Ebta Heri Susanto',
      year: '2026',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku siswa resmi terbaru SIBI (ISBN 978-634-00-3179-9) Kelas IX untuk pendalaman keterampilan gerak, strategi beregu, kebugaran jasmani mandiri, pola makan sehat, dan P3K.',
      url: 'https://buku.kemendikdasmen.go.id/katalog/pendidikan-jasmani-olahraga-dan-kesehatan-untuk-smpmts-kelas-ix',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-portal',
      title: 'Katalog Resmi SIBI — Sistem Informasi Perbukuan Indonesia',
      bookType: 'PANDUAN',
      gradeLevel: 'SEMUA',
      curriculum: 'Kurikulum Merdeka',
      publisher: 'Pusat Perbukuan Kemendikdasmen',
      author: 'Pusat Perbukuan Nasional',
      year: '2026',
      materialCodes: [],
      description:
        'Katalog digital resmi Kemendikdasmen untuk mencari, membaca daring, dan mengunduh PDF gratis Buku Panduan Guru & Buku Siswa PJOK SMP seluruh edisi terbaru secara legal.',
      url: 'https://buku.kemendikdasmen.go.id/katalog',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-kurikulum-panduan',
      title: 'KepKa BSKAP No. 046/2025 — Capaian Pembelajaran (CP) PJOK Fase D',
      bookType: 'MODUL_AJAR',
      gradeLevel: 'SEMUA',
      curriculum: 'Kurikulum Merdeka (CP 2025)',
      publisher: 'BSKAP Kemendikdasmen',
      author: 'BSKAP Nasional',
      year: '2025',
      materialCodes: [],
      description:
        'Dokumen resmi PDF Keputusan Kepala BSKAP 046/H/KR/2025 tentang Capaian Pembelajaran PAUD, Dikdas, dan Dikmen termasuk 4 elemen resmi CP PJOK Fase D (Terampil Bergerak, Belajar Melalui Gerak, Bergaya Hidup Aktif, Memilih Hidup Menyehatkan).',
      url: 'https://bpmpbabel.kemendikdasmen.go.id/PPID/wp-content/uploads/2025/07/KepKaBSKAP-046_2025-ttg-CP.pdf',
      isDefault: true,
      updatedAt: nowIso,
    },
  ];
}

export function normalizeTeachingResourceItem(
  raw: unknown
): TeachingResourceItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<TeachingResourceItem>;
  const title = String(obj.title ?? '').trim().slice(0, 180);
  const url = sanitizeExternalUrl(obj.url);
  if (!title || !url) return null;

  const rawType = String(obj.bookType ?? 'BUKU_GURU').toUpperCase() as TeachingResourceType;
  const bookType: TeachingResourceType = VALID_TYPES.has(rawType) ? rawType : 'BUKU_GURU';

  const rawGrade = String(obj.gradeLevel ?? 'SEMUA').toUpperCase() as TeachingResourceGrade;
  const gradeLevel: TeachingResourceGrade = VALID_GRADES.has(rawGrade) ? rawGrade : 'SEMUA';

  const rawId = String(obj.id ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 96);
  const id = rawId || `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const materialCodes = Array.isArray(obj.materialCodes)
    ? Array.from(
        new Set(
          obj.materialCodes
            .map((code) => String(code ?? '').trim().slice(0, 48))
            .filter(Boolean)
        )
      ).slice(0, 20)
    : [];

  return {
    id,
    title,
    bookType,
    gradeLevel,
    curriculum: String(obj.curriculum ?? 'Kurikulum Merdeka (Fase D)').trim().slice(0, 80) || 'Kurikulum Merdeka (Fase D)',
    publisher: String(obj.publisher ?? 'Kemendikdasmen / Sumber Mandiri').trim().slice(0, 120) || 'Kemendikdasmen / Sumber Mandiri',
    ...(obj.author ? { author: String(obj.author).trim().slice(0, 120) } : {}),
    year: String(obj.year ?? new Date().getFullYear()).trim().slice(0, 32),
    materialCodes,
    description: String(obj.description ?? '').trim().slice(0, 600),
    url,
    ...(obj.isDefault ? { isDefault: true } : {}),
    updatedAt: String(obj.updatedAt ?? new Date().toISOString()).trim().slice(0, 64),
  };
}

export function normalizeTeachingResourceList(
  rawList: unknown
): TeachingResourceItem[] {
  if (!Array.isArray(rawList)) return createDefaultTeachingResources();
  const defaultsById = new Map(createDefaultTeachingResources().map((d) => [d.id, d]));
  const seen = new Set<string>();
  const out: TeachingResourceItem[] = [];
  for (const item of rawList) {
    const norm = normalizeTeachingResourceItem(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    const officialDefault = defaultsById.get(norm.id);
    // Automatically upgrade untouched legacy default entries that used generic/unreachable root URLs
    if (officialDefault && LEGACY_PLACEHOLDER_URLS.has(norm.url)) {
      out.push({
        ...officialDefault,
        materialCodes: norm.materialCodes.length > 0 ? norm.materialCodes : officialDefault.materialCodes,
      });
    } else {
      out.push(norm);
    }
  }
  return out;
}

export function normalizeAiReferenceRecord(raw: unknown): AiReferenceRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<AiReferenceRecord>;
  const prompt = String(obj.prompt ?? '').trim().slice(0, 1000);
  const answer = String(obj.answer ?? '').trim().slice(0, 16000);
  if (!prompt || !answer) return null;

  const rawId = String(obj.id ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 96);
  const id = rawId || `air-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const rawGrade = String(obj.gradeLevel ?? 'SEMUA').toUpperCase() as TeachingResourceGrade;
  const gradeLevel: TeachingResourceGrade = VALID_GRADES.has(rawGrade) ? rawGrade : 'SEMUA';

  return {
    id,
    prompt,
    answer,
    topic: String(obj.topic ?? prompt.slice(0, 72)).trim().slice(0, 120),
    gradeLevel,
    ...(obj.materialName ? { materialName: String(obj.materialName).trim().slice(0, 120) } : {}),
    createdAt: String(obj.createdAt ?? new Date().toISOString()).trim().slice(0, 64),
  };
}

export function normalizeAiReferenceList(rawList: unknown): AiReferenceRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: AiReferenceRecord[] = [];
  for (const item of rawList) {
    const norm = normalizeAiReferenceRecord(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
  }
  return out
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, 30);
}

const LOCAL_RESOURCES_KEY = 'pjok_teaching_resources_v1';
const LOCAL_AI_REFS_KEY = 'pjok_ai_references_v1';

export function readLocalTeachingResources(): TeachingResourceItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_RESOURCES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? normalizeTeachingResourceList(parsed) : [];
  } catch {
    return [];
  }
}

export function saveLocalTeachingResources(list: TeachingResourceItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_RESOURCES_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function readLocalAiReferences(): AiReferenceRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_AI_REFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? normalizeAiReferenceList(parsed) : [];
  } catch {
    return [];
  }
}

export function saveLocalAiReferences(list: AiReferenceRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_AI_REFS_KEY,
      JSON.stringify(list.slice(0, 30))
    );
  } catch {
    // ignore storage quota errors
  }
}
