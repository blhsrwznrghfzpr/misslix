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

it('waits for CW expansion and renders metadata as text with the original destination', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    thumbnail: 'https://cw.test/proxy/preview.webp', title: '<b>example</b>', description: '概要', url: 'javascript:unexpected',
  }));
  vi.stubGlobal('fetch', fetcher);
  const view = render(NoteBody, {
    note: { cw: '注意', text: 'https://example.org/ https://second.example/', visibility: 'public' } as entities.Note,
    config: timelineStore.createDefaultColumn(1, 'homeTimeline', 'Home'),
    hostUrl: 'https://cw.test',
  });
  expect(fetcher).not.toHaveBeenCalled();
  await fireEvent.click(view.getByRole('button', { name: 'コンテンツを表示' }));
  expect(fetcher).not.toHaveBeenCalled();
  await fireEvent.click(view.getByRole('button', { name: /プレビューを表示.*example.org/ }));
  const title = await view.findByText('<b>example</b>');
  const image = view.getByAltText('リンク先のプレビュー画像');
  expect(image.getAttribute('src')).toBe('https://cw.test/proxy/preview.webp');
  await fireEvent.error(image);
  expect(view.queryByAltText('リンク先のプレビュー画像')).toBeNull();
  expect(title.closest('a')?.href).toBe('https://example.org/');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(view.getByRole('button', { name: /プレビューを表示.*second.example/ })).toBeTruthy();
  expect(title.querySelector('b')).toBeNull();
  expect(fetcher.mock.calls[0][0].href).toBe(`${window.location.origin}/preview?instance=https%3A%2F%2Fcw.test&url=https%3A%2F%2Fexample.org%2F`);
  expect(fetcher.mock.calls[0][1]).toMatchObject({ credentials: 'omit', redirect: 'error' });
});

it('shares pending requests per instance and suppresses unavailable previews', async () => {
  const fetcher = vi.fn().mockRejectedValue(new TypeError('CORS'));
  vi.stubGlobal('fetch', fetcher);
  const url = 'https://example.org/';
  const first = loadPreview('https://one.test', url);
  expect(loadPreview('https://one.test', url)).toBe(first);
  expect(await first).toBeNull();
  expect(await loadPreview('https://two.test', url)).toBeNull();
  expect(await loadPreview('https://two.test', 'javascript:bad')).toBeNull();
  expect(await loadPreview('https://two.test', 'https://user:pw@example.org')).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(2);
});

it('keeps the note link readable when the instance disables previews', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ error: { code: 'URL_PREVIEW_DISABLED' } }, { status: 403 }));
  vi.stubGlobal('fetch', fetcher);
  const view = render(NoteBody, {
    note: { text: 'https://example.org/', visibility: 'public' } as entities.Note,
    config: timelineStore.createDefaultColumn(2, 'homeTimeline', 'Home'),
    hostUrl: 'https://disabled.test',
  });
  expect(fetcher).not.toHaveBeenCalled();
  await fireEvent.click(view.getByRole('button', { name: /プレビューを表示/ }));
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  expect(await loadPreview('https://disabled.test', 'https://example.org/')).toBeNull();
  expect(view.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(['https://example.org/']);
});
