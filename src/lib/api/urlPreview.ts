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

type Summary = { title: string; description: string; thumbnail?: string };
type CacheEntry = { expires: number; result: Promise<Summary | null> };
const cache = new Map<string, CacheEntry>();

async function requestSummary(endpoint: URL): Promise<Summary | null> {
  try {
    const response = await fetch(endpoint, {
      mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.sensitive || data?.error) return null;
    const title = typeof data?.title === 'string' ? data.title.trim().slice(0, 300) : '';
    const description = typeof data?.description === 'string' ? data.description.trim().slice(0, 600) : '';
    const image = typeof data?.thumbnail === 'string' ? webUrl(data.thumbnail) : null;
    const thumbnail = image?.protocol === 'https:' && image.origin === endpoint.searchParams.get('instance')
      ? image.href : undefined;
    return title || description || thumbnail ? { title, description, thumbnail } : null;
  } catch {
    return null;
  }
}

export function loadPreview(instance: string, link: string): Promise<Summary | null> {
  const host = instance && webUrl(instance.includes('://') ? instance : `https://${instance}`);
  const target = webUrl(link);
  if (!host || host.protocol !== 'https:' || !target) {
    return Promise.resolve(null);
  }
  const endpoint = new URL('/preview', window.location.origin);
  endpoint.searchParams.set('instance', host.origin);
  target.hash = '';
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
