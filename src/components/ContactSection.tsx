import { useEffect, useState } from 'react';
import { ChevronDown, Loader2, Mail } from 'lucide-react';
import { MESSAGE_MAX } from '../lib/contactMessage';
import { getCopy } from '../lib/i18n';
import { listMyMessages, sendContactMessage, type ContactMessage } from '../services/contactMessages';
import type { Language } from '../types/halal';

/** "Contact us": a message to the admin without an email address on either side. */
export function ContactSection({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [mine, setMine] = useState<ContactMessage[]>([]);

  const loadMine = () => void listMyMessages().then(setMine).catch(() => {});
  useEffect(() => {
    if (open) loadMine();
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    const res = await sendContactMessage(text);
    setBusy(false);
    if (res.ok === false) {
      setNotice({ ok: false, text: res.error === 'rate_limited' ? t.contactErrRate : t.contactErrFailed });
      return;
    }
    setText('');
    setNotice({ ok: true, text: t.contactSent });
    loadMine();
  };

  return (
    <section className="rounded-2xl bg-white border border-slate-200">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-start"
      >
        <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
          <Mail className="w-5 h-5 text-teal-700" aria-hidden="true" />
          {t.contactTitle}
        </span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4">
          <form onSubmit={(e) => void submit(e)} className="space-y-3">
            <p className="text-xs text-slate-600 leading-relaxed">{t.contactIntro}</p>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MESSAGE_MAX}
              rows={4}
              aria-label={t.contactPlaceholder}
              placeholder={t.contactPlaceholder}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="w-full min-h-[48px] rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-45 flex items-center justify-center gap-2"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {t.contactSend}
            </button>
            {notice && (
              <p role="status" className={`text-xs font-semibold ${notice.ok ? 'text-emerald-800' : 'text-rose-800'}`}>
                {notice.text}
              </p>
            )}
          </form>
          {mine.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-900">{t.contactMine}</h3>
              <ul className="space-y-2">
                {mine.map((m) => (
                  <li key={m.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-sm">
                    <p dir="auto" className="text-slate-700 whitespace-pre-wrap break-words">{m.text}</p>
                    {m.reply && (
                      <p dir="auto" className="text-teal-900 font-semibold whitespace-pre-wrap break-words">
                        {t.contactReply}: {m.reply}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
