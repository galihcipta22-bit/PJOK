import type { StudentFaceProfileRecord } from '../types.ts';

export const FACE_MODEL_VERSION = 'vladmandic-tiny-128d-v1';
export const FACE_MATCH_THRESHOLD = 0.48;
export const FACE_MARGIN_MIN = 0.04;
export const FACE_DESCRIPTOR_LENGTH = 128;

const MODEL_BASE_URLS = [
  '/models',
  'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model',
  'https://vladmandic.github.io/face-api/model',
];

type FaceApiModule = typeof import('@vladmandic/face-api');

let cachedFaceApi: FaceApiModule | null = null;
let loadedModelsPromise: Promise<FaceApiModule> | null = null;

export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedFaceSample {
  descriptor: number[];
  box: FaceBox;
  score: number;
}

export interface FaceCenteringCheck {
  ok: boolean;
  hint: string;
}

export interface FaceMatchResult {
  profile: StudentFaceProfileRecord;
  distance: number;
  similarityPct: number;
}

async function isModelManifestReachable(baseUrl: string): Promise<boolean> {
  if (!baseUrl.startsWith('/')) {
    return true;
  }
  try {
    const res = await fetch(
      `${baseUrl}/tiny_face_detector_model-weights_manifest.json`,
      { method: 'GET', cache: 'force-cache' }
    );
    if (!res.ok) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return false;
    const text = await res.text();
    const trimmed = text.trimStart();
    return trimmed.startsWith('[') || trimmed.startsWith('{');
  } catch {
    return false;
  }
}

async function ensureTfBackend(faceapi: FaceApiModule): Promise<void> {
  const tf = (faceapi as unknown as {
    tf?: {
      setBackend?: (name: string) => Promise<boolean>;
      getBackend?: () => string;
      ready?: () => Promise<void>;
    };
  }).tf;
  if (!tf?.setBackend || !tf?.ready) return;
  try {
    const current = tf.getBackend?.();
    if (current === 'webgl' || current === 'cpu') {
      await tf.ready();
      return;
    }
    const okWebgl = await tf.setBackend('webgl').catch(() => false);
    if (!okWebgl) {
      await tf.setBackend('cpu').catch(() => false);
    }
    await tf.ready();
  } catch {
    try {
      await tf.setBackend('cpu');
      await tf.ready();
    } catch {
      // keep whatever default backend initialized
    }
  }
}

/**
 * Lazily loads @vladmandic/face-api and the 3 lightweight models
 * (tinyFaceDetector, faceLandmark68TinyNet, faceRecognitionNet),
 * with MIME validation for /models, automatic CDN fallback, and WebGL->CPU fallback.
 */
export async function loadFaceModels(
  onStatus?: (message: string) => void
): Promise<FaceApiModule> {
  if (loadedModelsPromise) {
    return loadedModelsPromise;
  }

  loadedModelsPromise = (async () => {
    try {
      onStatus?.('Memuat mesin deteksi wajah...');
      const faceapi = cachedFaceApi ?? (await import('@vladmandic/face-api'));
      cachedFaceApi = faceapi;

      await ensureTfBackend(faceapi);

      const alreadyLoaded =
        faceapi.nets.tinyFaceDetector.isLoaded &&
        faceapi.nets.faceLandmark68TinyNet.isLoaded &&
        faceapi.nets.faceRecognitionNet.isLoaded;
      if (alreadyLoaded) {
        return faceapi;
      }

      let lastErr: unknown = null;
      for (const baseUrl of MODEL_BASE_URLS) {
        const reachable = await isModelManifestReachable(baseUrl);
        if (!reachable) continue;
        try {
          onStatus?.('Menyiapkan model pengenalan wajah...');
          await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(baseUrl),
            faceapi.nets.faceLandmark68TinyNet.loadFromUri(baseUrl),
            faceapi.nets.faceRecognitionNet.loadFromUri(baseUrl),
          ]);
          return faceapi;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr ?? new Error('Gagal memuat model pengenalan wajah.');
    } catch (err) {
      loadedModelsPromise = null;
      throw err;
    }
  })();

  return loadedModelsPromise;
}

