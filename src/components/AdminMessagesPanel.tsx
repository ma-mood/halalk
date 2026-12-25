import { useEffect, useState } from 'react';
import { Mail, RefreshCw } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { MESSAGE_MAX } from '../lib/contactMessage';
import { getCopy } from '../lib/i18n';
import { closeMessage, listOpenMessages, type ContactMessage } from '../services/contactMessages';
import { isCurrentUserAdmin } from '../services/reports';
import type { Language } from '../types/halal';

/** Admin-only inbox for "Contact us". The Firestore rules are the real gate. */
export function AdminMessagesPanel({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [isAdmin, setIsAdmin] = useState(false);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const load = async () => {
    setError(false);
    try {
      setMessages(await listOpenMessages());
    } catch {
      setError(true);
    }
  };

  useEffect(
    () =>
      onAuthStateChanged(auth, async () => {
        const admin = await isCurrentUserAdmin();
        setIsAdmin(admin);
        if (admin) void load();
      }),
    []
  );

  if (!isAdmin) return null;

  const close = async (id: string) => {
    setBusyId(id);
    setError(false);
    try {
      await closeMessage(id, replies[id] ?? '');
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch {
      setError(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Mail className="w-5 h-5 text-slate-600" aria-hidden="true" />
          {t.adminMessagesTitle} ({messages.length})
        </h2>
        <button
          type="button"
          onClick={() => void load()}
          aria-label={t.adminReportsRefresh}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      {error && <p className="text-xs font-semibold text-rose-800">{t.contactErrFailed}</p>}
      {messages.length === 0 && <p className="text-sm text-slate-500 text-center py-4">{t.adminMessagesEmpty}</p>}
      <ul className="space-y-3">
        {messages.map((m) => (
          <li key={m.id} className="rounded-2xl border border-slate-200 p-4 space-y-2">
            <div className="text-xs text-slate-500 break-all">
              {m.createdAt && new Date(m.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')} · <span dir="ltr">ID {m.senderUid}</span>
            </div>
            <p dir="auto" className="text-sm text-slate-900 whitespace-pre-wrap break-words">{m.text}</p>
            <textarea
              rows={2}
              maxLength={MESSAGE_MAX}
              value={replies[m.id] ?? ''}
              onChange={(e) => setReplies((prev) => ({ ...prev, [m.id]: e.target.value }))}
              aria-label={t.adminReplyPlaceholder}
              placeholder={t.adminReplyPlaceholder}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="button"
              disabled={busyId === m.id}
              onClick={() => void close(m.id)}
              className="w-full min-h-[44px] rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-50"
            >
              {(replies[m.id] ?? '').trim() ? t.adminReplySend : t.adminMessageDone}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
