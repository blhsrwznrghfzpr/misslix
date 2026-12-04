<script lang="ts">
  import { loadPreview } from '$lib/api/urlPreview';

  let { instance, link }: { instance: string; link: string } = $props();
  let result = $state<ReturnType<typeof loadPreview>>();
  const host = $derived(new URL(link).host);
</script>

{#if !result}
  <button type="button" class="btn btn-xs btn-ghost mt-1" title={link}
    onclick={() => { result = loadPreview(instance, link); }}>
    プレビューを表示 · {host}
  </button>
{:else}
  {#await result}
    <span role="status">プレビューを取得中…</span>
  {:then summary}
    {#if summary}
      <a href={link} target="_blank" rel="noopener noreferrer"
        class="mt-1.5 block rounded border border-base-300 px-2.5 py-2 hover:bg-base-200">
        <span class="block truncate text-base-content/60">{host}</span>
        {#if summary.title}<strong class="line-clamp-2 break-words">{summary.title}</strong>{/if}
        {#if summary.description}<span class="line-clamp-2 break-words">{summary.description}</span>{/if}
      </a>
    {:else}
      <span role="status">プレビューを取得できませんでした。</span>
    {/if}
  {/await}
{/if}
