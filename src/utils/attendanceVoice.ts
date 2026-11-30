import { AttendanceStatus } from '../types';

let sharedAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
};

export const unlockAttendanceAudio = (): void => {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  } catch {
    // Abaikan jika browser membatasi akses audio
  }
};

export const formatAttendanceStatusSpeech = (status: AttendanceStatus | string): string => {
  switch (status) {
    case 'Hadir':
      return 'hadir';
    case 'Terlambat':
      return 'terlambat';
    case 'Izin':
      return 'izin dispen';
    case 'Sakit':
      return 'sakit';
    case 'Alpa':
      return 'alpa';
    default:
      return String(status || 'hadir').toLowerCase();
  }
};

const playToneSequence = (notes: Array<{ freq: number; duration: number; delay: number; type?: OscillatorType }>) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const baseTime = ctx.currentTime + 0.01;
    notes.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type ?? 'sine';
      osc.frequency.setValueAtTime(note.freq, baseTime + note.delay);
      gain.gain.setValueAtTime(0.001, baseTime + note.delay);
      gain.gain.exponentialRampToValueAtTime(0.14, baseTime + note.delay + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, baseTime + note.delay + note.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(baseTime + note.delay);
      osc.stop(baseTime + note.delay + note.duration + 0.02);
    });
  } catch {
    // Abaikan jika audio context gagal
  }
};

export const playAttendanceChime = (
  variant: 'success' | 'neutral' | 'warning' | 'error' = 'success'
): void => {
  if (variant === 'error') {
    playToneSequence([
      { freq: 340, duration: 0.11, delay: 0, type: 'triangle' },
      { freq: 260, duration: 0.16, delay: 0.12, type: 'triangle' },
    ]);
    return;
  }
  if (variant === 'warning') {
    playToneSequence([
      { freq: 523.25, duration: 0.09, delay: 0, type: 'triangle' },
      { freq: 523.25, duration: 0.14, delay: 0.11, type: 'triangle' },
    ]);
    return;
  }
  if (variant === 'neutral') {
    playToneSequence([
      { freq: 587.33, duration: 0.1, delay: 0, type: 'sine' },
      { freq: 783.99, duration: 0.15, delay: 0.09, type: 'sine' },
    ]);
    return;
  }
  playToneSequence([
    { freq: 659.25, duration: 0.09, delay: 0, type: 'sine' },
    { freq: 987.77, duration: 0.17, delay: 0.08, type: 'sine' },
  ]);
};

const pickIndonesianVoice = (): SpeechSynthesisVoice | null => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang.toLowerCase() === 'id-id') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('id')) ||
    null
  );
};

const speakPhrases = (phrases: string[], interruptCurrent = true): void => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const cleaned = phrases.map((p) => p.trim()).filter(Boolean);
  if (!cleaned.length) return;

  try {
    if (interruptCurrent) {
      window.speechSynthesis.cancel();
    }
    const voice = pickIndonesianVoice();
    cleaned.forEach((text) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      if (voice) {
        utterance.voice = voice;
      }
      window.speechSynthesis.speak(utterance);
    });
  } catch {
    // Abaikan jika SpeechSynthesis diblokir browser
  }
};

export const announceAttendanceStudent = ({
  name,
  status,
  enabled = true,
}: {
  name: string;
  status: AttendanceStatus | string;
  enabled?: boolean;
}): void => {
  if (!enabled) return;
  const statusSpeech = formatAttendanceStatusSpeech(status);
  const variant =
    status === 'Alpa' ? 'error' : status === 'Izin' || status === 'Sakit' ? 'neutral' : 'success';
  playAttendanceChime(variant);
  const cleanName = name.trim();
  if (!cleanName) return;
  speakPhrases([`${cleanName}, ${statusSpeech}`], true);
};

export const announceAttendanceAlreadyAttended = (
  name: string,
  enabled = true
): void => {
  if (!enabled) return;
  playAttendanceChime('warning');
  const cleanName = name.trim();
  if (!cleanName) {
    speakPhrases(['Peserta sudah absen'], true);
    return;
  }
  speakPhrases([`${cleanName} sudah absen`], true);
};

export const announceAttendanceBatch = (
  items: Array<{ name: string; status: AttendanceStatus | string }>,
  enabled = true
): void => {
  if (!enabled || !items.length) return;
  const validItems = items
    .map((item) => ({
      name: item.name.trim(),
      statusSpeech: formatAttendanceStatusSpeech(item.status),
    }))
    .filter((item) => item.name.length > 0);

  if (!validItems.length) return;

  const hasAlpaOnly = items.every((item) => item.status === 'Alpa');
  playAttendanceChime(hasAlpaOnly ? 'neutral' : 'success');

  const phrases = validItems.map((item) => `${item.name}, ${item.statusSpeech}`);
  speakPhrases(phrases, true);
};

export const announceAttendanceError = (
  message = 'Kartu belum terdaftar',
  enabled = true
): void => {
  if (!enabled) return;
  playAttendanceChime('error');
  speakPhrases([message], true);
};
