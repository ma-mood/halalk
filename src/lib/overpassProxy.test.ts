import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOverpassProxy, parseAreaRequest } from './overpassProxy.ts';

const MOSQUE = {
  type: 'node',
  id: 101,
  lat: 35.6895,
  lon: 139.6917,
  tags: { amenity: 'place_of_worship', religion: 'muslim', name: 'Tokyo Camii' },
};
const HALAL_RESTAURANT = {
  type: 'node',
  id: 202,
  lat: 35.69,
  lon: 139.7,
  tags: { amenity: 'restaurant', 'diet:halal': 'yes', name: 'Halal Ramen' },
};

function fakeFetch(responses: Array<{ status: number; elements?: unknown[] }>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const impl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = responses[Math.min(calls.length - 1, responses.length - 1)];
    return new Response(JSON.stringify({ elements: r.elements ?? [] }), { status: r.status });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

test('parseAreaRequest validates and snaps coordinates to a shared grid', () => {
  const a = parseAreaRequest('35.68951', '139.69171', '5000');
  const b = parseAreaRequest(35.6912, 139.6888, 4900);
  assert.ok(a && b);
  assert.equal(a.key, b.key, 'nearby users share one cache entry');
  assert.equal(a.radius, 5000);
  assert.equal(parseAreaRequest('abc', '1', '1000'), null);
  assert.equal(parseAreaRequest('91', '0', '1000'), null);
  assert.equal(parseAreaRequest('0', '181', '1000'), null);
  assert.equal(parseAreaRequest('35', '139', '999999')?.radius, 5000, 'radius is capped at 5 km');
});

test('first call goes upstream with an identifying User-Agent; second is served from cache', async () => {
  const f = fakeFetch([{ status: 200, elements: [MOSQUE, HALAL_RESTAURANT, MOSQUE] }]);
  const proxy = createOverpassProxy({ endpoints: ['https://a.example/api'], userAgent: 'Halalk/test', fetchImpl: f.impl });
  const area = parseAreaRequest(35.69, 139.69, 3000)!;

  const first = await proxy.getPlaces(area);
  assert.equal(first.cached, false);
  assert.equal(first.places.length, 2, 'duplicates removed');
  assert.equal((f.calls[0].init.headers as Record<string, string>)['User-Agent'], 'Halalk/test');

  const second = await proxy.getPlaces(area);
  assert.equal(second.cached, true);
  assert.equal(f.calls.length, 1, 'no second upstream call');
});

test('concurrent requests for the same area share one upstream call', async () => {
  const f = fakeFetch([{ status: 200, elements: [MOSQUE] }]);
  const proxy = createOverpassProxy({ endpoints: ['https://a.example/api'], userAgent: 'x', fetchImpl: f.impl });
  const area = parseAreaRequest(35.69, 139.69, 3000)!;
  await Promise.all([proxy.getPlaces(area), proxy.getPlaces(area), proxy.getPlaces(area)]);
  assert.equal(f.calls.length, 1);
});

test('after a 429 it falls back to the next endpoint and pauses the busy one', async () => {
  let t = 1_000_000;
  const f = fakeFetch([{ status: 429 }, { status: 200, elements: [MOSQUE] }, { status: 200, elements: [MOSQUE] }]);
  const proxy = createOverpassProxy({
    endpoints: ['https://busy.example/api', 'https://ok.example/api'],
    userAgent: 'x',
    fetchImpl: f.impl,
    now: () => t,
    ttlMs: 1000,
    cooldownMs: 30_000,
  });
  const res = await proxy.getPlaces(parseAreaRequest(35.69, 139.69, 3000)!);
  assert.equal(res.places.length, 1);
  assert.deepEqual(f.calls.map((c) => c.url), ['https://busy.example/api', 'https://ok.example/api']);

  t += 5000; // cache expired, busy endpoint still cooling down
  await proxy.getPlaces(parseAreaRequest(35.69, 139.69, 3000)!);
  assert.equal(f.calls[2].url, 'https://ok.example/api', 'busy endpoint skipped during cooldown');
});

test('serves stale data when upstream fails, and errors when there is nothing cached', async () => {
  let t = 0;
  const f = fakeFetch([{ status: 200, elements: [MOSQUE] }, { status: 500 }]);
  const proxy = createOverpassProxy({ endpoints: ['https://a.example/api'], userAgent: 'x', fetchImpl: f.impl, now: () => t, ttlMs: 10 });
  const area = parseAreaRequest(35.69, 139.69, 3000)!;
  await proxy.getPlaces(area);
  t = 100;
  const stale = await proxy.getPlaces(area);
  assert.equal(stale.cached, true);
  assert.equal(stale.places.length, 1);

  const empty = createOverpassProxy({ endpoints: ['https://a.example/api'], userAgent: 'x', fetchImpl: fakeFetch([{ status: 500 }]).impl });
  await assert.rejects(empty.getPlaces(area));
});

test('cache keeps at most maxEntries areas', async () => {
  const f = fakeFetch([{ status: 200, elements: [] }]);
  const proxy = createOverpassProxy({ endpoints: ['https://a.example/api'], userAgent: 'x', fetchImpl: f.impl, maxEntries: 2 });
  for (const lat of [10, 11, 12]) await proxy.getPlaces(parseAreaRequest(lat, 0, 1000)!);
  assert.equal(proxy.stats().entries, 2);
});

test('a server that times out or errors is paused too, not only 429', async () => {
  let t = 0;
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    if (url.includes('down')) throw new Error('timeout');
    return new Response(JSON.stringify({ elements: [MOSQUE] }), { status: 200 });
  }) as unknown as typeof fetch;
  const proxy = createOverpassProxy({
    endpoints: ['https://down.example/api', 'https://ok.example/api'],
    userAgent: 'x',
    fetchImpl: impl,
    now: () => t,
    ttlMs: 1,
  });
  await proxy.getPlaces(parseAreaRequest(35.69, 139.69, 3000)!);
  t = 10;
  await proxy.getPlaces(parseAreaRequest(35.69, 139.69, 3000)!);
  assert.deepEqual(calls, ['https://down.example/api', 'https://ok.example/api', 'https://ok.example/api']);
});

