import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePrayerTimes, formatTime, nextPrayer, qiblaBearing } from './prayerTimes';

const TOKYO = { lat: 35.6762, lng: 139.6503 };
const JST = 540;

function minutes(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}
function near(actual: string, expected: string, tol = 3) {
  assert.ok(Math.abs(minutes(actual) - minutes(expected)) <= tol, `${actual} vs ${expected}`);
}
const at = (iso: string) => calculatePrayerTimes(new Date(iso), TOKYO.lat, TOKYO.lng, { tzOffsetMinutes: JST });

// Reference: commonly published Tokyo sunrise / sunset / solar noon times (±3 min).
test('prayer times: Tokyo summer solstice sunrise, noon and sunset', () => {
  const t = at('2026-06-21T03:00:00Z');
  near(formatTime(t.sunrise, JST), '04:25');
  near(formatTime(t.dhuhr, JST), '11:43');
  near(formatTime(t.maghrib, JST), '19:00');
});

test('prayer times: Tokyo winter solstice and March equinox', () => {
  const w = at('2026-12-22T03:00:00Z');
  near(formatTime(w.sunrise, JST), '06:47');
  near(formatTime(w.maghrib, JST), '16:32');
  near(formatTime(w.dhuhr, JST), '11:39');
  const e = at('2026-03-20T03:00:00Z');
  near(formatTime(e.sunrise, JST), '05:45');
  near(formatTime(e.maghrib, JST), '17:53');
});

test('prayer times: order is right and fajr/isha angles behave (MWL vs ISNA)', () => {
  const mwl = at('2026-12-22T03:00:00Z');
  const order = [mwl.fajr, mwl.sunrise, mwl.dhuhr, mwl.asr, mwl.maghrib, mwl.isha].map((d) => d.getTime());
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const isna = calculatePrayerTimes(new Date('2026-12-22T03:00:00Z'), TOKYO.lat, TOKYO.lng, { tzOffsetMinutes: JST, method: 'isna' });
  assert.ok(isna.fajr > mwl.fajr, '15° fajr is later than 18°');
  assert.ok(isna.isha < mwl.isha, '15° isha is earlier than 17°');
  // Winter Tokyo, MWL: fajr about 1h30 before sunrise.
  const gap = (mwl.sunrise.getTime() - mwl.fajr.getTime()) / 60000;
  assert.ok(gap > 80 && gap < 100, `gap ${gap}`);
});

test('prayer times: Hanafi asr is later; Umm al-Qura isha is maghrib + 90 min', () => {
  const std = at('2026-06-21T03:00:00Z');
  const han = calculatePrayerTimes(new Date('2026-06-21T03:00:00Z'), TOKYO.lat, TOKYO.lng, { tzOffsetMinutes: JST, madhab: 'hanafi' });
  assert.ok(han.asr.getTime() - std.asr.getTime() > 40 * 60000);
  const mk = calculatePrayerTimes(new Date('2026-06-21T03:00:00Z'), TOKYO.lat, TOKYO.lng, { tzOffsetMinutes: JST, method: 'makkah' });
  assert.equal((mk.isha.getTime() - mk.maghrib.getTime()) / 60000, 90);
});

test('prayer times: uses the calendar day of the given time zone', () => {
  // 23:30 JST on Jun 20 is still Jun 20 in Tokyo even though it's 14:30 UTC.
  const t = calculatePrayerTimes(new Date('2026-06-20T14:30:00Z'), TOKYO.lat, TOKYO.lng, { tzOffsetMinutes: JST });
  assert.equal(new Date(t.dhuhr.getTime() + JST * 60000).getUTCDate(), 20);
});

test('qibla: Tokyo about 293°, Cairo about 136°, London about 119°', () => {
  assert.ok(Math.abs(qiblaBearing(TOKYO.lat, TOKYO.lng) - 293) < 1);
  assert.ok(Math.abs(qiblaBearing(30.0444, 31.2357) - 136) < 1);
  assert.ok(Math.abs(qiblaBearing(51.5074, -0.1278) - 119) < 1);
});

test('next prayer: skips sunrise and returns null after isha', () => {
  const t = at('2026-06-21T03:00:00Z');
  assert.equal(nextPrayer(t, new Date(t.fajr.getTime() + 60000))?.name, 'dhuhr');
  assert.equal(nextPrayer(t, new Date(t.isha.getTime() + 60000)), null);
});
