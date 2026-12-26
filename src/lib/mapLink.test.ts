import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStorableMapLink, parseMapLink } from './mapLink';

const coords = (s: string) => {
  const r = parseMapLink(s);
  assert.equal(r.kind, 'coords', s);
  return r as Extract<typeof r, { kind: 'coords' }>;
};

test('map link: a real Google place link uses the pin, not the centre of the view', () => {
  const r = coords(
    'https://www.google.com/maps/place/Tokyo+Camii+%26+Diyanet+Turkish+Culture+Center/@35.6746687,139.6523046,14.49z/data=!4m6!3m5!1s0x6018f34759be4315:0xc726759ce2573887!8m2!3d35.6681609!4d139.6765535!16s%2Fm%2F0t_d179?entry=tts'
  );
  assert.deepEqual([r.lat, r.lng, r.exact], [35.668161, 139.676554, true]);
  assert.equal(r.name, 'Tokyo Camii & Diyanet Turkish Culture Center');
});

test('map link: Google view-only and query links', () => {
  const view = coords('https://www.google.co.jp/maps/@35.6812,139.7671,15z');
  assert.deepEqual([view.lat, view.lng, view.exact], [35.6812, 139.7671, false]);
  const q = coords('https://maps.google.com/maps?q=35.6812,139.7671');
  assert.deepEqual([q.lat, q.lng, q.exact], [35.6812, 139.7671, true]);
  assert.equal(coords('https://www.google.com/maps/search/?api=1&query=35.6812%2C139.7671').lat, 35.6812);
  assert.equal(coords('https://www.google.com/maps/search/35.6812,+139.7671?entry=tts').lng, 139.7671);
});

test('map link: Apple Maps old and new links', () => {
  const old = coords('https://maps.apple.com/?address=1-19&ll=35.668161,139.676554&q=Tokyo%20Camii');
  assert.deepEqual([old.lat, old.lng, old.name], [35.668161, 139.676554, 'Tokyo Camii']);
  const now = coords('https://maps.apple.com/place?coordinate=35.68%2C139.76&name=Test');
  assert.deepEqual([now.lat, now.lng, now.name], [35.68, 139.76, 'Test']);
});

test('map link: OpenStreetMap, geo: and plain coordinates (also full-width digits)', () => {
  assert.equal(coords('https://www.openstreetmap.org/?mlat=35.1&mlon=139.2#map=17/35.3/139.4').lat, 35.1);
  assert.equal(coords('https://www.openstreetmap.org/#map=17/35.3/139.4').exact, false);
  assert.equal(coords('geo:0,0?q=35.1,139.2').lng, 139.2);
  assert.equal(coords('35.1, 139.2').lat, 35.1);
  assert.equal(coords('35.1,139.2').lng, 139.2);
});

test('map link: short links and links without coordinates are kept as links', () => {
  for (const url of [
    'https://maps.app.goo.gl/SFuKCoL5QbTWrVQB6',
    'https://goo.gl/maps/sXnse1erRvkA6aV99',
    'https://maps.apple/p/abcDEF123',
    'https://www.google.com/maps?cid=123456789',
  ]) {
    assert.deepEqual(parseMapLink(url), { kind: 'linkOnly', url });
  }
  assert.deepEqual(parseMapLink('Tokyo Camii\n1-19 Oyamacho\nhttps://maps.app.goo.gl/SFuKCoL5QbTWrVQB6?g_st=ic'), {
    kind: 'linkOnly',
    url: 'https://maps.app.goo.gl/SFuKCoL5QbTWrVQB6?g_st=ic',
  });
});

test('map link: other sites, look-alikes and nonsense are refused', () => {
  for (const s of [
    '',
    'hello',
    'https://example.com/@35.1,139.2',
    'https://google.com.evil.com/maps/@35.1,139.2',
    'https://maps.app.goo.gl.evil.com/x',
    'javascript:alert(1)',
    'https://www.google.com/search?q=halal',
    '135.1, 239.2',
  ]) {
    assert.equal(parseMapLink(s).kind, 'none', s);
  }
  assert.equal(isStorableMapLink('http://maps.app.goo.gl/x'), false);
  assert.equal(isStorableMapLink(`https://maps.app.goo.gl/${'x'.repeat(500)}`), false);
});
