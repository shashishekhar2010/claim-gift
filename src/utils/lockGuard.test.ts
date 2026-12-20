import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLockProgress,
  classifyBlockedLockKey,
  formatTime,
  getLockMessageForReason,
  getRemainingLockSeconds,
  isEdgeSwipeStart,
  isHorizontalEdgeSwipe,
  LOCK_DURATION_SECONDS,
  shouldReassertFullVolume,
  shouldSuppressMouseButton,
} from './lockGuard';

test('LOCK_DURATION_SECONDS is 60 seconds (1 minute)', () => {
  assert.equal(LOCK_DURATION_SECONDS, 60);
});

test('formatTime formats durations with padded seconds and clamps invalid values', () => {
  assert.equal(formatTime(60), '1:00');
  assert.equal(formatTime(45), '0:45');
  assert.equal(formatTime(9), '0:09');
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('getRemainingLockSeconds calculates remaining seconds and clamps to 1 minute max', () => {
  const now = 1_000_000;
  assert.equal(getRemainingLockSeconds(null, now), 0);
  assert.equal(getRemainingLockSeconds(now - 1000, now), 0);
  assert.equal(getRemainingLockSeconds(now + 100, now), 1);
  assert.equal(getRemainingLockSeconds(now + 29_200, now), 30);
  assert.equal(getRemainingLockSeconds(now + 120_000, now), 60);
});

test('calculateLockProgress clamps percentage between 0 and 100', () => {
  assert.equal(calculateLockProgress(60, 60), 0);
  assert.equal(calculateLockProgress(30, 60), 50);
  assert.equal(calculateLockProgress(0, 60), 100);
  assert.equal(calculateLockProgress(-10, 60), 100);
  assert.equal(calculateLockProgress(90, 60), 0);
});

test('classifyBlockedLockKey blocks escape, back, refresh, and media control keys', () => {
  assert.equal(classifyBlockedLockKey({ key: 'Escape' }), 'escape');
  assert.equal(classifyBlockedLockKey({ key: 'ArrowLeft', altKey: true }), 'back');
  assert.equal(classifyBlockedLockKey({ key: 'ArrowRight', altKey: true }), 'back');
  assert.equal(classifyBlockedLockKey({ key: '[', metaKey: true }), 'back');
  assert.equal(classifyBlockedLockKey({ key: ']', metaKey: true }), 'back');
  assert.equal(classifyBlockedLockKey({ key: 'BrowserBack' }), 'back');
  assert.equal(classifyBlockedLockKey({ key: 'Backspace', isEditableTarget: false }), 'back');
  assert.equal(classifyBlockedLockKey({ key: 'Backspace', isEditableTarget: true }), null);
  assert.equal(classifyBlockedLockKey({ key: 'F5' }), 'refresh');
  assert.equal(classifyBlockedLockKey({ key: 'r', ctrlKey: true }), 'refresh');
  assert.equal(classifyBlockedLockKey({ key: 'R', metaKey: true }), 'refresh');
  assert.equal(classifyBlockedLockKey({ key: 'MediaStop' }), 'media');
  assert.equal(classifyBlockedLockKey({ key: 'MediaPlayPause' }), 'media');
  assert.equal(classifyBlockedLockKey({ key: 'x' }), null);
});

test('edge swipe and mouse thumb button helpers detect back gestures', () => {
  assert.equal(isEdgeSwipeStart(12, 390), true);
  assert.equal(isEdgeSwipeStart(380, 390), true);
  assert.equal(isEdgeSwipeStart(195, 390), false);
  assert.equal(isHorizontalEdgeSwipe(10, 200, 30, 204), true);
  assert.equal(isHorizontalEdgeSwipe(10, 200, 13, 250), false);
  assert.equal(shouldSuppressMouseButton(3), true);
  assert.equal(shouldSuppressMouseButton(4), true);
  assert.equal(shouldSuppressMouseButton(0), false);
});

test('getLockMessageForReason formats remaining time accurately', () => {
  assert.match(getLockMessageForReason('escape', 42), /0:42/);
  assert.match(getLockMessageForReason('refresh', 55), /0:55/);
  assert.match(getLockMessageForReason('media', 20), /0:20/);
  assert.match(getLockMessageForReason('back', 60), /1:00/);
});

test('shouldReassertFullVolume detects muted or lowered volume levels', () => {
  assert.equal(shouldReassertFullVolume(1, false), false);
  assert.equal(shouldReassertFullVolume(0.9995, false), false);
  assert.equal(shouldReassertFullVolume(0.5, false), true);
  assert.equal(shouldReassertFullVolume(0, false), true);
  assert.equal(shouldReassertFullVolume(1, true), true);
  assert.equal(shouldReassertFullVolume(Number.NaN, false), true);
});

