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

export function createDefaultTeachingResources(): TeachingResourceItem[] {
  const nowIso = '2026-01-10T07:00:00.000Z';
  return [
    {
      id: 'res-sibi-bg-7',
      title: 'Buku Panduan Guru PJOK SMP/MTs Kelas VII (Kurikulum Merdeka)',
      bookType: 'BUKU_GURU',
      gradeLevel: 'VII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikbudristek / Kemendikdasmen',
      author: 'Muhajir & Agus Gunawan',
      year: '2021 / Edisi Revisi',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Panduan lengkap guru PJOK Kelas VII mencakup capaian pembelajaran Fase D, strategi diferensiasi aktivitas gerak spesifik, asesmen, dan refleksi pembelajaran permainan invasi, net, lapangan, atletik, beladiri, senam, kebugaran, serta pola hidup sehat.',
      url: 'https://buku.kemdikbud.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bs-7',
      title: 'Buku Siswa Pendidikan Jasmani, Olahraga, dan Kesehatan SMP/MTs Kelas VII',
      bookType: 'BUKU_SISWA',
      gradeLevel: 'VII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikbudristek / Kemendikdasmen',
      author: 'Tim Penulis Pusat Perbukuan',
      year: '2021 / Edisi Revisi',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku teks utama peserta didik Kelas VII yang menyajikan aktivitas gerak dasar dan spesifik permainan bola besar, bola kecil, atletik, pencak silat, kebugaran jasmani, gerak berirama, aktivitas air, dan pertumbuhan remaja sehat.',
      url: 'https://buku.kemdikbud.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bg-8',
      title: 'Buku Panduan Guru PJOK SMP/MTs Kelas VIII (Kurikulum Merdeka)',
      bookType: 'BUKU_GURU',
      gradeLevel: 'VIII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikbudristek / Kemendikdasmen',
      author: 'Yusnita Pusparagen & Ebta Heri Susanto',
      year: '2024',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Panduan ajar guru Kelas VIII untuk memfasilitasi variasi dan kombinasi keterampilan gerak permainan invasi, net, lapangan, beladiri, senam lantai, gerak berirama, aktivitas air, serta pencegahan pergaulan bebas.',
      url: 'https://buku.kemendikdasmen.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bs-8',
      title: 'Buku Siswa Pendidikan Jasmani, Olahraga, dan Kesehatan SMP/MTs Kelas VIII',
      bookType: 'BUKU_SISWA',
      gradeLevel: 'VIII',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikbudristek / Kemendikdasmen',
      author: 'Yusnita Pusparagen & Ebta Heri Susanto',
      year: '2024',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku teks peserta didik Kelas VIII berisi latihan terbimbing, proyek kebugaran jasmani, instruksi keselamatan olahraga, dan lembar refleksi gerak spesifik sesuai Kurikulum Merdeka.',
      url: 'https://buku.kemendikdasmen.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bg-9',
      title: 'Buku Panduan Guru PJOK SMP/MTs Kelas IX (Kurikulum Merdeka)',
      bookType: 'BUKU_GURU',
      gradeLevel: 'IX',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikbudristek / Kemendikdasmen',
      author: 'Yusnita Pusparagen & Ebta Heri Susanto',
      year: '2024',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Panduan guru Kelas IX pada akhir Fase D untuk penguatan taktik bermain, evaluasi kebugaran jasmani (TKJI remaja), rangkaian senam, penyelamatan di air, dan penerapan P3K.',
      url: 'https://buku.kemendikdasmen.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-bs-9',
      title: 'Buku Siswa Pendidikan Jasmani, Olahraga, dan Kesehatan SMP/MTs Kelas IX',
      bookType: 'BUKU_SISWA',
      gradeLevel: 'IX',
      curriculum: 'Kurikulum Merdeka (Fase D)',
      publisher: 'Pusat Perbukuan Kemendikbudristek / Kemendikdasmen',
      author: 'Yusnita Pusparagen & Ebta Heri Susanto',
      year: '2024',
      materialCodes: ['BOLA_BESAR', 'BOLA_KECIL', 'ATLETIK', 'BELA_DIRI', 'KEBUGARAN', 'SENAM', 'AIR', 'KESEHATAN'],
      description:
        'Buku siswa Kelas IX untuk pendalaman keterampilan gerak, strategi permainan beregu, pengukuran kebugaran jasmani mandiri, serta pertolongan pertama pada kecelakaan (P3K).',
      url: 'https://buku.kemendikdasmen.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-sibi-portal',
      title: 'Portal Resmi SIBI — Sistem Informasi Perbukuan Indonesia',
      bookType: 'PANDUAN',
      gradeLevel: 'SEMUA',
      curriculum: 'Kurikulum Merdeka',
      publisher: 'Kemendikdasmen / Pusat Perbukuan',
      author: 'Pusat Perbukuan Nasional',
      year: '2025',
      materialCodes: [],
      description:
        'Katalog resmi pemerintah untuk mencari, membaca daring, dan mengunduh PDF gratis Buku Guru & Buku Siswa PJOK SMP seluruh edisi terbaru secara legal.',
      url: 'https://buku.kemendikdasmen.go.id/',
      isDefault: true,
      updatedAt: nowIso,
    },
    {
      id: 'res-kurikulum-panduan',
      title: 'Portal Informasi Kurikulum Merdeka & Capaian Pembelajaran Fase D',
      bookType: 'MODUL_AJAR',
      gradeLevel: 'SEMUA',
      curriculum: 'Kurikulum Merdeka',
      publisher: 'BSKAP Kemendikbudristek / Kemendikdasmen',
      author: 'BSKAP Nasional',
      year: '2024',
      materialCodes: [],
      description:
        'Rujukan resmi dokumen Capaian Pembelajaran (CP), Alur Tujuan Pembelajaran (ATP), panduan asesmen autentik, dan contoh modul ajar PJOK Fase D.',
      url: 'https://kurikulum.kemdikbud.go.id/',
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
  const seen = new Set<string>();
  const out: TeachingResourceItem[] = [];
  for (const item of rawList) {
    const norm = normalizeTeachingResourceItem(item);
    if (!norm || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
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
