/**
 * Public accounts (sign-up, Google sign-in, email updates) are switched off, so
 * the app collects no emails. Set VITE_ACCOUNTS_ENABLED=true to bring them back;
 * the privacy policy must describe accounts again before doing so.
 * The admin signs in from Settings after opening the site with ?admin.
 */
const env = (import.meta as { env?: Record<string, string | undefined> }).env;
export const ACCOUNTS_ENABLED = env?.VITE_ACCOUNTS_ENABLED === 'true';

/** True when the page was opened with ?admin (only shows a sign-in form; the database rules are the real gate). */
export function isAdminEntry(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('admin');
}