test('an HTML error page with status 200 is treated as a failure', async () => {
  const impl = (async () => new Response('<html>runtime error</html>', { status: 200 })) as unknown as typeof fetch;
  const proxy = createOverpassProxy({ endpoints: ['https://a.example/api'], userAgent: 'x', fetchImpl: impl });
  await assert.rejects(proxy.getPlaces(parseAreaRequest(35.69, 139.69, 3000)!));
});

test('backoff doubles on repeated failures and resets after a success', async () => {
  let t = 0;
  let failing = true;
  const calls: number[] = [];
  const impl = (async () => {
    calls.push(t);
    if (failing) return new Response('busy', { status: 502 });
    return new Response(JSON.stringify({ elements: [MOSQUE] }), { status: 200 });
  }) as unknown as typeof fetch;
  const proxy = createOverpassProxy({
    endpoints: ['https://a.example/api'],
    userAgent: 'x',
    fetchImpl: impl,
    now: () => t,
    ttlMs: 1,
    cooldownMs: 1000,
  });
  const area = parseAreaRequest(35.69, 139.69, 3000)!;
  const attempt = () => proxy.getPlaces(area).catch(() => null);

  await attempt(); // fail #1 at t=0 -> paused until 1000
  t = 999; await attempt(); // skipped (cooling down)
  t = 1000; await attempt(); // fail #2 -> paused until 3000
  t = 2999; await attempt(); // skipped
  t = 3000; failing = false; await attempt(); // success -> streak reset
  assert.deepEqual(calls, [0, 1000, 3000]);

  failing = true;
  t = 3002; await attempt(); // fail after reset -> back to 1000 ms pause
  t = 4002; await attempt();
  assert.deepEqual(calls, [0, 1000, 3000, 3002, 4002]);
});
