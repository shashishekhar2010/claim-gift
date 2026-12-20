export const LOCK_DURATION_SECONDS = 60;
export const LOCK_STATE_KEY = 'december_gift_1min_lock_v1';
export const EDGE_SWIPE_THRESHOLD_PX = 40;

export interface PersistedLockState {
  lockUntilMs: number;
  audioTime: number;
}

export function formatTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function getRemainingLockSeconds(
  lockUntilMs: number | null,
  nowMs: number = Date.now(),
): number {
  if (lockUntilMs === null || !Number.isFinite(lockUntilMs)) {
    return 0;
  }
  const diffMs = lockUntilMs - nowMs;
  if (diffMs <= 0) {
    return 0;
  }
  return Math.min(LOCK_DURATION_SECONDS, Math.ceil(diffMs / 1000));
}

export function calculateLockProgress(
  remainingSeconds: number,
  durationSeconds: number = LOCK_DURATION_SECONDS,
): number {
  if (durationSeconds <= 0) return 100;
  const clamped = Math.max(0, Math.min(durationSeconds, remainingSeconds));
  return ((durationSeconds - clamped) / durationSeconds) * 100;
}

export interface KeyEventLike {
  key: string;
  altKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
  isEditableTarget?: boolean;
}

export type LockKeyBlockReason = 'escape' | 'back' | 'refresh' | 'media' | null;

export function classifyBlockedLockKey(event: KeyEventLike): LockKeyBlockReason {
  const key = event.key;
  const lower = key.toLowerCase();

  if (key === 'Escape') {
    return 'escape';
  }

  if (
    key === 'BrowserBack' ||
    key === 'BrowserForward' ||
    (event.altKey && (key === 'ArrowLeft' || key === 'ArrowRight')) ||
    (event.metaKey && (key === '[' || key === ']')) ||
    (key === 'Backspace' && !event.isEditableTarget)
  ) {
    return 'back';
  }

  if (key === 'F5' || ((event.ctrlKey || event.metaKey) && lower === 'r')) {
    return 'refresh';
  }

  if (
    key === 'MediaStop' ||
    key === 'MediaTrackNext' ||
    key === 'MediaTrackPrevious' ||
    key === 'MediaPlayPause'
  ) {
    return 'media';
  }

  return null;
}

export function isEdgeSwipeStart(
  clientX: number,
  viewportWidth: number,
  edgeThresholdPx: number = EDGE_SWIPE_THRESHOLD_PX,
): boolean {
  if (viewportWidth <= 0) return false;
  return clientX <= edgeThresholdPx || clientX >= viewportWidth - edgeThresholdPx;
}

export function isHorizontalEdgeSwipe(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
  minDeltaPx: number = 5,
): boolean {
  const dx = Math.abs(currentX - startX);
  const dy = Math.abs(currentY - startY);
  return dx > dy && dx >= minDeltaPx;
}

export function shouldSuppressMouseButton(button: number): boolean {
  // 3 = browser back thumb button, 4 = browser forward thumb button
  return button === 3 || button === 4;
}

export function getLockMessageForReason(
  reason: LockKeyBlockReason,
  remainingSeconds: number,
): string {
  const timeText = formatTime(remainingSeconds);
  if (reason === 'escape') {
    return `Stay a little longer — ${timeText} remaining`;
  }
  if (reason === 'refresh') {
    return `Refresh is paused until the 1-minute sound ends (${timeText})`;
  }
  if (reason === 'media') {
    return `Sound keeps playing until 1 minute ends (${timeText})`;
  }
  return `Back is locked until the 1-minute sound ends (${timeText})`;
}

export function shouldReassertFullVolume(volume: number, muted: boolean): boolean {
  if (muted) return true;
  if (!Number.isFinite(volume)) return true;
  return volume < 0.999;
}

