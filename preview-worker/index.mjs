function parseWebUrl(value) {
  try {
    const url = new URL(value);
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return null;
    return url;
  } catch {
    return null;
  }
}

function isPublicHostname(hostname) {
  const labels = hostname.split('.');
  return labels.length >= 2 && hostname.length <= 253 &&
    labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
    !/^\d+$/.test(labels.at(-1)) &&
    !/(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(hostname);
}

const MAX_PREVIEW_BYTES = 64 * 1024;

async function readPreviewJson(response) {
  const reader = response.body.getReader();
  const buffer = new Uint8Array(MAX_PREVIEW_BYTES);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > buffer.length - length) {
        await reader.cancel();
        throw new RangeError('Preview response exceeds size limit');
      }
      buffer.set(value, length);
      length += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)));
}

export default {
  async fetch(request, env) {
    const input = new URL(request.url);
    if (input.pathname !== '/preview') return env.ASSETS.fetch(request);
    const origin = request.headers.get('Origin');
    if ((origin && origin !== input.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      return new Response(null, { status: 403 });
    }
    const headers = { 'Cache-Control': 'no-store' };
    const empty = status => new Response(null, { status, headers });
    if (request.method !== 'GET') return empty(405);

    const instance = input.searchParams.get('instance');
    const server = parseWebUrl(instance);
    if (server?.protocol !== 'https:' || server.origin !== instance || server.port || !isPublicHostname(server.hostname) || server.origin === input.origin) {
      return empty(403);
    }
    const target = parseWebUrl(input.searchParams.get('url'));
    if (!target || target.href.length > 8192) return empty(400);
    const limit = await env.PREVIEW_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!limit.success) return empty(429);

    const upstream = new URL('/url', server.origin);
    target.hash = '';
    upstream.searchParams.set('url', target.href);
    try {
      const response = await fetch(upstream, {
        headers: { Accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(6500),
      });
      if (!response.ok || !response.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
        await response.body?.cancel();
        return empty(502);
      }
      const data = await readPreviewJson(response);
      if (!data || data.sensitive || data.error) return empty(204);
      const title = typeof data.title === 'string' ? data.title.trim().slice(0, 300) : '';
      const description = typeof data.description === 'string' ? data.description.trim().slice(0, 600) : '';
      const image = typeof data.thumbnail === 'string' ? parseWebUrl(data.thumbnail) : null;
      const thumbnail = image?.origin === server.origin ? image.href : null;
      return title || description || thumbnail
        ? Response.json({ title, description, ...(thumbnail && { thumbnail }) }, { headers })
        : empty(204);
    } catch {
      return empty(502);
    }
  },
};
