<script lang="ts">
  import { loadPreview } from '$lib/api/urlPreview';

  let { link }: { link: string } = $props();
  let result = $state<ReturnType<typeof loadPreview>>();
  let imageFailed = $state(false);
  const host = $derived(new URL(link).host);
</script>

{#if !result}
  <button type="button" class="btn btn-ghost btn-xs mt-1"
    title={link} onclick={() => { result = loadPreview(link); }}>
    プレビューを表示 · {host}
  </button>
{:else}
  {#await result}
    <span role="status">プレビューを取得中…</span>
  {:then summary}
    {#if summary}
      <a href={link} target="_blank" rel="noopener noreferrer"
        class="mt-1.5 block rounded border border-base-300 px-2.5 py-2 hover:bg-base-200">
        {#if summary.image && !imageFailed}
          <img src={summary.image.url} alt={summary.image.alt} referrerpolicy="no-referrer"
            class="mb-2 max-h-64 max-w-full rounded object-contain" onerror={() => { imageFailed = true; }} />
        {/if}
        <span class="block truncate text-base-content/60">{host}</span>
        {#if summary.title}<strong class="line-clamp-2 break-words">{summary.title}</strong>{/if}
        {#if summary.description}<span class="line-clamp-2 break-words">{summary.description}</span>{/if}
      </a>
    {:else}
      <span role="status" class="block text-xs text-base-content/60">{host} のプレビューを取得できませんでした。</span>
    {/if}
  {/await}
{/if}