/**
 * Picks fast input resolution for mobile phones (224) and sharper resolution for desktop (320).
 */
export function pickAdaptiveInputSize(video?: HTMLVideoElement | null): number {
  const isSmallScreen =
    typeof window !== 'undefined' &&
    Math.min(window.innerWidth, window.innerHeight) < 640;
  const isPortraitVideo =
    video && video.videoWidth > 0 && video.videoHeight > video.videoWidth;
  return isSmallScreen || isPortraitVideo ? 224 : 320;
}

/**
 * Maps a raw video-space face box to exact CSS-rendered canvas pixels when the
 * `<video>` uses `object-cover`, handling portrait/landscape aspect mismatch and mirroring.
 */
export function mapBoxToCoverCanvas(
  box: FaceBox,
  videoWidth: number,
  videoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  mirrored: boolean
): FaceBox {
  if (videoWidth <= 0 || videoHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return box;
  }
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const renderedWidth = videoWidth * scale;
  const renderedHeight = videoHeight * scale;
  const offsetX = (canvasWidth - renderedWidth) / 2;
  const offsetY = (canvasHeight - renderedHeight) / 2;

  const rawX = box.x * scale + offsetX;
  const w = box.width * scale;
  const h = box.height * scale;
  const y = box.y * scale + offsetY;
  const x = mirrored ? canvasWidth - rawX - w : rawX;

  return { x, y, width: w, height: h };
}

/**
 * Ensures descriptor is strictly a 128-element finite number array rounded to 4 decimals.
 */
export function sanitizeFaceDescriptor(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== FACE_DESCRIPTOR_LENGTH) {
    return null;
  }
  const clean: number[] = [];
  for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
    const val = Number(raw[i]);
    if (!Number.isFinite(val) || Math.abs(val) > 5) {
      return null;
    }
    clean.push(Math.round(val * 10000) / 10000);
  }
  return clean;
}

/**
 * Averages multiple 128-D descriptors, L2-normalizes the result, and rounds to 4 decimals.
 */
export function averageAndNormalizeDescriptors(samples: number[][]): number[] {
  const validSamples = samples
    .map((s) => sanitizeFaceDescriptor(s))
    .filter((s): s is number[] => s !== null);

  if (validSamples.length === 0) {
    throw new Error('Tidak ada sampel wajah valid untuk disimpan.');
  }

  const avg = new Array<number>(FACE_DESCRIPTOR_LENGTH).fill(0);
  for (const sample of validSamples) {
    for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
      avg[i] += sample[i];
    }
  }
  let normSq = 0;
  for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
    avg[i] /= validSamples.length;
    normSq += avg[i] * avg[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  return avg.map((v) => Math.round((v / norm) * 10000) / 10000);
}

function l2Normalize(vec: Float32Array | number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq) || 1;
  const out = new Array<number>(FACE_DESCRIPTOR_LENGTH);
  for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
    out[i] = Math.round((vec[i] / norm) * 10000) / 10000;
  }
  return out;
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== FACE_DESCRIPTOR_LENGTH || b.length !== FACE_DESCRIPTOR_LENGTH) {
    return Number.POSITIVE_INFINITY;
  }
  let sum = 0;
  for (let i = 0; i < FACE_DESCRIPTOR_LENGTH; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

/**
 * Converts L2 distance on normalized 128-D descriptors into an intuitive 0–100% similarity score.
 */
export function distanceToSimilarityPct(distance: number): number {
  if (!Number.isFinite(distance)) return 0;
  const clamped = Math.max(0, Math.min(1.2, distance));
  return Math.round(Math.max(0, Math.min(100, (1 - clamped / 1.0) * 100)));
}

/**
 * Finds the best matching student face profile with strict threshold and margin guard
 * against ambiguous matches when multiple faces look similar.
 */
export function findBestFaceMatch(
  descriptor: number[],
  candidates: StudentFaceProfileRecord[],
  threshold = FACE_MATCH_THRESHOLD
): FaceMatchResult | null {
  if (!candidates.length || descriptor.length !== FACE_DESCRIPTOR_LENGTH) {
    return null;
  }

  let best: StudentFaceProfileRecord | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  let secondBestDist = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    const d = euclideanDistance(descriptor, candidate.descriptor);
    if (d < bestDist) {
      secondBestDist = bestDist;
      bestDist = d;
      best = candidate;
    } else if (d < secondBestDist) {
      secondBestDist = d;
    }
  }

  if (!best || bestDist > threshold) {
    return null;
  }

  if (
    candidates.length >= 2 &&
    Number.isFinite(secondBestDist) &&
    bestDist > 0.36 &&
    secondBestDist - bestDist < FACE_MARGIN_MIN
  ) {
    return null;
  }

  return {
    profile: best,
    distance: bestDist,
    similarityPct: distanceToSimilarityPct(bestDist),
  };
}

