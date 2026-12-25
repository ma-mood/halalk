const USER_GEMINI_KEY_STORAGE = 'halalk_user_gemini_key_v1';
const FALLBACK_DEVICE_ID_STORAGE = 'halalk_device_id_v1';
export const GEMINI_KEY_CHANGED_EVENT = 'halalk-gemini-key-changed';

export function getSavedGeminiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(USER_GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function hasSavedGeminiKey(): boolean {
  return getSavedGeminiKey().length > 0;
}

export function saveGeminiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (typeof window === 'undefined') return trimmed;
  try {
    if (trimmed) {
      window.localStorage.setItem(USER_GEMINI_KEY_STORAGE, trimmed);
    } else {
      window.localStorage.removeItem(USER_GEMINI_KEY_STORAGE);
    }
    window.dispatchEvent(new Event(GEMINI_KEY_CHANGED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}

export function removeGeminiKey(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(USER_GEMINI_KEY_STORAGE);
    window.dispatchEvent(new Event(GEMINI_KEY_CHANGED_EVENT));
  } catch {
    // Ignore
  }
}

export function maskGeminiKey(key: string): string {
  const clean = key.trim();
  if (!clean) return '';
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••${clean.slice(-4)}`;
}

/**
 * Fallback anonymous device identifier stored locally ONLY when Firebase Anonymous Auth
 * is blocked by project settings (`operation-not-allowed`).
 */
export function getOrCreateFallbackDeviceId(): string {
  if (typeof window === 'undefined') return 'server-fallback';
  try {
    const existing = window.localStorage.getItem(FALLBACK_DEVICE_ID_STORAGE);
    if (existing && existing.length >= 16) return existing;
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(FALLBACK_DEVICE_ID_STORAGE, id);
    return id;
  } catch {
    return 'local-device-fallback';
  }
}
