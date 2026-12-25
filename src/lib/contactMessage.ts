/** Limits for "Contact us" messages. Mirrors isValidMessage in firestore.rules. */
export const MESSAGE_MAX = 1000;

export type MessageValidationError = 'empty' | 'too_long';

export function validateMessage(text: string): MessageValidationError | null {
  const clean = text.trim();
  if (!clean) return 'empty';
  if (clean.length > MESSAGE_MAX) return 'too_long';
  return null;
}
