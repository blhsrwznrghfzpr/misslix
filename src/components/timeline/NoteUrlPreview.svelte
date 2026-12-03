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
        class="mt-1.5 grid items-center gap-x-2 rounded border border-base-300 px-2.5 py-2 hover:bg-base-200"
        class:with-image={summary.image && !imageFailed}>
        {#if summary.image && !imageFailed}
          <img src={summary.image.url} alt={summary.image.alt} referrerpolicy="no-referrer"
            class="mx-auto self-start max-h-24 max-w-full rounded object-contain" onerror={() => { imageFailed = true; }} />
        {/if}
        <div class="min-w-0">
          <span class="block truncate text-base-content/60">{host}</span>
          {#if summary.title}<strong class="line-clamp-2 break-words">{summary.title}</strong>{/if}
          {#if summary.description}<span class="line-clamp-4 break-words">{summary.description}</span>{/if}
        </div>
      </a>
    {:else}
      <span role="status" class="block text-xs text-base-content/60">{host} のプレビューを取得できませんでした。</span>
    {/if}
  {/await}
{/if}

<style>
  .with-image {
    grid-template-columns: min(25%, 5rem) minmax(0, 1fr);
  }
</style>
