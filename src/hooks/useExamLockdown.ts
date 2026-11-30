import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type MouseEvent,
} from 'react';

export async function requestAppFullscreen(): Promise<boolean> {
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return true;
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (el.requestFullscreen) {
      await el.requestFullscreen();
      return true;
    }
    if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
      return true;
    }
  } catch {
    // Fullscreen API can be rejected by browser permissions or embedded iframes
  }
  return Boolean(document.fullscreenElement);
}

export async function exitAppFullscreen(): Promise<void> {
  try {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement && doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

export interface UseContentLockdownOptions {
  active: boolean;
  contextLabel?: string;
  onLockStateChange?: (locked: boolean) => void;
}

export function useContentLockdown({
  active,
  contextLabel = 'sesi belajar',
  onLockStateChange,
}: UseContentLockdownOptions) {
  const [shieldActive, setShieldActive] = useState(false);
  const [shieldReason, setShieldReason] = useState('');
  const [shieldCount, setShieldCount] = useState(0);
  const [securityBanner, setSecurityBanner] = useState<string | null>(null);
  const [fullscreenActive, setFullscreenActive] = useState<boolean>(() =>
    Boolean(
      document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element | null })
          .webkitFullscreenElement
    )
  );
  const wasFullscreenRef = useRef(false);
  const securityTimerRef = useRef<number | null>(null);

  const showSecurityWarning = useCallback((msg: string) => {
    setSecurityBanner(msg);
    if (securityTimerRef.current !== null) {
      window.clearTimeout(securityTimerRef.current);
    }
    securityTimerRef.current = window.setTimeout(() => {
      setSecurityBanner(null);
      securityTimerRef.current = null;
    }, 3600);
  }, []);

  const triggerPrivacyCurtain = useCallback((reason: string) => {
    setShieldReason(reason);
    setShieldActive(true);
    setShieldCount((c) => c + 1);
  }, []);

  const enterFullscreen = useCallback(async () => {
    const ok = await requestAppFullscreen();
    if (ok) {
      wasFullscreenRef.current = true;
      setFullscreenActive(true);
    }
    return ok;
  }, []);

  const handleResumeFromShield = useCallback(async () => {
    await enterFullscreen();
    setShieldActive(false);
  }, [enterFullscreen]);

  const resetShieldState = useCallback(() => {
    setShieldActive(false);
    setShieldReason('');
    setShieldCount(0);
    setSecurityBanner(null);
    wasFullscreenRef.current = false;
  }, []);

  useEffect(() => {
    onLockStateChange?.(active);
    if (active) {
      document.body.classList.add('exam-lock-active');
    } else {
      document.body.classList.remove('exam-lock-active');
    }
    return () => {
      onLockStateChange?.(false);
      document.body.classList.remove('exam-lock-active');
    };
  }, [active, onLockStateChange]);

  useEffect(() => {
    const syncFullscreenFlag = () => {
      const doc = document as Document & {
        webkitFullscreenElement?: Element | null;
      };
      const fs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setFullscreenActive(fs);
      return fs;
    };

    if (!active) {
      setShieldActive(false);
      syncFullscreenFlag();
      return;
    }

    if (syncFullscreenFlag()) {
      wasFullscreenRef.current = true;
    }

    try {
      window.history.pushState(
        { pjokExamLock: true },
        '',
        window.location.href
      );
    } catch {
      // Ignore restricted history API errors
    }

    const handlePopState = () => {
      try {
        window.history.pushState(
          { pjokExamLock: true },
          '',
          window.location.href
        );
      } catch {
        // Ignore
      }
      showSecurityWarning(
        `Tidak dapat keluar atau kembali sebelum menyelesaikan ${contextLabel}.`
      );
      triggerPrivacyCurtain(
        `Percobaan keluar dari halaman ${contextLabel} terdeteksi. Selesaikan terlebih dahulu untuk keluar dari mode Full Screen.`
      );
    };

    const handleFullscreenChange = () => {
      const isNowFull = syncFullscreenFlag();
      if (isNowFull) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current) {
        triggerPrivacyCurtain(
          `Anda keluar dari mode Layar Penuh (Full Screen) sebelum ${contextLabel} selesai. Klik tombol di bawah untuk kembali ke Layar Penuh.`
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerPrivacyCurtain(
          `Perpindahan tab atau jendela terdeteksi. Konten ${contextLabel} disembunyikan untuk menjaga kerahasiaan.`
        );
      }
    };

    const handleWindowBlur = () => {
      triggerPrivacyCurtain(
        `Fokus layar berpindah keluar atau alat tangkap layar dibuka. Konten ${contextLabel} dikunci sementara.`
      );
    };

    let baselineArea = Math.max(1, window.innerWidth * window.innerHeight);

    const handleViewportResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const currentArea = Math.max(1, w * h);
      if (currentArea < baselineArea * 0.65) {
        triggerPrivacyCurtain(
          `Mode Split Screen atau jendela mengambang (Floating Window) pada HP/Tablet terdeteksi. Kembalikan tampilan ke Full Screen untuk melanjutkan ${contextLabel}.`
        );
      } else if (currentArea > baselineArea) {
        baselineArea = currentArea;
      }
    };

    const handleMobileInterrupt = () => {
      triggerPrivacyCurtain(
        `Aplikasi berpindah ke latar belakang, bilah notifikasi/pusat kontrol dibuka, atau tangkapan layar sistem terdeteksi. Konten ${contextLabel} dikunci otomatis.`
      );
    };

    const handleTouchGuard = (e: TouchEvent) => {
      if (e.touches && e.touches.length >= 3) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        triggerPrivacyCurtain(
          'Gestur 3 jari / tangkapan layar HP & Tablet terdeteksi dan diblokir.'
        );
        showSecurityWarning(
          `Gestur screenshot multi-jari diblokir selama ${contextLabel} aktif.`
        );
      } else if (e.touches && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        showSecurityWarning(
          `Zoom atau gestur dua jari dinonaktifkan selama ${contextLabel}.`
        );
      }
    };

    const handleGestureBlock = (e: Event) => {
      if (e.cancelable) e.preventDefault();
    };

    const handleSelectionWipe = () => {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        sel.removeAllRanges();
        showSecurityWarning(
          `Menyeleksi atau menyalin teks tidak diizinkan selama ${contextLabel}.`
        );
      }
    };

    const handleKeyGuard = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const legacyKeyCode = (e as KeyboardEvent & { keyCode?: number }).keyCode;

      if (
        e.key === 'PrintScreen' ||
        e.code === 'PrintScreen' ||
        key === 'snapshot' ||
        key === 'screencapture' ||
        legacyKeyCode === 44
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          void navigator.clipboard.writeText('').catch(() => {});
        }
        triggerPrivacyCurtain(
          `Tangkapan layar (PrintScreen / Snapshot) diblokir selama ${contextLabel} berlangsung.`
        );
        showSecurityWarning(
          'PrintScreen diblokir — konten tidak dapat di-screen capture.'
        );
        return;
      }

      if (
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        (key === '3' ||
          key === '4' ||
          key === '5' ||
          key === '6' ||
          key === 's')
      ) {
        e.preventDefault();
        e.stopPropagation();
        triggerPrivacyCurtain(
          'Kombinasi tangkapan layar sistem terdeteksi dan diblokir.'
        );
        showSecurityWarning(
          `Shortcut screen capture diblokir selama ${contextLabel} aktif.`
        );
        return;
      }

      if (
        e.key === 'Escape' ||
        e.key === 'F11' ||
        (ctrlOrMeta &&
          (key === 'w' ||
            key === 't' ||
            key === 'n' ||
            key === 'l' ||
            key === 'tab')) ||
        (e.altKey && (key === 'tab' || key === 'f4'))
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityWarning(
          `Navigasi tab, penutupan halaman, dan keluar layar penuh dikunci sampai ${contextLabel} selesai.`
        );
        return;
      }

      if (
        e.key === 'F12' ||
        (ctrlOrMeta &&
          e.shiftKey &&
          (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
        (ctrlOrMeta && key === 'u')
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityWarning(
          `Inspeksi elemen / source halaman dinonaktifkan selama ${contextLabel}.`
        );
        return;
      }

      if (
        ctrlOrMeta &&
        (key === 'c' ||
          key === 'x' ||
          key === 'v' ||
          key === 'a' ||
          key === 's' ||
          key === 'p')
      ) {
        e.preventDefault();
        e.stopPropagation();
        showSecurityWarning(
          key === 'p'
            ? `Pencetakan / Print diblokir selama ${contextLabel}.`
            : `Copy / Cut / Paste & Select All diblokir selama ${contextLabel}.`
        );
      }
    };

    const handleBeforePrint = (ev: Event) => {
      ev.preventDefault();
      triggerPrivacyCurtain(
        `Pencetakan halaman (Print / Save PDF) diblokir selama ${contextLabel} berlangsung.`
      );
    };

    const handleDocumentCopy = (ev: globalThis.ClipboardEvent) => {
      ev.preventDefault();
      showSecurityWarning('Menyalin teks konten tidak diizinkan.');
    };

    const handleDocumentSelectStart = (ev: Event) => {
      ev.preventDefault();
    };

    const handleDocumentContextMenu = (ev: Event) => {
      ev.preventDefault();
      showSecurityWarning(
        `Klik kanan & tekan-tahan teks dinonaktifkan selama ${contextLabel}.`
      );
    };

    const handleDocumentDragStart = (ev: Event) => {
      ev.preventDefault();
    };

    const handleBeforeUnload = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = '';
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('freeze', handleMobileInterrupt);
    window.addEventListener('pagehide', handleMobileInterrupt);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleKeyGuard, true);
    window.addEventListener('keyup', handleKeyGuard, true);
    window.addEventListener('beforeprint', handleBeforePrint);
    document.addEventListener('touchstart', handleTouchGuard, {
      capture: true,
      passive: false,
    });
    document.addEventListener('touchmove', handleTouchGuard, {
      capture: true,
      passive: false,
    });
    document.addEventListener('gesturestart', handleGestureBlock, {
      capture: true,
      passive: false,
    });
    document.addEventListener('gesturechange', handleGestureBlock, {
      capture: true,
      passive: false,
    });
    document.addEventListener('selectionchange', handleSelectionWipe);
    document.addEventListener('copy', handleDocumentCopy, true);
    document.addEventListener('cut', handleDocumentCopy, true);
    document.addEventListener('paste', handleDocumentCopy, true);
    document.addEventListener('selectstart', handleDocumentSelectStart, true);
    document.addEventListener('contextmenu', handleDocumentContextMenu, true);
    document.addEventListener('dragstart', handleDocumentDragStart, true);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener(
        'webkitfullscreenchange',
        handleFullscreenChange
      );
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('freeze', handleMobileInterrupt);
      window.removeEventListener('pagehide', handleMobileInterrupt);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('resize', handleViewportResize);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleKeyGuard, true);
      window.removeEventListener('keyup', handleKeyGuard, true);
      window.removeEventListener('beforeprint', handleBeforePrint);
      document.removeEventListener('touchstart', handleTouchGuard, true);
      document.removeEventListener('touchmove', handleTouchGuard, true);
      document.removeEventListener('gesturestart', handleGestureBlock, true);
      document.removeEventListener('gesturechange', handleGestureBlock, true);
      document.removeEventListener('selectionchange', handleSelectionWipe);
      document.removeEventListener('copy', handleDocumentCopy, true);
      document.removeEventListener('cut', handleDocumentCopy, true);
      document.removeEventListener('paste', handleDocumentCopy, true);
      document.removeEventListener(
        'selectstart',
        handleDocumentSelectStart,
        true
      );
      document.removeEventListener(
        'contextmenu',
        handleDocumentContextMenu,
        true
      );
      document.removeEventListener('dragstart', handleDocumentDragStart, true);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (securityTimerRef.current !== null) {
        window.clearTimeout(securityTimerRef.current);
      }
    };
  }, [active, contextLabel, showSecurityWarning, triggerPrivacyCurtain]);

  const blockClipboardEvent = useCallback(
    (e: ClipboardEvent<HTMLElement>) => {
      e.preventDefault();
      showSecurityWarning(
        `Copy, Cut, dan Paste diblokir selama ${contextLabel}.`
      );
    },
    [contextLabel, showSecurityWarning]
  );

  const blockContextEvent = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      e.preventDefault();
      showSecurityWarning('Klik kanan dinonaktifkan pada konten terproteksi.');
    },
    [showSecurityWarning]
  );

  const blockDragEvent = useCallback((e: DragEvent<HTMLElement>) => {
    e.preventDefault();
  }, []);

  return {
    shieldActive,
    shieldReason,
    shieldCount,
    securityBanner,
    fullscreenActive,
    enterFullscreen,
    handleResumeFromShield,
    resetShieldState,
    showSecurityWarning,
    blockClipboardEvent,
    blockContextEvent,
    blockDragEvent,
  };
}
