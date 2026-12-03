import { extract } from 'mfm-js';
import { parseMfm } from '$lib/mfm/parser';

function webUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

export function previewLinks(text: string): string[] {
  const links = new Set<string>();
  for (const node of extract(parseMfm(text), n => n.type === 'link' || n.type === 'url')) {
    if (node.type !== 'url' && (node.type !== 'link' || node.props.silent)) continue;
    const url = webUrl(node.props.url);
    if (url) links.add(url.href);
    if (links.size === 3) break;
  }
  return [...links];
}

type Summary = { title: string; description: string };
type CacheEntry = { expires: number; result: Promise<Summary | null> };
const cache = new Map<string, CacheEntry>();

// The first real link doubles as a capability check. Other links from the
// same timeline wait for it, so a blocked origin does not cause a request storm.
const availability = new Map<string, { until: number; readable: Promise<boolean> }>();
const cooldown = 60_000;

async function requestSummary(endpoint: URL): Promise<Summary | null> {
  const origin = endpoint.origin;
  const previous = availability.get(origin);
  const checking = !previous || previous.until <= Date.now();
  if (!checking && !(await previous.readable)) return null;

  const responsePromise = Promise.resolve().then(() => fetch(endpoint, {
    mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(8000),
  })).catch(() => null);
  const readable = responsePromise.then(response =>
    response !== null && ![403, 404, 405].includes(response.status));
  if (checking) availability.set(origin, { until: Infinity, readable });
  const response = await responsePromise;
  if (!(await readable)) {
    availability.set(origin, { until: Date.now() + cooldown, readable });
    return null;
  }
  if (checking) availability.set(origin, { until: Date.now() + 600_000, readable });
  try {
    if (!response || !response.ok) return null;
    const data = await response.json();
    if (data?.sensitive || data?.error) return null;
    const title = typeof data?.title === 'string' ? data.title.trim().slice(0, 300) : '';
    const description = typeof data?.description === 'string' ? data.description.trim().slice(0, 600) : '';
    return title || description ? { title, description } : null;
  } catch {
    return null;
  }
}

export function loadPreview(instance: string, link: string): Promise<Summary | null> {
  const host = instance && webUrl(instance.includes('://') ? instance : `https://${instance}`);
  const target = webUrl(link);
  if (!host || !target) return Promise.resolve(null);
  const endpoint = new URL('/url', host.origin);
  endpoint.searchParams.set('url', target.href);
  const key = endpoint.href;
  const entry = cache.get(key);
  if (entry && entry.expires > Date.now()) return entry.result;
  cache.delete(key);
  if (cache.size >= 512) cache.delete(cache.keys().next().value!);
  const result = requestSummary(endpoint);
  const next = { expires: Infinity, result };
  cache.set(key, next);
  void result.then(summary => { next.expires = Date.now() + (summary ? 600_000 : 60_000); });
  return result;
}
