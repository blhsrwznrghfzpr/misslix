import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';
import type { entities } from 'misskey-js';
import EmojiPickerPopup from './EmojiPickerPopup.svelte';

afterEach(cleanup);

it('pages all custom matches and selects only on click from the search field', async () => {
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
  const parentKey = vi.fn();
  view.container.addEventListener('keydown', parentKey);
  for (const isComposing of [true, false]) {
    const event = new KeyboardEvent('keydown', { key: 'Enter', isComposing, bubbles: true, cancelable: true });
    await fireEvent(input, event);
    expect(event.defaultPrevented).toBe(!isComposing);
    expect(parentKey).not.toHaveBeenCalled();
    expect(onselect).not.toHaveBeenCalled();
  }
  await fireEvent.click(view.getByRole('button', { name: ':candidate_120:' }));
  expect(onselect).toHaveBeenCalledWith('candidate_120');
  await fireEvent.keyDown(input, { key: 'Escape' });
  expect(onclose).toHaveBeenCalledOnce();
});
