/**
 * Grants (or removes) the `admin` custom claim that firestore.rules requires
 * for writing product verdicts. Runs on YOUR machine only, never in the app.
 *
 * Usage (PowerShell):
 *   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\halalk-service-account.json"
 *   npx tsx scripts/set-admin-claim.ts someone@example.com          # grant
 *   npx tsx scripts/set-admin-claim.ts someone@example.com --remove # revoke
 *
 * Keep the service-account JSON OUTSIDE this folder; it must never be committed.
 * The user must sign out and in again (or wait up to 1h) for the claim to apply.
 */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error('Usage: npx tsx scripts/set-admin-claim.ts <email> [--remove]');
  process.exit(1);
}

const { projectId } = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
initializeApp({ credential: applicationDefault(), projectId });

const auth = getAuth();
const user = await auth.getUserByEmail(email);
const claims = { ...(user.customClaims ?? {}) };
if (flag === '--remove') {
  delete claims.admin;
} else {
  claims.admin = true;
}
await auth.setCustomUserClaims(user.uid, claims);
console.log(`${flag === '--remove' ? 'Removed' : 'Granted'} admin for ${email} (uid ${user.uid})`);
