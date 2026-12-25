import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, ensureAnonymousOrSignedInUser } from '../firebase';
import { MESSAGE_MAX, type MessageValidationError, validateMessage } from '../lib/contactMessage';

export interface ContactMessage {
  id: string;
  text: string;
  reply: string;
  senderUid: string;
  createdAt: string;
}

export type SendMessageResult =
  | { ok: true; id: string }
  | { ok: false; error: MessageValidationError | 'rate_limited' | 'failed' };

/** Sends a message under the visitor's anonymous ID. One per minute (enforced by the rules too). */
export async function sendContactMessage(text: string): Promise<SendMessageResult> {
  const invalid = validateMessage(text);
  if (invalid) return { ok: false, error: invalid };
  const { user } = await ensureAnonymousOrSignedInUser();
  if (!user) return { ok: false, error: 'failed' };
  try {
    const rateRef = doc(db, 'messageRateLimits', user.uid);
    const rateSnap = await getDoc(rateRef);
    let nextCount = 1;
    if (rateSnap.exists()) {
      const data = rateSnap.data();
      nextCount = Number(data.submissionCount ?? 0) + 1;
      const last = data.lastSubmittedAt;
      if (last instanceof Timestamp && Date.now() - last.toMillis() < 60_000) {
        return { ok: false, error: 'rate_limited' };
      }
    }
    const ref = doc(db, 'messages', `${user.uid}_${nextCount}`); // one per send, required by the rules
    const batch = writeBatch(db);
    batch.set(rateRef, { uid: user.uid, submissionCount: nextCount, lastSubmittedAt: serverTimestamp() });
    batch.set(ref, { text: text.trim(), senderUid: user.uid, status: 'open', created_at: serverTimestamp() });
    await batch.commit();
    return { ok: true, id: ref.id };
  } catch (error) {
    console.warn('Message not sent:', error);
    return { ok: false, error: 'failed' };
  }
}

async function listWhere(field: 'senderUid' | 'status', value: string, max: number): Promise<ContactMessage[]> {
  const snap = await getDocs(query(collection(db, 'messages'), where(field, '==', value), limit(max)));
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        text: String(data.text ?? ''),
        reply: String(data.reply ?? ''),
        senderUid: String(data.senderUid ?? ''),
        createdAt: data.created_at instanceof Timestamp ? data.created_at.toDate().toISOString() : '',
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The visitor's own messages with any reply. Never creates an anonymous ID just to look. */
export async function listMyMessages(): Promise<ContactMessage[]> {
  await auth.authStateReady();
  return auth.currentUser ? listWhere('senderUid', auth.currentUser.uid, 20) : [];
}

/** Admin only: messages not handled yet, newest first. */
export const listOpenMessages = () => listWhere('status', 'open', 100);

/** Admin only: close a message, with an optional reply its sender sees in the app. */
export async function closeMessage(id: string, reply = ''): Promise<void> {
  await updateDoc(doc(db, 'messages', id), {
    status: 'closed',
    reply: reply.trim().slice(0, MESSAGE_MAX),
    reviewed_at: serverTimestamp(),
  });
}
