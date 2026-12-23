import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';
import type { entities } from 'misskey-js';
import EmojiPickerPopup from './EmojiPickerPopup.svelte';

afterEach(cleanup);

it('pages all custom matches on the Unicode tab without selecting them on Enter', async () => {
  const accountEmojis = Array.from({ length: 121 }, (_, i) => ({
    name: 'candidate_' + i, aliases: [], category: '', url: '',
  } as entities.EmojiDetailed));
  const onselect = vi.fn();
  const onclose = vi.fn();
  const view = render(EmojiPickerPopup, { accountEmojis, onselect, onclose });
  const input = view.getByRole('textbox');
  await fireEvent.click(view.getByRole('button', { name: 'Unicode' }));
  await fireEvent.input(input, { target: { value: 'candidate' } });
  expect(view.getByText('カスタム絵文字 (121件)')).toBeTruthy();
  const candidates = () => view.getAllByRole('button', { name: /^:candidate_/ });
  const scroll = candidates()[0].closest('.overflow-y-auto')!;
  expect(candidates()).toHaveLength(60);
  await fireEvent.scroll(scroll);
  expect(candidates()).toHaveLength(120);
  await fireEvent.scroll(scroll);
  expect(candidates()).toHaveLength(121);

  await fireEvent.input(input, { target: { value: 'candidate_120' } });
  await fireEvent.keyDown(input, { key: 'Enter' });
  expect(onselect).not.toHaveBeenCalled();
  await fireEvent.click(view.getByRole('button', { name: ':candidate_120:' }));
  expect(onselect).toHaveBeenCalledWith('candidate_120');
  await fireEvent.keyDown(input, { key: 'Escape' });
  expect(onclose).toHaveBeenCalledOnce();
});

it('selects only a complete custom emoji name on Enter', async () => {
  const onselect = vi.fn();
  const accountEmojis = [{ name: 'wave', aliases: ['hello'], category: 'greeting', url: '' }] as entities.EmojiDetailed[];
  const view = render(EmojiPickerPopup, { accountEmojis, onselect });
  const input = view.getByRole('textbox');
  for (const value of ['hello', 'wav', ':wave:', 'greeting']) {
    await fireEvent.input(input, { target: { value } });
    expect(view.queryByText(/Enterで送信/)).toBeNull();
    await fireEvent.keyDown(input, { key: 'Enter' });
    expect(onselect).not.toHaveBeenCalled();
  }
  await fireEvent.input(input, { target: { value: ' WAVE ' } });
  expect(view.getByText(/Enterで送信/)).toBeTruthy();
  expect(view.getByRole('button', { name: ':wave:' }).title).toBe('↵ :wave:');
  await fireEvent.keyDown(input, { key: 'Enter' });
  expect(onselect).toHaveBeenCalledExactlyOnceWith('wave');
});

it('fills an unscrollable search page and responds when the viewport grows', async () => {
  const accountEmojis = Array.from({ length: 137 }, (_, i) => ({
    name: 'fit_' + i, aliases: [], category: '', url: '',
  } as entities.EmojiDetailed));
  const view = render(EmojiPickerPopup, { accountEmojis, onselect: vi.fn() });
  const input = view.getByRole('textbox');
  const scroll = input.closest('[role="dialog"]')!.querySelector('.overflow-y-auto')!;
  const count = () => scroll.querySelectorAll('[aria-label^=":fit_"]').length;
  let height = 60;
  let resize = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect = disconnect;
  });
  try {
    Object.defineProperties(scroll, {
      clientHeight: { get: () => height },
      scrollHeight: { get: () => Math.max(height, count()) },
    });
    await fireEvent.input(input, { target: { value: 'fit_' } });
    await vi.waitFor(() => expect(count()).toBe(120));
    height = 140;
    resize();
    await vi.waitFor(() => expect(count()).toBe(137));
    await fireEvent.input(input, { target: { value: 'fit_136' } });
    expect(count()).toBe(1);
    expect(disconnect).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
