import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './index.mjs';

const env = {
  PREVIEW_LIMIT: { limit: async () => ({ success: true }) },
};
function request(instance, origin) {
  const endpoint = new URL('https://worker.test/preview');
  endpoint.searchParams.set('instance', instance);
  endpoint.searchParams.set('url', 'https://article.test/story?a=b&c=d');
  return new Request(endpoint, { headers: { ...(origin ? { Origin: origin } : {}), Authorization: 'test-only', Cookie: 'test-only' } });
}
test('uses each account origin without registration, forwarding only the target URL and returning only summary text', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({ title: '記事', description: '説明', extra: true }));
  for (const origin of ['https://one.example', 'https://two.example']) {
    const result = await worker.fetch(request(origin), env);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'), null);
    assert.deepEqual(await result.json(), { title: '記事', description: '説明' });
    const [url, init] = calls.mock.calls.at(-1).arguments;
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, '/url');
    assert.equal(url.searchParams.get('url'), 'https://article.test/story?a=b&c=d');
    assert.deepEqual(init.headers, { Accept: 'application/json' });
    assert.equal(init.redirect, 'manual');
  }
});
test('rejects invalid upstreams, other origins and rate-limited clients before fetching', async t => {
  const calls = t.mock.method(globalThis, 'fetch');
  for (const origin of ['http://one.example', 'https://localhost', 'https://127.0.0.1', 'https://[::1]', 'https://preview.local', 'https://one.example:8080', 'https://one.example/path', 'https://worker.test']) {
    assert.equal((await worker.fetch(request(origin), env)).status, 403, origin);
  }
  assert.equal((await worker.fetch(request('https://one.test', 'https://other.test'), env)).status, 403);
  const limited = { ...env, PREVIEW_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await worker.fetch(request('https://one.test'), limited)).status, 429);
  assert.equal(calls.mock.callCount(), 0);
});

test('serves app requests from the bundled static assets', async () => {
  const request = new Request('https://worker.test/');
  const ASSETS = { fetch: async input => {
    assert.equal(input, request);
    return new Response('MissLIX');
  } };
  assert.equal(await (await worker.fetch(request, { ...env, ASSETS })).text(), 'MissLIX');
});

test('accepts a 64 KiB JSON response with a split UTF-8 character', async t => {
  const json = JSON.stringify({ title: '記事' });
  const bytes = new TextEncoder().encode(json);
  const padded = new Uint8Array(64 * 1024).fill(32);
  padded.set(bytes);
  const split = bytes.indexOf(0xe8) + 1;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(padded.subarray(0, split));
      controller.enqueue(padded.subarray(split));
      controller.close();
    },
  });
  t.mock.method(globalThis, 'fetch', async () => new Response(body, {
    headers: { 'Content-Type': 'application/json' },
  }));
  const result = await worker.fetch(request('https://one.example'), env);
  assert.deepEqual(await result.json(), { title: '記事', description: '' });
});

test('cancels a response that streams past the limit without a length header', async t => {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(64 * 1024));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() { cancelled = true; },
  });
  t.mock.method(globalThis, 'fetch', async () => new Response(body, {
    headers: { 'Content-Type': 'application/json' },
  }));
  const result = await worker.fetch(request('https://one.example'), env);
  assert.equal(result.status, 502);
  assert.equal(cancelled, true);
});

test('rejects a redirect without requesting the destination', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => Response.redirect('https://other.example/'));
  const result = await worker.fetch(request('https://one.example'), env);
  assert.equal(result.status, 502);
  assert.equal(calls.mock.callCount(), 1);
  assert.equal(calls.mock.calls[0].arguments[1].redirect, 'manual');
});

test('accepts account-hosted thumbnails and omits third-party images', async t => {
  const payload = { title: '記事', thumbnail: 'https://one.example/proxy/preview.webp' };
  t.mock.method(globalThis, 'fetch', async () => Response.json(payload));
  const preview = () => worker.fetch(request('https://one.example'), env).then(r => r.json());
  assert.equal((await preview()).thumbnail, payload.thumbnail);
  payload.thumbnail = 'https://other.example/tracker.png';
  assert.equal((await preview()).thumbnail, undefined);
});
