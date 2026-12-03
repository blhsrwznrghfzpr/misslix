import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/svelte';
import type { entities } from 'misskey-js';
import { timelineStore } from '$lib/stores/timelines.svelte';
import { loadPreview, previewLinks } from '$lib/api/urlPreview';
import NoteBody from './NoteBody.svelte';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('extracts distinct visible MFM links, skipping silent links and code', () => {
  expect(previewLinks('**[site](https://example.org)** https://example.org/ ?[skip](https://silent.test) `https://code.test`')).toEqual(['https://example.org/']);
});

function html(body: string) {
  return new Response(body, { headers: { 'Content-Type': 'text/html; charset=UTF-8' } });
}

it('fetches the clicked URL only after CW expansion and a separate preview click', async () => {
  const fetcher = vi.fn().mockResolvedValue(html('<meta property="og:title" content="&lt;b&gt;example&lt;/b&gt;"><meta property="og:description" content="概要">'));
  vi.stubGlobal('fetch', fetcher);
  const view = render(NoteBody, {
    note: { cw: '注意', text: 'https://example.org/ https://other.test/', visibility: 'public' } as entities.Note,
    config: timelineStore.createDefaultColumn(1, 'homeTimeline', 'Home'),
  });
  expect(fetcher).not.toHaveBeenCalled();
  await fireEvent.click(view.getByRole('button', { name: 'コンテンツを表示' }));
  expect(fetcher).not.toHaveBeenCalled();
  await fireEvent.click(view.getByRole('button', { name: /プレビューを表示.*example.org/ }));
  const title = await view.findByText('<b>example</b>');
  expect(title.closest('a')?.href).toBe('https://example.org/');
  expect(title.querySelector('b')).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0].href).toBe('https://example.org/');
  expect(fetcher.mock.calls[0][1]).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' });
});

it('shares requests and falls back to standard HTML metadata', async () => {
  const fetcher = vi.fn().mockResolvedValue(html('<title>例</title><meta name="description" content="紹介">'));
  vi.stubGlobal('fetch', fetcher);
  const first = loadPreview('https://fallback.test/#first');
  expect(loadPreview('https://fallback.test/#second')).toBe(first);
  expect(await first).toEqual({ title: '例', description: '紹介' });
  expect(await loadPreview('javascript:bad')).toBeNull();
  expect(await loadPreview('https://user:pw@example.org')).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it('keeps the note readable after a CORS failure', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  const view = render(NoteBody, {
    note: { text: 'https://blocked.test/', visibility: 'public' } as entities.Note,
    config: timelineStore.createDefaultColumn(2, 'homeTimeline', 'Home'),
  });
  await fireEvent.click(view.getByRole('button', { name: /プレビューを表示/ }));
  await view.findByText(/取得できませんでした/);
  expect(view.getByRole('link').getAttribute('href')).toBe('https://blocked.test/');
});