/**
 * Detects a single primary face and returns its L2-normalized 128-D descriptor.
 */
export async function detectSingleFaceDescriptor(
  video: HTMLVideoElement,
  inputSize?: number,
  scoreThreshold = 0.55
): Promise<DetectedFaceSample | null> {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return null;
  }
  const faceapi = await loadFaceModels();
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: inputSize ?? pickAdaptiveInputSize(video),
    scoreThreshold,
  });

  const detection = await faceapi
    .detectSingleFace(video, options)
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!detection) return null;

  return {
    descriptor: l2Normalize(detection.descriptor),
    box: {
      x: detection.detection.box.x,
      y: detection.detection.box.y,
      width: detection.detection.box.width,
      height: detection.detection.box.height,
    },
    score: detection.detection.score,
  };
}

/**
 * Detects all visible faces in a video frame for real-time Admin attendance scanning.
 */
export async function detectAllFaceDescriptors(
  video: HTMLVideoElement,
  inputSize?: number,
  scoreThreshold = 0.5
): Promise<DetectedFaceSample[]> {
  if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return [];
  }
  const faceapi = await loadFaceModels();
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: inputSize ?? pickAdaptiveInputSize(video),
    scoreThreshold,
  });

  const detections = await faceapi
    .detectAllFaces(video, options)
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return detections.map((det) => ({
    descriptor: l2Normalize(det.descriptor),
    box: {
      x: det.detection.box.x,
      y: det.detection.box.y,
      width: det.detection.box.width,
      height: det.detection.box.height,
    },
    score: det.detection.score,
  }));
}

/**
 * Checks whether a face box is well-sized and centered inside the video frame
 * during student enrollment.
 */
export function checkFaceCentering(
  box: FaceBox,
  frameWidth: number,
  frameHeight: number
): FaceCenteringCheck {
  if (frameWidth <= 0 || frameHeight <= 0) {
    return { ok: false, hint: 'Menyiapkan kamera...' };
  }
  const ratioW = box.width / frameWidth;
  const ratioH = box.height / frameHeight;
  const centerX = (box.x + box.width / 2) / frameWidth;
  const centerY = (box.y + box.height / 2) / frameHeight;

  if (ratioW < 0.16 || ratioH < 0.2) {
    return { ok: false, hint: 'Dekatkan wajah ke kamera' };
  }
  if (ratioW > 0.8 || ratioH > 0.88) {
    return { ok: false, hint: 'Jauhkan sedikit wajah dari kamera' };
  }
  if (Math.abs(centerX - 0.5) > 0.24 || Math.abs(centerY - 0.48) > 0.26) {
    return { ok: false, hint: 'Posisikan wajah di tengah bingkai oval' };
  }
  return { ok: true, hint: 'Posisi pas! Tahan sebentar...' };
}

/**
 * Builds a clean, short Indonesian date/time label for enrollment timestamps.
 */
export function formatFaceEnrolledAt(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
