import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Loader2, LogOut, Trash2, UserRound } from 'lucide-react';
import { auth, signOutUser } from '../firebase';
import { getCopy } from '../lib/i18n';
import { isValidEmail,
  validateAccountForm, type AccountFormError, type AuthErrorKind, type UserProfile } from '../lib/userProfile';
import {
  continueWithGoogle,
  deleteMyAccount,
  isRealAccount,
  loadMyProfile,
  setUpdatesConsent,
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
} from '../services/account';
import type { Language } from '../types/halal';
import { PrivacyPolicyDialog } from './PrivacyPolicyDialog';

const inputCls =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none';

/**
 * Optional account: create / sign in, updates consent, sign out, delete.
 * adminOnly: just an email sign-in form and sign-out, for the admin.
 */
export function AccountSection({ lang, adminOnly = false }: { lang: Language; adminOnly?: boolean }) {
  const t = getCopy(lang);
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [chosenMode, setMode] = useState<'closed' | 'signup' | 'signin'>('closed');
  const mode = adminOnly ? 'signin' : chosenMode;
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);

  const formErrorText: Record<AccountFormError, string> = {
    email_invalid: t.accountErrEmail,
    password_short: t.accountErrPassword,
    name_too_long: t.accountErrName,
  };
  const authErrorText: Record<AuthErrorKind, string> = {
    email_in_use: t.accountErrInUse,
    wrong_credentials: t.accountErrWrong,
    weak_password: t.accountErrWeak,
    popup_closed: t.accountErrPopup,
    recent_login: t.accountErrRecent,
    provider_disabled: t.accountErrDisabled,
    network: t.accountErrNetwork,
    too_many: t.accountErrTooMany,
    unknown: t.accountErrUnknown,
  };

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setProfile(null);
      if (isRealAccount(u)) {
        void loadMyProfile(u)
          .then(setProfile)
          .catch(() => setProfile(null));
      }
    });
  }, []);

  const signedIn = isRealAccount(user);

  const resetForm = () => {
    setPassword('');
    setError(null);
    setMode('closed');
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'closed') return;
    const invalid = validateAccountForm({ mode, email, password, displayName });
    if (invalid) {
      setError(formErrorText[invalid]);
      return;
    }
    setBusy(true);
    setError(null);
    const res =
      mode === 'signup'
        ? await signUpWithEmail({ displayName, email, password, updatesConsent: consent })
        : await signInWithEmail(email, password);
    setBusy(false);
    if (!res.ok) {
      setError(authErrorText[res.error]);
      return;
    }
    if (mode === 'signup') setNotice(t.accountVerifyNote);
    resetForm();
  };

  const forgotPassword = async () => {
    setNotice(null);
    if (!isValidEmail(email)) {
      setError(t.accountErrEmail);
      return;
    }
    setBusy(true);
    setError(null);
    const res = await sendPasswordReset(email, lang);
    setBusy(false);
    if (res.ok) setNotice(t.accountResetSent);
    else setError(authErrorText[res.error]);
  };

  const google = async () => {
    setBusy(true);
    setError(null);
    const res = await continueWithGoogle(consent);
    setBusy(false);
    if (!res.ok) {
      setError(authErrorText[res.error]);
      return;
    }
    resetForm();
  };

  const toggleConsent = async (next: boolean) => {
    if (!isRealAccount(user)) return;
    setBusy(true);
    setError(null);
    const res = await setUpdatesConsent(user, next);
    setBusy(false);
    if (!res.ok) {
      setError(authErrorText[res.error]);
      return;
    }
    setNotice(t.accountConsentSaved);
    setProfile(await loadMyProfile(user).catch(() => null));
  };

  const removeAccount = async () => {
    if (!isRealAccount(user)) return;
    setBusy(true);
    setError(null);
    const res = await deleteMyAccount(user);
    setBusy(false);
    setConfirmDelete(false);
    if (!res.ok) {
      setError(authErrorText[res.error]);
      return;
    }
    setNotice(t.accountDeleted);
  };

  const privacyLink = (
    <button type="button" onClick={() => setShowPolicy(true)} className="text-teal-800 font-bold underline">
      {t.accountPrivacyLink}
    </button>
  );

  return (
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex items-center gap-2">
        <UserRound className="w-5 h-5 text-teal-700" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">{adminOnly ? t.adminLoginTitle : t.accountTitle}</h2>
      </div>

      {notice && <p className="text-xs font-semibold text-emerald-800">{notice}</p>}
      {error && <p className="text-xs font-semibold text-rose-800">{error}</p>}

      {signedIn ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-700">
            {t.accountSignedInAs}{' '}
            <span className="font-bold text-slate-900" dir="ltr">
              {user.email}
            </span>
          </p>
          {!adminOnly && (
            <>
              <label className="flex items-start gap-2.5 text-sm text-slate-800">
                <input
                  type="checkbox"
                  className="w-4 h-4 mt-0.5"
                  checked={profile?.updatesConsent === true}
                  disabled={busy}
                  onChange={(e) => void toggleConsent(e.target.checked)}
                />
                <span>{t.accountConsent}</span>
              </label>
              <p className="text-xs text-slate-500">{privacyLink}</p>
            </>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-slate-800 text-sm font-bold inline-flex items-center gap-1.5 hover:bg-slate-200"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              {t.accountSignOut}
            </button>
            {!adminOnly && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] px-4 rounded-xl bg-white border border-rose-200 text-rose-800 text-sm font-bold inline-flex items-center gap-1.5 hover:bg-rose-50"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {t.accountDelete}
              </button>
            )}
          </div>
          {confirmDelete && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 space-y-2">
              <p className="text-sm font-semibold text-rose-900">{t.accountDeleteConfirm}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeAccount()}
                  className="flex-1 min-h-[44px] rounded-xl bg-rose-700 text-white text-sm font-bold hover:bg-rose-800 disabled:opacity-50"
                >
                  {t.accountDeleteYes}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-bold"
                >
                  {t.adminPlacesCancel}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : mode === 'closed' ? (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">{t.accountIntro}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setNotice(null);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800"
            >
              {t.accountCreate}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setNotice(null);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 text-slate-800 text-sm font-bold hover:bg-slate-200"
            >
              {t.accountSignIn}
            </button>
          </div>
          <p className="text-xs text-slate-500">{privacyLink}</p>
        </div>
      ) : (
        <form onSubmit={submitEmail} noValidate className="space-y-3">
          {mode === 'signup' && (
            <label className="block space-y-1">
              <span className="text-xs font-bold text-slate-700">{t.accountName}</span>
              <input className={inputCls} value={displayName} maxLength={80} autoComplete="name" onChange={(e) => setDisplayName(e.target.value)} />
            </label>
          )}
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.accountEmail}</span>
            <input className={inputCls} type="email" dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">
              {t.accountPassword}
              {mode === 'signup' && <span className="font-normal text-slate-500"> · {t.accountPasswordHint}</span>}
            </span>
            <input
              className={inputCls}
              type={showPassword ? 'text' : 'password'}
              autoCapitalize="none"
              spellCheck={false}
              dir="ltr"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2.5 min-h-[32px] text-sm text-slate-800">
            <input type="checkbox" className="w-4 h-4" checked={showPassword} onChange={(e) => setShowPassword(e.target.checked)} />
            <span>{t.accountShowPassword}</span>
          </label>
          {mode === 'signup' && (
            <>
              <label className="flex items-start gap-2.5 text-sm text-slate-800">
                <input type="checkbox" className="w-4 h-4 mt-0.5" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>{t.accountConsent}</span>
              </label>
              <p className="text-xs text-slate-500">
                <button type="button" onClick={() => setShowPolicy(true)} className="text-teal-800 font-bold underline">
                  {t.accountReadPrivacy}
                </button>
              </p>
            </>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {mode === 'signup' ? t.accountSubmitCreate : t.accountSubmitSignIn}
          </button>
          {mode === 'signin' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void forgotPassword()}
              className="w-full min-h-[44px] text-sm text-teal-800 font-bold underline disabled:opacity-50"
            >
              {t.accountForgot}
            </button>
          )}
          {!adminOnly && (
            <>
          <div className="text-center text-xs text-slate-500">{t.accountOr}</div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void google()}
            className="w-full min-h-[48px] rounded-xl bg-white border border-slate-300 text-slate-900 text-sm font-bold hover:bg-slate-50 disabled:opacity-50"
          >
            {t.accountGoogle}
          </button>
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signup' ? 'signin' : 'signup');
                setError(null);
              }}
              className="text-teal-800 font-bold underline"
            >
              {mode === 'signup' ? t.accountSwitchToSignIn : t.accountSwitchToCreate}
            </button>
            <button type="button" onClick={resetForm} className="text-slate-600 font-semibold">
              {t.adminPlacesCancel}
            </button>
          </div>
            </>
          )}
        </form>
      )}

      {showPolicy && <PrivacyPolicyDialog lang={lang} onClose={() => setShowPolicy(false)} />}
    </section>
  );
}
