// Keep pending answers separate by student.
const PENDING_ATTEMPTS_KEY_PREFIX = 'quest_pending_attempts_v1_';
let pendingAttemptSyncInProgress = false;
let pendingSyncRetryTimer = null;
let pendingSyncRetryDelay = 5000;
let pendingSyncCount = 0;
let pendingSyncState = 'waiting';

function createAttemptRequestId() {
  if (!window.crypto || !window.crypto.getRandomValues) {
    throw new Error(t('attemptIdUnavailable'));
  }
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function pendingAttemptsStorageKey(userId = currentUserId) {
  if (!Number.isInteger(userId)) throw new Error(t('pendingQueueUnavailable'));
  return `${PENDING_ATTEMPTS_KEY_PREFIX}${userId}`;
}

function readPendingAttempts(userId = currentUserId) {
  const serialized = localStorage.getItem(pendingAttemptsStorageKey(userId));
  if (!serialized) return [];
  let attempts;
  try {
    attempts = JSON.parse(serialized);
  } catch {
    throw new Error(t('pendingQueueCorrupt'));
  }
  const validAttempt = attempt => attempt && attempt.userId === userId &&
    Number.isInteger(attempt.missionId) && Number.isInteger(attempt.selectedIndex) &&
    attempt.selectedIndex >= 0 && attempt.selectedIndex <= 2 &&
    (attempt.language === 'ms' || attempt.language === 'en') &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attempt.requestId) &&
    typeof attempt.sessionId === 'string';
  if (!Array.isArray(attempts) || attempts.some(attempt => !validAttempt(attempt))) {
    throw new Error(t('pendingQueueCorrupt'));
  }
  return attempts;
}

function setPendingSyncStatus(count, status = 'waiting') {
  pendingSyncCount = count;
  pendingSyncState = status;
  const badge = document.getElementById('pendingSyncBadge');
  if (!badge) return;
  if (!count) {
    badge.classList.add('hidden');
    badge.textContent = '';
    return;
  }
  const messageKey = status === 'syncing'
    ? 'syncingPending'
    : status === 'attention'
      ? 'pendingSyncNeedsAttention'
      : 'attemptsWaitingSync';
  badge.classList.remove('hidden');
  badge.textContent = t(messageKey).replace('{count}', count);
}

function refreshPendingSyncStatus() {
  setPendingSyncStatus(pendingSyncCount, pendingSyncState);
}

function savePendingAttempt(attempt) {
  if (attempt.userId !== currentUserId) throw new Error(t('pendingQueueUnavailable'));
  const queue = readPendingAttempts();
  if (!queue.some(saved => saved.requestId === attempt.requestId)) queue.push(attempt);
  localStorage.setItem(pendingAttemptsStorageKey(), JSON.stringify(queue));
  setPendingSyncStatus(queue.length);
}

function schedulePendingAttemptRetry() {
  if (pendingSyncRetryTimer !== null) return;
  pendingSyncRetryTimer = window.setTimeout(() => {
    pendingSyncRetryTimer = null;
    syncPendingAttempts();
  }, pendingSyncRetryDelay);
  pendingSyncRetryDelay = Math.min(pendingSyncRetryDelay * 2, 60000);
}

// Retry in order; request IDs prevent duplicate scoring.
async function syncPendingAttempts() {
  if (currentRole !== 'student' || !Number.isInteger(currentUserId) ||
      !navigator.onLine || pendingAttemptSyncInProgress) return;

  const syncingUserId = currentUserId;
  let queue;
  try {
    queue = readPendingAttempts(syncingUserId);
  } catch (error) {
    setPendingSyncStatus(1, 'attention');
    return;
  }
  if (!queue.length) {
    setPendingSyncStatus(0);
    return;
  }

  pendingAttemptSyncInProgress = true;
  if (pendingSyncRetryTimer !== null) {
    window.clearTimeout(pendingSyncRetryTimer);
    pendingSyncRetryTimer = null;
  }
  try {
    for (const attempt of queue) {
      if (currentRole !== 'student' || currentUserId !== syncingUserId) return;
      setPendingSyncStatus(queue.length, 'syncing');
      let result;
      try {
        result = await apiRequest('/api/attempts', {
          method: 'POST',
          body: {
            requestId: attempt.requestId,
            missionId: attempt.missionId,
            selectedIndex: attempt.selectedIndex,
            language: attempt.language
          }
        });
      } catch (error) {
        const transientFailure = !error.status || error.status >= 500;
        setPendingSyncStatus(queue.length, transientFailure ? 'waiting' : 'attention');
        if (transientFailure) schedulePendingAttemptRetry();
        return;
      }

      let remaining;
      try {
        remaining = readPendingAttempts(syncingUserId).filter(saved => saved.requestId !== attempt.requestId);
        localStorage.setItem(pendingAttemptsStorageKey(syncingUserId), JSON.stringify(remaining));
      } catch (error) {
        setPendingSyncStatus(queue.length, 'attention');
        return;
      }
      applySyncedAttemptResult(result, attempt);
      pendingSyncRetryDelay = 5000;
      queue = remaining;
    }
    pendingSyncRetryDelay = 5000;
    setPendingSyncStatus(0);
  } finally {
    pendingAttemptSyncInProgress = false;
  }
}
