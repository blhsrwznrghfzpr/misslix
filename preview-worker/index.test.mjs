import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from './index.mjs';

const env = {
  APP_ORIGIN: 'https://app.test', MISSKEY_ORIGINS: ['https://one.test', 'https://two.test'],
  PREVIEW_LIMIT: { limit: async () => ({ success: true }) },
};
function request(instance, origin = env.APP_ORIGIN) {
  const endpoint = new URL('https://worker.test/preview');
  endpoint.searchParams.set('instance', instance);
  endpoint.searchParams.set('url', 'https://article.test/story?a=b&c=d');
  return new Request(endpoint, { headers: { Origin: origin, Authorization: 'test-only', Cookie: 'test-only' } });
}
test('uses each allowed account origin, forwarding only the target URL and returning only summary text', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => Response.json({ title: '記事', description: '説明', extra: true }));
  for (const origin of env.MISSKEY_ORIGINS) {
    const result = await worker.fetch(request(origin), env);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'), env.APP_ORIGIN);
    assert.deepEqual(await result.json(), { title: '記事', description: '説明' });
    const [url, init] = calls.mock.calls.at(-1).arguments;
    assert.equal(url.origin, origin);
    assert.equal(url.pathname, '/url');
    assert.equal(url.searchParams.get('url'), 'https://article.test/story?a=b&c=d');
    assert.deepEqual(init.headers, { Accept: 'application/json' });
    assert.equal(init.redirect, 'error');
  }
});
test('rejects unknown upstreams, other origins and rate-limited clients before fetching', async t => {
  const calls = t.mock.method(globalThis, 'fetch');
  assert.equal((await worker.fetch(request('https://elsewhere.test'), env)).status, 403);
  assert.equal((await worker.fetch(request('https://one.test', 'https://other.test'), env)).status, 403);
  const limited = { ...env, PREVIEW_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await worker.fetch(request('https://one.test'), limited)).status, 429);
  assert.equal(calls.mock.callCount(), 0);
});
