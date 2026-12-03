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

// Read only the beginning of the document. Large pages and non-HTML downloads
// should not consume unbounded memory for a small timeline card.
async function readPrefix(body: ReadableStream<Uint8Array>): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let remaining = 256 * 1024;
  let html = '';
  try {
    while (remaining > 0) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, remaining);
      remaining -= chunk.byteLength;
      html += decoder.decode(chunk, { stream: true });
    }
    return html + decoder.decode();
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function requestSummary(target: URL): Promise<Summary | null> {
  try {
    const response = await fetch(target, {
      mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'text/html') {
      await response.body?.cancel();
      return null;
    }
    if (!response.body) return null;
    // A detached template keeps parsed scripts and external resources inert.
    const template = document.createElement('template');
    template.innerHTML = await readPrefix(response.body);
    const content = template.content;
    const meta = (selector: string) => content.querySelector<HTMLMetaElement>(selector)?.content.trim();
    const title = (meta('meta[property="og:title" i]') || content.querySelector('title')?.textContent?.trim() || '').slice(0, 300);
    const description = (meta('meta[property="og:description" i]') || meta('meta[name="description" i]') || '').slice(0, 600);
    return title || description ? { title, description } : null;
  } catch {
    return null;
  }
}

export function loadPreview(link: string): Promise<Summary | null> {
  const target = webUrl(link);
  if (!target) return Promise.resolve(null);
  target.hash = '';
  const key = target.href;
  const entry = cache.get(key);
  if (entry && entry.expires > Date.now()) return entry.result;
  cache.delete(key);
  if (cache.size >= 512) cache.delete(cache.keys().next().value!);
  const result = requestSummary(target);
  const next = { expires: Infinity, result };
  cache.set(key, next);
  void result.then(summary => { next.expires = Date.now() + (summary ? 600_000 : 60_000); });
  return result;
}
