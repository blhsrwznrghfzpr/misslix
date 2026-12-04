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
    assert.equal(init.redirect, 'error');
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
