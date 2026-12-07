import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { AccountRuntime } from '$lib/types';
import { accountStore } from '$lib/stores/accounts.svelte';
import { timelineStore } from '$lib/stores/timelines.svelte';
import AddColumnModal from './AddColumnModal.svelte';
import MergeColumn from './MergeColumn.svelte';

function note(id: string) {
  return {
    id, text: id, createdAt: '2026-01-01T00:00:00Z', userId: 'author',
    user: { id: 'author', username: 'author', host: null, emojis: {} },
    reactions: {}, reactionEmojis: {}, emojis: {}, files: [], renoteCount: 0, repliesCount: 0,
  };
}

function mockAccount(id: number) {
  const hostUrl = `https://server${id}.example`;
  accountStore.addAccount({ id, hostUrl, userName: 'reader', token: '', ok: true });
  const channel = Object.assign(new EventEmitter(), { dispose: vi.fn() });
  const stream = Object.assign(new EventEmitter(), { useChannel: vi.fn(() => channel), send: vi.fn() });
  const request = vi.fn(async (endpoint: string, params: Record<string, unknown>) => {
    if (endpoint === 'antennas/list') return [{ id: 'stars', name: '星' }];
    if (params.untilId) return [note('older-' + id + endpoint)];
    if (endpoint === 'antennas/notes') return [note('overlap-' + id), note('antenna-' + id)];
    if (endpoint === 'notes/timeline') return [
      note('overlap-' + id), ...Array.from({ length: 19 }, (_, i) => note('home-' + i)),
    ];
    return [];
  });
  const runtime = { cli: { request }, stream, emojis: [], hostUrl, userId: 'reader' } as unknown as AccountRuntime;
  return { runtime, channel, request, stream };
}

it('combines account-scoped antennas with home after saving and restoring the column', async () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const first = mockAccount(1);
  const second = mockAccount(2);
  const runtimes = new Map([[1, first.runtime], [2, second.runtime]]);
  const modal = render(AddColumnModal, { open: true, runtimes, onclose: vi.fn() });
  await fireEvent.click(screen.getByText('マージタイムライン'));
  await fireEvent.click(screen.getByText('マニュアル'));
  const account = screen.getByLabelText('アカウント');
  const timeline = screen.getByLabelText('タイムライン');
  await fireEvent.change(account, { target: { value: '1' } });
  await fireEvent.change(timeline, { target: { value: 'homeTimeline' } });
  await fireEvent.click(screen.getByTitle('追加'));
  for (const id of ['1', '2']) {
    await fireEvent.change(account, { target: { value: id } });
    await fireEvent.change(timeline, { target: { value: 'antenna' } });
    await fireEvent.click(await screen.findByRole('button', { name: '星' }));
  }
  await fireEvent.click(screen.getByText('マージTLを追加'));
  modal.unmount();
  timelineStore.columns = [];
  timelineStore.restore();
  const [config] = timelineStore.columns;
  expect(config.sourceColumns?.map(s => [s.accountId, s.channel, s.channelId])).toEqual([
    [1, 'homeTimeline', undefined], [1, 'antenna', 'stars'], [2, 'antenna', 'stars'],
  ]);
  render(MergeColumn, { config, runtimes });
  for (const [index, mock] of [first, second].entries()) {
    await screen.findByText('antenna-' + (index + 1));
    expect(mock.request).toHaveBeenCalledWith('antennas/notes', { antennaId: 'stars', limit: 20 });
    expect(mock.stream.useChannel).toHaveBeenCalledWith('antenna', { antennaId: 'stars' });
  }
  expect(screen.getAllByText('overlap-1')).toHaveLength(1);
  await screen.findByText('home-18');
  await fireEvent.scroll(screen.getByRole('feed'));
  await waitFor(() => expect(first.request).toHaveBeenCalledWith('notes/timeline', { limit: 20, untilId: 'home-18' }));
  expect(first.request).toHaveBeenCalledWith('antennas/notes', { limit: 20, antennaId: 'stars', untilId: 'antenna-1' });
  second.channel.emit('note', note('live-star'));
  await screen.findByText('live-star');
});
