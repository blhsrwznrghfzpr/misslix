import { extract } from 'mfm-js';
import { parseMfm } from '$lib/mfm/parser';

function webUrl(value: string, base?: URL): URL | null {
  try {
    const url = new URL(value, base);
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

type Summary = { title: string; description: string; image?: { url: string; alt: string } };
type CacheEntry = { expires: number; result: Promise<Summary | null> };
const cache = new Map<string, CacheEntry>();

// Read only the beginning of the document. Large pages and non-HTML downloads
// should not consume unbounded memory for a small timeline card.
async function readPrefix(body: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = body.getReader();
  const bytes = new Uint8Array(256 * 1024);
  let size = 0;
  try {
    while (size < bytes.length) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, bytes.length - size);
      bytes.set(chunk, size);
      size += chunk.byteLength;
    }
    return bytes.subarray(0, size);
  } finally {
    void reader.cancel().catch(() => {});
  }
}

function declaredCharset(contentType: string): string | undefined {
  const match = /;\s*charset\s*=\s*(?:"([^"]+)"|'([^']+)'|([^;\s]+))/i.exec(contentType);
  return match?.[1] ?? match?.[2] ?? match?.[3];
}

function decoderFor(label?: string): TextDecoder | undefined {
  if (!label) return;
  try {
    return new TextDecoder(label);
  } catch {
    return undefined;
  }
}

function htmlDecoder(bytes: Uint8Array, contentType: string): TextDecoder {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder();
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be');

  const transport = decoderFor(declaredCharset(contentType));
  if (transport) return transport;

  // Encoding declarations are ASCII-compatible and belong in the first 1024 bytes.
  const probe = document.createElement('template');
  probe.innerHTML = new TextDecoder('windows-1252').decode(bytes.subarray(0, 1024));
  for (const meta of probe.content.querySelectorAll('meta')) {
    const label = meta.getAttribute('charset') ??
      (meta.httpEquiv.toLowerCase() === 'content-type' ? declaredCharset(meta.content) : undefined);
    const decoder = decoderFor(label?.trim().toLowerCase() === 'x-user-defined' ? 'windows-1252' : label);
    if (decoder) return decoder.encoding.startsWith('utf-16') ? new TextDecoder() : decoder;
  }
  return new TextDecoder();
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
    const bytes = await readPrefix(response.body);
    template.innerHTML = htmlDecoder(bytes, response.headers.get('content-type') ?? '').decode(bytes);
    const content = template.content;
    const meta = (selector: string) => content.querySelector<HTMLMetaElement>(selector)?.content.trim();
    const title = (meta('meta[property="og:title" i]') || content.querySelector('title')?.textContent?.trim() || '').slice(0, 300);
    const description = (meta('meta[property="og:description" i]') || meta('meta[name="description" i]') || '').slice(0, 600);
    for (const selector of ['meta[property="og:image" i], meta[property="og:image:url" i]', 'meta[name="twitter:image" i], meta[property="twitter:image" i]']) {
      for (const tag of content.querySelectorAll<HTMLMetaElement>(selector)) {
        const value = tag.content.trim();
        const image = value && webUrl(value, target);
        if (!image) continue;
        const alt = selector.includes('twitter:') ? meta('meta[name="twitter:image:alt" i]') : meta('meta[property="og:image:alt" i]');
        return { title, description, image: { url: image.href, alt: alt?.slice(0, 600) ?? '' } };
      }
    }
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
