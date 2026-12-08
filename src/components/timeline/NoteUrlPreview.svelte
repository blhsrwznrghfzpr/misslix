<script lang="ts">
  import { loadPreview } from '$lib/api/urlPreview';

  let { instance, link }: { instance: string; link: string } = $props();
  let result = $state<ReturnType<typeof loadPreview>>();
  let imageFailed = $state(false);
  let wide = $state(false);

  function measureThumbnail(image: HTMLImageElement) {
    function measure() {
      wide = image.naturalHeight > 0 && image.naturalWidth * 2 > image.naturalHeight * 3;
    }
    image.addEventListener('load', measure);
    if (image.complete) measure();
    return { destroy: () => image.removeEventListener('load', measure) };
  }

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
        class="mt-1.5 grid items-start gap-x-2 rounded border border-base-300 px-2.5 py-2 hover:bg-base-200"
        class:with-image={summary.thumbnail && !imageFailed && !wide}
        class:wide-image={summary.thumbnail && !imageFailed && wide}>
        {#if summary.thumbnail && !imageFailed}
          <img use:measureThumbnail src={summary.thumbnail} alt="リンク先のプレビュー画像" loading="lazy"
            referrerpolicy="no-referrer" class="mx-auto max-h-20 max-w-full rounded object-contain"
            onerror={() => { imageFailed = true; }} />
        {/if}
        <div class="min-w-0">
          <span class="block truncate text-base-content/60">{host}</span>
          {#if summary.title}<strong class="line-clamp-2 break-words">{summary.title}</strong>{/if}
          {#if summary.description}<span class="line-clamp-4 break-words">{summary.description}</span>{/if}
        </div>
      </a>
    {:else}
      <span role="status">プレビューを取得できませんでした。</span>
    {/if}
  {/await}
{/if}

<style>
  .with-image {
    grid-template-columns: min(25%, 5rem) minmax(0, 1fr);
  }
  .wide-image {
    grid-template-columns: minmax(0, 1fr);
    row-gap: 0.5rem;
  }
  .wide-image img {
    max-height: none;
    height: auto;
  }
</style>
