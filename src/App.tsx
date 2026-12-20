import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Gift, Lock, Maximize2, Music, RotateCcw } from 'lucide-react';
import ConfettiCanvas from './components/ConfettiCanvas';

const Scene3D = lazy(() => import('./components/Scene3D'));
import {
  calculateLockProgress,
  classifyBlockedLockKey,
  formatTime,
  getLockMessageForReason,
  getRemainingLockSeconds,
  isEdgeSwipeStart,
  isHorizontalEdgeSwipe,
  LOCK_DURATION_SECONDS,
  LOCK_STATE_KEY,
  shouldReassertFullVolume,
  shouldSuppressMouseButton,
  type PersistedLockState,
} from './utils/lockGuard';

const LOCK_GUARD_HASH = '#playing';

function readPersistedLockState(): PersistedLockState | null {
  try {
    const raw = window.localStorage.getItem(LOCK_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedLockState>;
    if (
      parsed &&
      typeof parsed.lockUntilMs === 'number' &&
      Number.isFinite(parsed.lockUntilMs) &&
      getRemainingLockSeconds(parsed.lockUntilMs) > 0
    ) {
      return {
        lockUntilMs: parsed.lockUntilMs,
        audioTime:
          typeof parsed.audioTime === 'number' && Number.isFinite(parsed.audioTime) && parsed.audioTime > 0
            ? parsed.audioTime
            : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writePersistedLockState(state: PersistedLockState | null): void {
  try {
    if (!state) {
      window.localStorage.removeItem(LOCK_STATE_KEY);
    } else {
      window.localStorage.setItem(LOCK_STATE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type KeyboardLockNav = Navigator & {
  keyboard?: {
    lock?: (keyCodes?: string[]) => Promise<void>;
    unlock?: () => void;
  };
};

function isInFullscreen(): boolean {
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

function getLockedUrl(): string {
  return `${window.location.pathname}${window.location.search}#playing`;
}

function pushUserActivatedLockEntry(lockedUrl: string): void {
  try {
    window.history.pushState({ giftLock: true, ts: Date.now() }, '', lockedUrl);
  } catch {
    // Ignore restricted history API contexts
  }
}

function seedHistoryGuardStack(lockedUrl: string): void {
  try {
    // Keep the seed minimal (base + 1 guard entry) so Chrome's Back Button
    // History Manipulation Intervention does not skip our guard on Back press.
    if (window.location.hash !== '#playing') {
      window.history.replaceState({ giftBase: true }, '', lockedUrl);
    }
    window.history.pushState({ giftLock: true, ts: Date.now() }, '', lockedUrl);
  } catch {
    // Ignore restricted history API contexts
  }
}

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lockActiveRef = useRef(false);
  const lockUntilRef = useRef<number | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const restoreAttemptedRef = useRef(false);
  const historySeededRef = useRef(false);
  const lastGestureArmRef = useRef(0);

  const [persistedInit] = useState<PersistedLockState | null>(() => readPersistedLockState());
  const [hasOpened, setHasOpened] = useState(() => Boolean(persistedInit));
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    persistedInit ? getRemainingLockSeconds(persistedInit.lockUntilMs) : 0,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [needsTapToResume, setNeedsTapToResume] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [burstKey, setBurstKey] = useState(() => (persistedInit ? 1 : 0));
  const [showShockwave, setShowShockwave] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [lockShakeKey, setLockShakeKey] = useState(0);

  const isLocked = remainingSeconds > 0;
  lockActiveRef.current = isLocked;
  if (isLocked && lockUntilRef.current === null) {
    lockUntilRef.current = persistedInit?.lockUntilMs ?? Date.now() + remainingSeconds * 1000;
  }

  const progress = calculateLockProgress(remainingSeconds, LOCK_DURATION_SECONDS);

  const triggerLockFeedback = useCallback((message: string) => {
    setStatusMessage(message);
    setLockShakeKey((k) => k + 1);
  }, []);

  const requestWakeLock = useCallback(() => {
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
      };
    };
    if (nav.wakeLock?.request) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLockRef.current = sentinel;
        })
        .catch(() => {
          // Wake lock may be unsupported or declined
        });
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const lockEscapeKey = useCallback(() => {
    const nav = navigator as KeyboardLockNav;
    if (nav.keyboard?.lock) {
      nav.keyboard.lock(['Escape']).catch(() => {
        // Keyboard Lock API is only supported in Chromium fullscreen contexts
      });
    }
  }, []);

  const unlockEscapeKey = useCallback(() => {
    const nav = navigator as KeyboardLockNav;
    try {
      nav.keyboard?.unlock?.();
    } catch {
      // Ignore unsupported unlock
    }
  }, []);

  const enterFullscreen = useCallback(() => {
    const el = document.documentElement as FullscreenEl;
    if (isInFullscreen()) {
      lockEscapeKey();
      return;
    }

    const onSuccess = () => {
      setIsFullscreen(true);
      lockEscapeKey();
    };

    try {
      if (typeof el.requestFullscreen === 'function') {
        el.requestFullscreen({ navigationUI: 'hide' })
          .then(onSuccess)
          .catch(() => {
            el.requestFullscreen()
              .then(onSuccess)
              .catch(() => {
                // Browser or preview iframe may block fullscreen
              });
          });
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        const res = el.webkitRequestFullscreen();
        if (res && typeof res.then === 'function') {
          res.then(onSuccess).catch(() => {});
        } else {
          onSuccess();
        }
      }
    } catch {
      // Ignore fullscreen rejection in restricted webviews
    }
  }, [lockEscapeKey]);

  const enforceFullVolume = useCallback((audioEl?: HTMLAudioElement | null) => {
    const audio = audioEl ?? audioRef.current;
    if (!audio) return;
    if (shouldReassertFullVolume(audio.volume, audio.muted)) {
      audio.muted = false;
      audio.defaultMuted = false;
      try {
        audio.volume = 1;
      } catch {
        // Ignore read-only volume restrictions (e.g. iOS Safari hardware-controlled audio)
      }
    }
  }, []);

  const attemptResumeAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !lockActiveRef.current) return;
    enforceFullVolume(audio);
    try {
      const p = audio.play();
      if (p !== undefined) {
        p.then(() => {
          enforceFullVolume(audio);
          setIsPlaying(true);
          setNeedsTapToResume(false);
        }).catch(() => {
          // Silently wait for ready/next touch event instead of prompting with a Play button
          setNeedsTapToResume(true);
        });
      }
    } catch {
      setNeedsTapToResume(true);
    }
  }, [enforceFullVolume]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = isInFullscreen();
      setIsFullscreen(active);
      if (active && lockActiveRef.current) {
        lockEscapeKey();
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, [lockEscapeKey]);

  // Restore 1-minute lock & looping audio if user refreshed mid-minute
  useEffect(() => {
    if (restoreAttemptedRef.current) return;
    restoreAttemptedRef.current = true;
    if (!persistedInit) return;

    const secs = getRemainingLockSeconds(persistedInit.lockUntilMs);
    if (secs <= 0) {
      writePersistedLockState(null);
      return;
    }

    lockUntilRef.current = persistedInit.lockUntilMs;
    if (!historySeededRef.current) {
      historySeededRef.current = true;
      seedHistoryGuardStack(getLockedUrl());
    }
    setHasOpened(true);
    setRemainingSeconds(secs);
    setStatusMessage(`Sound restored — ${formatTime(secs)} remaining`);

    const audio = audioRef.current;
    if (audio) {
      if (persistedInit.audioTime > 0 && Number.isFinite(audio.duration) && persistedInit.audioTime < audio.duration) {
        audio.currentTime = persistedInit.audioTime;
      }
      attemptResumeAudio();
    }
  }, [attemptResumeAudio, persistedInit]);

  // Wall-clock 1-minute countdown so background throttling cannot cheat the timer
  useEffect(() => {
    if (!isLocked) return;

    const tick = () => {
      const targetMs = lockUntilRef.current;
      const next = getRemainingLockSeconds(targetMs, Date.now());
      setRemainingSeconds(next);

      const audio = audioRef.current;
      if (next > 0 && targetMs !== null) {
        writePersistedLockState({
          lockUntilMs: targetMs,
          audioTime: audio ? audio.currentTime : 0,
        });
      } else {
        lockUntilRef.current = null;
        writePersistedLockState(null);
      }
    };

    const interval = window.setInterval(tick, 400);
    return () => window.clearInterval(interval);
  }, [isLocked]);

  // Eagerly preload MP3 and pin in-page volume to 100% on mount for instant mobile playback
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    enforceFullVolume(audio);
    if (audio.readyState === 0) {
      audio.load();
    }
  }, [enforceFullVolume]);

  // Toggle data-gift-locked on <html> so mobile pull-to-refresh and bounce overscroll are blocked
  useEffect(() => {
    if (isLocked) {
      document.documentElement.setAttribute('data-gift-locked', 'true');
    } else {
      document.documentElement.removeAttribute('data-gift-locked');
    }
    return () => {
      document.documentElement.removeAttribute('data-gift-locked');
    };
  }, [isLocked]);

  // Configure Media Session metadata & lock controls so browsers/mobile OS keep playback alive in the background
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;

    if (isLocked) {
      if (typeof MediaMetadata !== 'undefined') {
        try {
          ms.metadata = new MediaMetadata({
            title: 'A Special Surprise',
            artist: 'shashitech',
            album: 'December Gift',
            artwork: [
              {
                src: `${window.location.origin}/og-december-gift.jpg`,
                sizes: '1200x630',
                type: 'image/jpeg',
              },
            ],
          });
        } catch {
          // Ignore unsupported metadata fields
        }
      }
      try {
        ms.playbackState = 'playing';
      } catch {
        // Ignore read-only playbackState
      }
    } else {
      try {
        ms.playbackState = 'none';
      } catch {
        // Ignore read-only playbackState
      }
    }

    if (typeof ms.setActionHandler !== 'function') return;

    const blockedActions: MediaSessionAction[] = [
      'pause',
      'stop',
      'seekforward',
      'seekbackward',
      'seekto',
      'nexttrack',
      'previoustrack',
    ];

    if (isLocked) {
      try {
        ms.setActionHandler('play', () => {
          if (lockActiveRef.current) attemptResumeAudio();
        });
      } catch {
        // Ignore unsupported actions
      }
      for (const action of blockedActions) {
        try {
          ms.setActionHandler(action, () => {
            if (!lockActiveRef.current) return;
            const secs = getRemainingLockSeconds(lockUntilRef.current, Date.now());
            triggerLockFeedback(getLockMessageForReason('media', secs));
            attemptResumeAudio();
          });
        } catch {
          // Ignore unsupported actions
        }
      }
    } else {
      try {
        ms.setActionHandler('play', null);
      } catch {
        // Ignore unsupported actions
      }
      for (const action of blockedActions) {
        try {
          ms.setActionHandler(action, null);
        } catch {
          // Ignore unsupported actions
        }
      }
    }
  }, [attemptResumeAudio, isLocked, triggerLockFeedback]);

  // Hardened Back-Navigation, Refresh, Mouse Button, Edge Swipe & Context Guard
  useEffect(() => {
    if (!isLocked) return;

    const lockedUrl = getLockedUrl();
    if (!historySeededRef.current) {
      historySeededRef.current = true;
      seedHistoryGuardStack(lockedUrl);
    }

    const enforceLockState = (customMessage?: string) => {
      if (!lockActiveRef.current) return;
      pushUserActivatedLockEntry(lockedUrl);
      const secs = getRemainingLockSeconds(lockUntilRef.current, Date.now());
      triggerLockFeedback(customMessage ?? getLockMessageForReason('back', secs));
    };

    const handlePopState = () => enforceLockState();
    const handleHashChange = () => {
      if (lockActiveRef.current && window.location.hash !== LOCK_GUARD_HASH) {
        enforceLockState();
      }
    };
    const handlePageShow = () => {
      if (lockActiveRef.current) {
        enforceLockState();
        attemptResumeAudio();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (!lockActiveRef.current) return;
      const isEditableTarget =
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target instanceof HTMLElement && event.target.isContentEditable);

      const reason = classifyBlockedLockKey({
        key: event.key,
        altKey: event.altKey,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        isEditableTarget,
      });

      if (reason !== null) {
        event.preventDefault();
        event.stopPropagation();
        const secs = getRemainingLockSeconds(lockUntilRef.current, Date.now());
        triggerLockFeedback(getLockMessageForReason(reason, secs));
      }
    };

    const handleMouseButton = (event: MouseEvent) => {
      if (!lockActiveRef.current) return;
      if (shouldSuppressMouseButton(event.button)) {
        event.preventDefault();
        event.stopPropagation();
        enforceLockState();
      }
    };

    const handleContextMenu = (event: MouseEvent) => {
      if (!lockActiveRef.current) return;
      event.preventDefault();
      const secs = getRemainingLockSeconds(lockUntilRef.current, Date.now());
      triggerLockFeedback(getLockMessageForReason('back', secs));
    };

    const edgeTouchStart = { x: null as number | null, y: null as number | null };
    const handleTouchStart = (event: TouchEvent) => {
      if (!lockActiveRef.current || event.touches.length === 0) return;
      const touch = event.touches[0];
      if (isEdgeSwipeStart(touch.clientX, window.innerWidth)) {
        edgeTouchStart.x = touch.clientX;
        edgeTouchStart.y = touch.clientY;
      } else {
        edgeTouchStart.x = null;
        edgeTouchStart.y = null;
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (
        !lockActiveRef.current ||
        edgeTouchStart.x === null ||
        edgeTouchStart.y === null ||
        event.touches.length === 0
      ) {
        return;
      }
      const touch = event.touches[0];
      if (isHorizontalEdgeSwipe(edgeTouchStart.x, edgeTouchStart.y, touch.clientX, touch.clientY)) {
        event.preventDefault();
        const secs = getRemainingLockSeconds(lockUntilRef.current, Date.now());
        triggerLockFeedback(getLockMessageForReason('back', secs));
      }
    };

    const handleTouchEnd = () => {
      edgeTouchStart.x = null;
      edgeTouchStart.y = null;
    };

    const persistAudioSnapshot = () => {
      if (lockUntilRef.current !== null) {
        writePersistedLockState({
          lockUntilMs: lockUntilRef.current,
          audioTime: audioRef.current ? audioRef.current.currentTime : 0,
        });
      }
    };

    const handleVisibilityChange = () => {
      if (!lockActiveRef.current) return;
      persistAudioSnapshot();
      if (document.visibilityState === 'visible') {
        requestWakeLock();
      }
      // Keep audio alive both when returning AND when switching tabs/minimizing
      enforceFullVolume();
      const audio = audioRef.current;
      if (audio && audio.paused) {
        attemptResumeAudio();
      }
    };

    const handleWindowBlur = () => {
      if (!lockActiveRef.current) return;
      persistAudioSnapshot();
      enforceFullVolume();
      const audio = audioRef.current;
      if (audio && audio.paused) {
        attemptResumeAudio();
      }
    };

    const handlePageHide = () => {
      if (!lockActiveRef.current) return;
      persistAudioSnapshot();
      enforceFullVolume();
    };

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!lockActiveRef.current) return;
      persistAudioSnapshot();
      enforceFullVolume();
      event.preventDefault();
      event.returnValue = '';
    };

    const resumeAudioOnGesture = () => {
      if (!lockActiveRef.current) return;
      enforceFullVolume();
      const audio = audioRef.current;
      if (audio && audio.paused) {
        attemptResumeAudio();
      }
    };

    const armLockOnClick = () => {
      if (!lockActiveRef.current) return;
      resumeAudioOnGesture();
      const now = Date.now();
      if (now - lastGestureArmRef.current > 1000) {
        lastGestureArmRef.current = now;
        pushUserActivatedLockEntry(lockedUrl);
        if (!isInFullscreen()) {
          enterFullscreen();
        }
      }
    };

    // Gentle 350ms watchdog keeps volume pinned to 100% and auto-resumes silently if interrupted
    const watchdogInterval = window.setInterval(() => {
      if (!lockActiveRef.current) return;
      const audio = audioRef.current;
      if (!audio) return;
      enforceFullVolume(audio);
      if (audio.paused) {
        audio
          .play()
          .then(() => {
            setIsPlaying(true);
            setNeedsTapToResume(false);
          })
          .catch(() => {});
      }
    }, 350);

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', resumeAudioOnGesture);
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('mousedown', handleMouseButton, { capture: true });
    window.addEventListener('mouseup', handleMouseButton, { capture: true });
    window.addEventListener('auxclick', handleMouseButton, { capture: true });
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchstart', resumeAudioOnGesture, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('touchend', handleTouchEnd, { passive: true });
    document.addEventListener('touchend', armLockOnClick, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('pointerdown', resumeAudioOnGesture, { passive: true });
    document.addEventListener('click', armLockOnClick, { passive: true });

    return () => {
      window.clearInterval(watchdogInterval);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', resumeAudioOnGesture);
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('mousedown', handleMouseButton, { capture: true });
      window.removeEventListener('mouseup', handleMouseButton, { capture: true });
      window.removeEventListener('auxclick', handleMouseButton, { capture: true });
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('touchstart', handleTouchStart);
      document.removeEventListener('touchstart', resumeAudioOnGesture);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('touchend', handleTouchEnd);
      document.removeEventListener('touchend', armLockOnClick);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('pointerdown', resumeAudioOnGesture);
      document.removeEventListener('click', armLockOnClick);
    };
  }, [attemptResumeAudio, enforceFullVolume, enterFullscreen, isLocked, requestWakeLock, triggerLockFeedback]);

  // Stop the looping sound & unlock cleanly when the full 1-minute countdown reaches 0:00
  useEffect(() => {
    if (hasOpened && remainingSeconds === 0) {
      releaseWakeLock();
      lockUntilRef.current = null;
      writePersistedLockState(null);

      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }

      if (window.location.hash === '#playing') {
        try {
          window.history.replaceState(
            null,
            '',
            `${window.location.pathname}${window.location.search}`,
          );
        } catch {
          // Ignore restricted history API contexts
        }
      }

      setIsPlaying(false);
      setNeedsTapToResume(false);
      historySeededRef.current = false;
      unlockEscapeKey();
      setStatusMessage('1 minute complete — you can go back now');
      const doc = document as FullscreenDoc;
      if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
        doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        Promise.resolve(doc.webkitExitFullscreen()).catch(() => {});
      }
    }
  }, [hasOpened, releaseWakeLock, remainingSeconds, unlockEscapeKey]);

  const openGift = useCallback(() => {
    if (isLocked) {
      attemptResumeAudio();
      return;
    }

    // 1. Play audio IMMEDIATELY & synchronously FIRST inside the click gesture
    //    so iOS Safari, iPadOS, and Android Chrome never reject autoplay.
    const audio = audioRef.current;
    if (audio) {
      enforceFullVolume(audio);
      if (audio.readyState >= 1 && audio.currentTime > 0.05) {
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore seek errors on streaming/unloaded media
        }
      }
      try {
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              enforceFullVolume(audio);
              setIsPlaying(true);
              setNeedsTapToResume(false);
              setStatusMessage('Volume locked at 100% · playing for 1 minute');
            })
            .catch(() => {
              setNeedsTapToResume(true);
              setStatusMessage('Playing for 1 minute · back is locked');
            });
        } else {
          setIsPlaying(true);
          setNeedsTapToResume(false);
          setStatusMessage('Volume locked at 100% · playing for 1 minute');
        }
      } catch {
        setNeedsTapToResume(true);
        setStatusMessage('Playing for 1 minute · back is locked');
      }
    }

    // 2. Request fullscreen, arm user-activated history guard, wake lock & visual reveal
    enterFullscreen();

    const lockedUrl = getLockedUrl();
    historySeededRef.current = true;
    seedHistoryGuardStack(lockedUrl);

    const lockUntil = Date.now() + LOCK_DURATION_SECONDS * 1000;
    lockUntilRef.current = lockUntil;
    lockActiveRef.current = true;
    writePersistedLockState({ lockUntilMs: lockUntil, audioTime: 0 });
    requestWakeLock();

    setHasOpened(true);
    setRemainingSeconds(LOCK_DURATION_SECONDS);
    setIsPlaying(true);
    setNeedsTapToResume(false);
    setBurstKey((prev) => prev + 1);
    setShowShockwave(true);
    setIsShaking(true);

    window.setTimeout(() => setIsShaking(false), 600);
    window.setTimeout(() => setShowShockwave(false), 1150);
  }, [attemptResumeAudio, enforceFullVolume, enterFullscreen, isLocked, requestWakeLock]);

  const closePreview = useCallback(() => {
    if (isLocked) return;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setHasOpened(false);
    setStatusMessage('');
  }, [isLocked]);

  return (
    <div
      data-opened={hasOpened ? 'true' : 'false'}
      data-lock-state={isLocked ? 'locked' : 'unlocked'}
      data-playing={isPlaying ? 'true' : 'false'}
      className={`relative w-full overflow-x-clip ${
        hasOpened && isLocked
          ? 'fixed inset-0 z-40 flex flex-col overflow-y-auto pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] overscroll-x-none touch-pan-y select-none'
          : 'flex min-h-dvh flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] touch-pan-y'
      } ${isShaking ? 'animate-reveal-shake' : ''}`}
    >
      {/* Interactive Full-Viewport 3D Winter Diorama (lazy-loaded for instant first paint) */}
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_50%_38%,#1d3666_0%,#0c1a36_48%,#050a16_100%)]"
          >
            <div className="absolute left-1/2 top-[44%] h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(232,197,107,0.22)_0%,rgba(224,79,118,0.1)_45%,transparent_72%)]" />
          </div>
        }
      >
        <Scene3D
          isOpened={hasOpened}
          isPlaying={isPlaying}
          burstKey={burstKey}
          onGiftClick={openGift}
        />
      </Suspense>

      {/* Crisp 2D Confetti & Radial Sparks Overlay */}
      <ConfettiCanvas burstKey={burstKey} continuousPulse={isPlaying} />

      {/* Double Shockwave Ring Explosion on Reveal */}
      {showShockwave && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-[44%] z-30 h-[220px] w-[220px] rounded-full border-4 border-champagne/85 animate-shockwave"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-[44%] z-30 h-[180px] w-[180px] rounded-full border-2 border-velvet-rose/80 animate-shockwave-delayed"
          />
        </>
      )}

      {/* Subtle edge scrims so editorial typography reads crisply over the 3D scene */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-10 h-44 bg-gradient-to-b from-[#050a16]/82 via-[#050a16]/32 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-48 bg-gradient-to-t from-[#050a16]/90 via-[#050a16]/35 to-transparent"
      />

      {!hasOpened ? (
        /* ENTRANCE: Unobstructed 3D luxury gift diorama floating center-stage */
        <main className="pointer-events-none relative z-20 flex min-h-dvh w-full flex-col items-center justify-between px-5 pt-7 pb-6 text-center sm:pt-9 sm:pb-8">
          <div className="animate-title-in max-w-[580px]">
            <p className="mb-1.5 font-serif-body text-[0.88rem] tracking-[0.26em] text-champagne drop-shadow-[0_2px_10px_rgba(4,9,20,0.95)]">
              A Special Surprise
            </p>
            <h1 className="font-display text-[clamp(2rem,5.5vw,3.15rem)] leading-[1.1] font-bold text-frost drop-shadow-[0_6px_24px_rgba(4,9,20,0.92)] [text-wrap:balance]">
              A gift is waiting
              <span className="mt-0.5 block font-script text-[1.24em] font-normal text-velvet-rose drop-shadow-[0_4px_18px_rgba(4,9,20,0.95)]">
                just for you
              </span>
            </h1>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={openGift}
              className="animate-button-glow group relative inline-flex cursor-pointer items-center justify-center gap-2.5 overflow-hidden rounded-full border border-starlight/45 bg-gradient-to-br from-[#e8567e] via-[#c62c56] to-[#8f183d] px-11 py-3.5 font-sans-ui text-base font-medium tracking-[0.04em] text-white transition-transform duration-200 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne focus-visible:ring-offset-2 focus-visible:ring-offset-[#081121] whitespace-nowrap"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer"
              />
              <Gift className="relative z-10 h-[19px] w-[19px] shrink-0" aria-hidden="true" />
              <span className="relative z-10">Open your gift</span>
            </button>

            <p className="font-sans-ui text-xs tracking-[0.12em] text-frost/75 drop-shadow-[0_2px_8px_rgba(4,9,20,0.98)]">
              Drag to orbit 360° <span aria-hidden="true">·</span> Tap the 3D gift to open
            </p>

            {statusMessage && (
              <p className="font-serif-body text-base text-starlight" aria-live="polite">
                {statusMessage}
              </p>
            )}

            <footer className="font-serif-body text-[0.92rem] italic text-frost/60 drop-shadow-[0_2px_8px_rgba(4,9,20,0.95)]">
              made with shashitech · <span className="text-champagne">December 2026</span>
            </footer>
          </div>
        </main>
      ) : (
        /* REVEALED EXPERIENCE: Opened 3D gift diorama gleams brightly above the sleek caption card */
        <main className="pointer-events-none relative z-20 flex min-h-dvh w-full flex-col items-center justify-end px-4 pb-5 text-center sm:px-6 sm:pb-7">
          <section
            key={lockShakeKey > 0 ? `shake-${lockShakeKey}` : 'card'}
            aria-label="December gift card"
            className={`pointer-events-auto relative w-full max-w-[680px] overflow-hidden rounded-[26px] border border-champagne/35 bg-[rgba(6,13,28,0.88)] px-5 py-5 shadow-[0_24px_64px_rgba(2,6,18,0.84)] sm:px-8 sm:py-6 ${
              lockShakeKey > 0 ? 'animate-lock-shake' : 'animate-card-reveal'
            }`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-champagne to-transparent"
            />

            <div className="flex flex-col items-center gap-1 sm:flex-row sm:justify-between sm:gap-4">
              <div className="text-center sm:text-left">
                <p className="font-serif-body text-[0.78rem] tracking-[0.24em] text-champagne">
                  Just For You
                </p>
                <h1 className="font-display text-[clamp(1.45rem,4vw,1.95rem)] leading-[1.15] font-bold text-frost [text-wrap:balance]">
                  Welcome to December{' '}
                  <span className="font-script text-[1.22em] font-normal text-velvet-rose">
                    my people
                  </span>
                </h1>
              </div>

              {isPlaying && (
                <div
                  aria-hidden="true"
                  className="mt-1 flex h-6 shrink-0 items-end justify-center gap-1.5 sm:mt-0"
                >
                  <span className="h-full w-1.5 origin-bottom rounded-full bg-champagne eq-bar-1" />
                  <span className="h-full w-1.5 origin-bottom rounded-full bg-velvet-rose eq-bar-2" />
                  <span className="h-full w-1.5 origin-bottom rounded-full bg-frost eq-bar-3" />
                  <span className="h-full w-1.5 origin-bottom rounded-full bg-aurora-teal eq-bar-4" />
                  <span className="h-full w-1.5 origin-bottom rounded-full bg-champagne eq-bar-5" />
                </div>
              )}
            </div>

            <p className="mt-2 font-serif-body text-[1.06rem] leading-[1.52] text-frost/86 sm:text-left sm:text-[1.12rem]">
              May December treat every one of us gently — with soft mornings, good laughs,
              and little reasons to smile even on the colder days.{' '}
              <span className="italic text-champagne">Enjoy the sound 😈</span>
            </p>

            {/* 1-Minute Looping Audio Progress & Back-Lock Bar */}
            {isLocked && (
              <div className="mt-3.5">
                <div className="mb-1 flex items-center justify-between font-sans-ui text-xs text-frost/75">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-champagne" aria-hidden="true" />
                    Back locked until 1-minute sound ends
                  </span>
                  <span
                    data-testid="lock-countdown"
                    className="font-semibold text-champagne tabular-nums"
                  >
                    {formatTime(remainingSeconds)} left
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-frost/12">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-velvet-rose via-champagne to-[#3ec6a8] transition-[width] duration-300 ease-linear"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 sm:justify-between">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {isLocked ? (
                  <button
                    type="button"
                    disabled={!needsTapToResume}
                    onClick={needsTapToResume ? attemptResumeAudio : undefined}
                    className="inline-flex cursor-default items-center gap-2 rounded-full border border-aurora-teal/60 bg-gradient-to-br from-[#2d7a5e] to-[#1a4d3b] px-7 py-2.5 font-sans-ui text-sm font-medium tracking-[0.04em] text-white shadow-[0_8px_22px_rgba(45,122,94,0.38)] whitespace-nowrap"
                  >
                    <Music className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Playing for you… {formatTime(remainingSeconds)}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={openGift}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-starlight/40 bg-gradient-to-br from-[#e04f76] to-[#9e1f46] px-7 py-2.5 font-sans-ui text-sm font-medium tracking-[0.04em] text-white shadow-[0_8px_22px_rgba(224,79,118,0.42)] transition-transform duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne whitespace-nowrap"
                    >
                      <Gift className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Play again
                    </button>
                    <button
                      type="button"
                      onClick={closePreview}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-frost/25 bg-transparent px-4 py-2.5 font-sans-ui text-xs font-medium text-frost/80 transition-colors duration-200 hover:border-champagne/50 hover:text-champagne focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Close box
                    </button>
                  </>
                )}

                {isLocked && !isFullscreen && (
                  <button
                    type="button"
                    onClick={enterFullscreen}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-champagne/45 bg-transparent px-4 py-2.5 font-sans-ui text-xs font-medium text-champagne transition-colors duration-200 hover:bg-champagne/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-champagne whitespace-nowrap"
                  >
                    <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Full screen
                  </button>
                )}
              </div>

              <p
                data-testid="status-message"
                className="font-serif-body text-[0.95rem] text-frost/75"
                aria-live="polite"
              >
                {statusMessage}
              </p>
            </div>
          </section>

          <footer className="mt-2.5 font-serif-body text-xs italic text-frost/55 drop-shadow-[0_2px_8px_rgba(4,9,20,0.95)]">
            made with shashitech · <span className="text-champagne">December 2026</span>
          </footer>
        </main>
      )}

      {/* Loops continuously in background at 100% volume for the full 1-minute lock */}
      <audio
        ref={audioRef}
        src="/gift-sound.mp3"
        loop
        playsInline
        preload="auto"
        onCanPlay={(event) => {
          if (lockActiveRef.current && event.currentTarget.paused) {
            enforceFullVolume(event.currentTarget);
            event.currentTarget.play().catch(() => {});
          }
        }}
        onVolumeChange={(event) => {
          if (lockActiveRef.current) {
            enforceFullVolume(event.currentTarget);
          }
        }}
        onPlay={(event) => {
          enforceFullVolume(event.currentTarget);
          setIsPlaying(true);
          setNeedsTapToResume(false);
        }}
        onPause={(event) => {
          if (lockActiveRef.current) {
            enforceFullVolume(event.currentTarget);
            event.currentTarget.play().catch(() => {
              setNeedsTapToResume(true);
            });
          } else {
            setIsPlaying(false);
          }
        }}
      />
    </div>
  );
}
